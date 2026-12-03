"""Deterministic fingerprints for MCP tool definitions (SPEC section 5).

- canonical object: {server_id, name, description, inputSchema}
- serialized with sorted keys, compact separators, ensure_ascii=False
- def_hash = SHA-256 of the UTF-8 bytes  -> bytes32 on-chain
- tool_key = keccak256("<server_id>:<tool_name>") -> bytes32 on-chain
Both are returned as 0x-prefixed 64-char hex strings.
"""

import hashlib
import json

from eth_utils import keccak


def canonical_object(tool: dict) -> dict:
    return {
        "server_id": tool["server_id"],
        "name": tool["name"],
        "description": tool["description"],
        "inputSchema": tool["inputSchema"],
    }


def canonical_json(tool: dict) -> str:
    return json.dumps(canonical_object(tool), sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def def_hash(tool: dict) -> str:
    return "0x" + hashlib.sha256(canonical_json(tool).encode("utf-8")).hexdigest()


def tool_key(server_id: str, tool_name: str) -> str:
    return "0x" + keccak(text=f"{server_id}:{tool_name}").hex()


def fingerprint(tool: dict) -> dict:
    """Return the tool plus its tool_key, def_hash and canonical JSON."""
    return {
        **tool,
        "tool_key": tool_key(tool["server_id"], tool["name"]),
        "def_hash": def_hash(tool),
        "canonical_json": canonical_json(tool),
    }
