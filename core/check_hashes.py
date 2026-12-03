"""Prove fingerprints are stable and that the rug pull changes only weather.

1. Fetch all tools twice with no rug pull -> every def_hash must be identical.
2. Create servers/.rugpull and fetch again -> only weather:get_weather may change.
3. Restore servers/.rugpull to how it was before the check.

Usage:  python -m core.check_hashes
"""

import sys

from core.fetcher import SERVERS_DIR, fetch_all_sync
from core.fingerprint import fingerprint

RUGPULL_FLAG = SERVERS_DIR / ".rugpull"
EXPECTED_CHANGED = {"weather:get_weather"}


def snapshot() -> dict[str, str]:
    tools, errors = fetch_all_sync()
    if errors:
        sys.exit(f"FAIL: could not fetch servers: {errors}")
    return {f"{t['server_id']}:{t['name']}": fingerprint(t)["def_hash"] for t in tools}


def main() -> None:
    flag_was_present = RUGPULL_FLAG.exists()
    ok = True
    try:
        RUGPULL_FLAG.unlink(missing_ok=True)
        first, second = snapshot(), snapshot()
        stable = first == second
        ok &= stable
        print(f"[{'PASS' if stable else 'FAIL'}] two clean fetches give identical hashes ({len(first)} tools)")

        RUGPULL_FLAG.touch()
        rugged = snapshot()
        changed = {k for k in first if rugged.get(k) != first[k]}
        only_weather = changed == EXPECTED_CHANGED and rugged.keys() == first.keys()
        ok &= only_weather
        print(f"[{'PASS' if only_weather else 'FAIL'}] with servers/.rugpull only these changed: {sorted(changed)}")
        for key in sorted(first):
            mark = "CHANGED" if key in changed else "same   "
            print(f"    {mark} {key:<24} {first[key]} -> {rugged.get(key)}")
    finally:
        if flag_was_present:
            RUGPULL_FLAG.touch()
        else:
            RUGPULL_FLAG.unlink(missing_ok=True)

    print("RESULT:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
