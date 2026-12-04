"""web3.py client for the ToolRegistry contract.

Settings come from .env. CHAIN_NETWORK picks the chain (default: local):

  CHAIN_NETWORK=local      local Hardhat node
    CHAIN_RPC_URL            default http://127.0.0.1:8545
    CHAIN_PRIVATE_KEY        the contract owner's key (Hardhat Account #0)
    REGISTRY_ADDRESS         deployed ToolRegistry address
  CHAIN_NETWORK=sepolia    Sepolia testnet
    SEPOLIA_RPC_URL          default https://ethereum-sepolia-rpc.publicnode.com
    SEPOLIA_PRIVATE_KEY      the key that deployed the contract there
    SEPOLIA_REGISTRY_ADDRESS deployed ToolRegistry address on Sepolia
The ABI is exported by contracts/scripts/deploy.js to core/abi/ToolRegistry.json.
"""

import json
import os
import threading
import time
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from eth_account import Account
from eth_utils import keccak
from web3 import Web3
from web3.exceptions import ContractCustomError, ContractLogicError

ROOT = Path(__file__).resolve().parent.parent
ABI_FILE = ROOT / "core" / "abi" / "ToolRegistry.json"
DEFAULT_RPC_URL = "http://127.0.0.1:8545"
DEFAULT_SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com"
RECEIPT_TIMEOUT_SECONDS = 120


class ChainError(Exception):
    """Anything that went wrong talking to the chain, in a readable message."""


@lru_cache(maxsize=1)
def _abi() -> list:
    return json.loads(ABI_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _error_names() -> dict[str, str]:
    """4-byte selector -> custom error signature, to explain reverts."""
    names = {}
    for item in _abi():
        if item["type"] == "error":
            sig = f"{item['name']}({','.join(i['type'] for i in item['inputs'])})"
            names["0x" + keccak(text=sig)[:4].hex()] = sig
    return names


def _setting(name: str, default: str = "") -> str:
    load_dotenv(ROOT / ".env")
    return os.getenv(name, "").strip() or default


def network() -> str:
    """Which chain the backend uses: "local" or "sepolia"."""
    return _setting("CHAIN_NETWORK", "local").lower()


def _network_settings() -> tuple[str, str, str]:
    """(rpc_url, registry_address, private_key) for the selected network."""
    name = network()
    if name == "sepolia":
        rpc_url = _setting("SEPOLIA_RPC_URL", DEFAULT_SEPOLIA_RPC_URL)
        address, key = _setting("SEPOLIA_REGISTRY_ADDRESS"), _setting("SEPOLIA_PRIVATE_KEY")
        if not address or not key:
            raise ChainError("CHAIN_NETWORK=sepolia needs SEPOLIA_REGISTRY_ADDRESS and SEPOLIA_PRIVATE_KEY in .env")
    elif name == "local":
        rpc_url = _setting("CHAIN_RPC_URL", DEFAULT_RPC_URL)
        address, key = _setting("REGISTRY_ADDRESS"), _setting("CHAIN_PRIVATE_KEY")
        if not address or not key:
            raise ChainError("REGISTRY_ADDRESS and CHAIN_PRIVATE_KEY must be set in .env")
    else:
        raise ChainError(f"unknown CHAIN_NETWORK {name!r} (use local or sepolia)")
    return rpc_url, address, key


@lru_cache(maxsize=1)
def _connect():
    rpc_url, address, key = _network_settings()
    w3 = Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 15}))
    if not w3.is_connected():
        raise ChainError(f"cannot reach the chain at {rpc_url}")
    if not w3.eth.get_code(Web3.to_checksum_address(address)):
        raise ChainError(f"no contract at {address} on {rpc_url} (redeploy and update REGISTRY_ADDRESS?)")
    contract = w3.eth.contract(address=Web3.to_checksum_address(address), abi=_abi())
    return w3, contract, Account.from_key(key), rpc_url, w3.eth.chain_id


def reset_connection() -> None:
    """Forget the cached connection (e.g. after a redeploy or .env change)."""
    _connect.cache_clear()


