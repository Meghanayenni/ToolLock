"""Print every tool from every demo server with its tool_key and def_hash.

Usage:  python -m core.list_tools
"""

from core.fetcher import fetch_all_sync
from core.fingerprint import fingerprint


def main() -> None:
    tools, errors = fetch_all_sync()
    print(f"{'SERVER':<9} {'TOOL':<18} {'TOOL_KEY':<66} DEF_HASH")
    for tool in tools:
        f = fingerprint(tool)
        print(f"{f['server_id']:<9} {f['name']:<18} {f['tool_key']:<66} {f['def_hash']}")
    for server_id, message in errors.items():
        print(f"ERROR {server_id}: {message}")


if __name__ == "__main__":
    main()
