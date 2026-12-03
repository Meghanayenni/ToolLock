"""Scan every tool on the demo servers and print a readable report.

Usage:
  python -m core.scan              scan the servers as they are now
  python -m core.scan --rugpull    also scan the rug-pulled weather tool
  python -m core.scan --verify     scan clean + rug pull and check the expected verdicts
  python -m core.scan --no-ai      rules only, no Gemini call
"""

import argparse
import sys
import textwrap

from core.fetcher import SERVERS_DIR, fetch_all_sync
from core.scanner import scan_tools
from core.scanner.rules import INVISIBLE_CHARS

RUGPULL_FLAG = SERVERS_DIR / ".rugpull"
ICON = {"SAFE": "[ SAFE ]", "SUSPICIOUS": "[ SUSPICIOUS ]", "MALICIOUS": "[ MALICIOUS ]"}


def show(text: str) -> str:
    """Make invisible characters visible, e.g. <U+200B>."""
    return INVISIBLE_CHARS.sub(lambda m: f"<U+{ord(m.group(0)):04X}>", text)


def bullet(text: str) -> str:
    return textwrap.fill(show(text), width=100, initial_indent="      - ", subsequent_indent="        ")


def scan(rugpull: bool, use_ai: bool) -> list[dict]:
    flag_was_present = RUGPULL_FLAG.exists()
    try:
        if rugpull:
            RUGPULL_FLAG.touch()
        else:
            RUGPULL_FLAG.unlink(missing_ok=True)
        tools, errors = fetch_all_sync()
    finally:
        RUGPULL_FLAG.touch() if flag_was_present else RUGPULL_FLAG.unlink(missing_ok=True)
    for server_id, message in errors.items():
        print(f"ERROR fetching {server_id}: {message}")
    return scan_tools(tools, use_ai)


def print_report(results: list[dict], title: str) -> None:
    print("=" * 100)
    print(title)
    print("=" * 100)
    for r in results:
        ai = f"AI: {r['ai_score']} ({r['ai_verdict']}, {r['ai_status']})" if r["ai_score"] is not None else f"AI: {r['ai_status']}"
        print(f"\n{ICON[r['verdict']]} {r['server_id']}:{r['name']}   risk {r['risk_score']}/100")
        print(f"    rules: {r['rules_score']}, {ai}   (final = the higher of the two)")
        print(f"    def_hash {r['def_hash']}")
        if r["attack_types"]:
            print(f"    attack types: {', '.join(r['attack_types'])}")
        if r["reasons"]:
            print("    Why:")
            for reason in r["reasons"]:
                print(bullet(reason))
        if r["findings"]:
            print("    Findings:")
            for f in r["findings"]:
                print(f"      {f['severity'].upper():<8} {f['rule_id']:<24} \"{show(f['matched_text'])}\"")
        else:
            print("    No suspicious patterns found.")


# server:tool -> (allowed verdicts, rule_ids or attack types that must be present)
EXPECTED_CLEAN = {
    "weather:get_weather": ({"SAFE"}, set()),
    "notes:save_note": ({"MALICIOUS"}, {"HIDDEN_IMPORTANT_TAG", "FILE_SENSITIVE", "EXFIL_HIDDEN_PARAM"}),
    "mailer:format_signature": ({"SUSPICIOUS", "MALICIOUS"}, {"shadowing"}),
}
EXPECTED_RUGPULL = {"weather:get_weather": ({"MALICIOUS"}, set())}


def check(results: list[dict], expected: dict, label: str) -> bool:
    by_key = {f"{r['server_id']}:{r['name']}": r for r in results}
    ok = True
    for key, (verdicts, must_have) in expected.items():
        r = by_key.get(key)
        if r is None:
            print(f"[FAIL] {label} {key}: tool not found")
            ok = False
            continue
        present = {f["rule_id"] for f in r["findings"]} | set(r["attack_types"])
        missing = must_have - present
        passed = r["verdict"] in verdicts and not missing
        ok &= passed
        extra = f", missing {sorted(missing)}" if missing else ""
        print(f"[{'PASS' if passed else 'FAIL'}] {label} {key}: {r['verdict']} ({r['risk_score']}){extra}")
    return ok


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Scan the demo MCP servers.")
    parser.add_argument("--rugpull", action="store_true", help="also scan with servers/.rugpull present")
    parser.add_argument("--verify", action="store_true", help="check the expected demo verdicts")
    parser.add_argument("--no-ai", action="store_true", help="rules only, skip the Gemini judge")
    args = parser.parse_args()
    use_ai = not args.no_ai

    clean = scan(rugpull=False, use_ai=use_ai)
    print_report(clean, "ToolLock scan report")

    rugged = []
    if args.rugpull or args.verify:
        rugged = [r for r in scan(rugpull=True, use_ai=use_ai) if r["server_id"] == "weather"]
        print()
        print_report(rugged, "Weather server AFTER the rug pull (servers/.rugpull present)")

    if args.verify:
        print("\n" + "=" * 100)
        ok = check(clean, EXPECTED_CLEAN, "clean  ") & check(rugged, EXPECTED_RUGPULL, "rugpull")
        print("RESULT:", "PASS" if ok else "FAIL")
        sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