def _to_bytes32(value: str) -> bytes:
    raw = bytes.fromhex(value.removeprefix("0x"))
    if len(raw) != 32:
        raise ChainError(f"expected a 32-byte hex value, got {value!r}")
    return raw


def _explain(exc: Exception) -> str:
    text = str(exc).lower()  # the revert data (selector + args) is somewhere in here
    for selector, signature in _error_names().items():
        if selector in text:
            return f"contract rejected the call: {signature}"
    return f"contract rejected the call: {exc}"


# One write at a time, so two quick clicks never reuse the same nonce. On Sepolia
# each write waits 10-20 s for its block.
_send_lock = threading.Lock()

# A public RPC is load-balanced: right after a write is mined, a read can land on a
# node that has not seen that block yet and return the old state. So for a minute
# after we write a tool, its reads ask for the state at (at least) that block.
FRESH_READ_SECONDS = 60
_written_at: dict[bytes, tuple[int, float]] = {}  # tool_key -> (block number, when)


def _read(fn, tool_key: bytes):
    """Call a view function, never returning state older than our last write."""
    written = _written_at.get(tool_key)
    if not written or time.time() - written[1] > FRESH_READ_SECONDS:
        return fn.call()
    for _ in range(10):
        try:
            return fn.call(block_identifier=written[0])
        except Exception:  # this node does not have the block yet
            time.sleep(1)
    return fn.call()


def _send(fn) -> dict:
    """Sign, send and wait for a contract write. Returns tx hash, block and sender."""
    w3, _, account, _, chain_id = _connect()
    with _send_lock:
        try:
            tx = fn.build_transaction({
                "from": account.address,
                "nonce": w3.eth.get_transaction_count(account.address, "pending"),
                "chainId": chain_id,
            })
        except (ContractCustomError, ContractLogicError) as exc:  # reverted during gas estimation
            raise ChainError(_explain(exc)) from exc
        signed = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        try:
            receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=RECEIPT_TIMEOUT_SECONDS)
        except Exception as exc:  # e.g. web3's TimeExhausted
            raise ChainError(f"transaction {tx_hash.to_0x_hex()} not mined after {RECEIPT_TIMEOUT_SECONDS}s") from exc
    if receipt["status"] != 1:
        raise ChainError(f"transaction {tx_hash.to_0x_hex()} reverted")
    return {"tx_hash": tx_hash.to_0x_hex(), "block_number": receipt["blockNumber"], "from": account.address}


# --- contract calls --------------------------------------------------------

def _remember_write(key: bytes, tx: dict) -> dict:
    _written_at[key] = (tx["block_number"], time.time())
    return tx


def approve(tool_key: str, def_hash: str, risk_score: int) -> dict:
    contract, key = _connect()[1], _to_bytes32(tool_key)
    return _remember_write(key, _send(contract.functions.approve(key, _to_bytes32(def_hash), int(risk_score))))


def revoke(tool_key: str) -> dict:
    contract, key = _connect()[1], _to_bytes32(tool_key)
    return _remember_write(key, _send(contract.functions.revoke(key)))


def get_approval(tool_key: str) -> dict | None:
    """The on-chain record, or None if this tool was never approved."""
    contract, key = _connect()[1], _to_bytes32(tool_key)
    def_hash, approver, timestamp, risk_score, active = _read(contract.functions.getApproval(key), key)
    if timestamp == 0:
        return None
    return {
        "def_hash": "0x" + def_hash.hex(),
        "approver": approver,
        "timestamp": timestamp,
        "risk_score": risk_score,
        "active": active,
    }


def verify(tool_key: str, def_hash: str) -> bool:
    contract, key = _connect()[1], _to_bytes32(tool_key)
    return _read(contract.functions.verify(key, _to_bytes32(def_hash)), key)


def info() -> dict:
    """Connection details for the API / dashboard."""
    _, contract, account, rpc_url, chain_id = _connect()
    return {"network": network(), "rpc_url": rpc_url, "chain_id": chain_id,
            "registry_address": contract.address, "backend_account": account.address}
