"""web3.py client for the ToolRegistry contract.

Settings come from .env:
  CHAIN_RPC_URL      default http://127.0.0.1:8545 (local Hardhat node)
  CHAIN_PRIVATE_KEY  the contract owner's key (the ToolLock backend key)
  REGISTRY_ADDRESS   deployed ToolRegistry address
The ABI is exported by contracts/scripts/deploy.js to core/abi/ToolRegistry.json.
"""

import json
import os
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


@lru_cache(maxsize=1)
def _connect():
    rpc_url = _setting("CHAIN_RPC_URL", DEFAULT_RPC_URL)
    address = _setting("REGISTRY_ADDRESS")
    key = _setting("CHAIN_PRIVATE_KEY")
    if not address or not key:
        raise ChainError("REGISTRY_ADDRESS and CHAIN_PRIVATE_KEY must be set in .env")
    w3 = Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 15}))
    if not w3.is_connected():
        raise ChainError(f"cannot reach the chain at {rpc_url}")
    if not w3.eth.get_code(Web3.to_checksum_address(address)):
        raise ChainError(f"no contract at {address} on {rpc_url} (redeploy and update REGISTRY_ADDRESS?)")
    contract = w3.eth.contract(address=Web3.to_checksum_address(address), abi=_abi())
    return w3, contract, Account.from_key(key)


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


def _send(fn) -> dict:
    """Sign, send and wait for a contract write. Returns tx hash, block and sender."""
    w3, _, account = _connect()
    try:
        tx = fn.build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "chainId": w3.eth.chain_id,
        })
    except (ContractCustomError, ContractLogicError) as exc:  # reverted during gas estimation
        raise ChainError(_explain(exc)) from exc
    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=RECEIPT_TIMEOUT_SECONDS)
    if receipt["status"] != 1:
        raise ChainError(f"transaction {tx_hash.to_0x_hex()} reverted")
    return {"tx_hash": tx_hash.to_0x_hex(), "block_number": receipt["blockNumber"], "from": account.address}


# --- contract calls --------------------------------------------------------

def approve(tool_key: str, def_hash: str, risk_score: int) -> dict:
    _, contract, _ = _connect()
    return _send(contract.functions.approve(_to_bytes32(tool_key), _to_bytes32(def_hash), int(risk_score)))


def revoke(tool_key: str) -> dict:
    _, contract, _ = _connect()
    return _send(contract.functions.revoke(_to_bytes32(tool_key)))


def get_approval(tool_key: str) -> dict | None:
    """The on-chain record, or None if this tool was never approved."""
    _, contract, _ = _connect()
    def_hash, approver, timestamp, risk_score, active = contract.functions.getApproval(_to_bytes32(tool_key)).call()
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
    _, contract, _ = _connect()
    return contract.functions.verify(_to_bytes32(tool_key), _to_bytes32(def_hash)).call()


def info() -> dict:
    """Connection details for the API / dashboard."""
    w3, contract, account = _connect()
    return {"rpc_url": _setting("CHAIN_RPC_URL", DEFAULT_RPC_URL), "chain_id": w3.eth.chain_id,
            "registry_address": contract.address, "backend_account": account.address}
