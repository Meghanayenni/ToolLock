"""Integrity monitor: compare live tool definitions with the on-chain approvals.

Status per live tool:
  VERIFIED    approved on-chain and the live hash matches       -> allowed
  UNAPPROVED  never approved on-chain                            -> not allowed
  REVOKED     an approval exists but was revoked                 -> not allowed
  CHANGED     approved, but the live hash differs (rug pull!)    -> BLOCKED
For CHANGED tools a line-by-line diff of approved (from SQLite) vs live is added.
"""

import difflib
import json
import time

from core import chain, db
from core.fetcher import fetch_all_sync
from core.fingerprint import fingerprint
from core.scanner.rules import INVISIBLE_CHARS

STATUSES = ("VERIFIED", "UNAPPROVED", "REVOKED", "CHANGED")


def _visible(text: str) -> str:
    return INVISIBLE_CHARS.sub(lambda m: f"<U+{ord(m.group(0)):04X}>", text)


def readable_lines(canonical: dict) -> list[str]:
    """Render a definition as lines a human can diff: description split on its
    own line breaks, schema pretty-printed, invisible characters made visible."""
    lines = [f"server_id: {canonical['server_id']}", f"name: {canonical['name']}", "description:"]
    lines += [f"  {_visible(line)}" for line in (canonical["description"] or "").split("\n")]
    lines.append("inputSchema:")
    schema = json.dumps(canonical["inputSchema"], indent=2, sort_keys=True, ensure_ascii=False)
    lines += [f"  {_visible(line)}" for line in schema.split("\n")]
    return lines


def diff_definitions(approved: dict, live: dict) -> dict:
    """Line diff between two canonical definitions.

    Returns a unified diff (for terminals) and a list of {op, text} lines with
    op in equal/remove/add (for a red/green view in the dashboard).
    """
    old, new = readable_lines(approved), readable_lines(live)
    lines = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=old, b=new, autojunk=False).get_opcodes():
        if tag == "equal":
            lines += [{"op": "equal", "text": t} for t in old[i1:i2]]
        else:
            lines += [{"op": "remove", "text": t} for t in old[i1:i2]]
            lines += [{"op": "add", "text": t} for t in new[j1:j2]]
    unified = "\n".join(difflib.unified_diff(old, new, "approved", "live", lineterm=""))
    return {
        "unified": unified,
        "lines": lines,
        "added": sum(1 for l in lines if l["op"] == "add"),
        "removed": sum(1 for l in lines if l["op"] == "remove"),
    }


def status_for(tool: dict) -> dict:
    """Integrity status for one fingerprinted live tool (see core.fingerprint)."""
    onchain = chain.get_approval(tool["tool_key"])
    if onchain is None:
        status = "UNAPPROVED"
    elif not onchain["active"]:
        status = "REVOKED"
    elif chain.verify(tool["tool_key"], tool["def_hash"]):
        status = "VERIFIED"
    else:
        status = "CHANGED"

    local = db.get_approval(tool["tool_key"])
    result = {
        "server_id": tool["server_id"],
        "name": tool["name"],
        "tool_key": tool["tool_key"],
        "status": status,
        "allowed": status == "VERIFIED",
        "live_hash": tool["def_hash"],
        "onchain": onchain,
        "approval": {k: local[k] for k in ("def_hash", "risk_score", "verdict", "tx_hash", "approver",
                                           "approved_at", "revoked_at", "revoke_tx_hash")} if local else None,
        "diff": None,
    }
    if status == "CHANGED":
        if local and local["def_hash"] == onchain["def_hash"]:
            result["diff"] = diff_definitions(json.loads(local["canonical_json"]), json.loads(tool["canonical_json"]))
        else:
            result["diff_error"] = "the approved definition is not stored locally, so no diff can be shown"
    return result


def check(log_events: bool = True, fetched: tuple[list[dict], dict] | None = None) -> dict:
    """Compare every live tool with the chain. Fetches the tools unless `fetched`
    (the (tools, errors) result of a fetch made just now) is given."""
    tools, errors = fetched if fetched is not None else fetch_all_sync()
    results = [status_for(fingerprint(t)) for t in tools]
    summary = {s: sum(1 for r in results if r["status"] == s) for s in STATUSES}

    if log_events:
        for r in results:
            if r["status"] == "CHANGED":
                data = {"approved_hash": r["onchain"]["def_hash"], "live_hash": r["live_hash"]}
                db.log_event("RUGPULL_DETECTED",
                             f"{r['server_id']}:{r['name']} changed after approval: live hash no longer "
                             f"matches the on-chain hash", r, data)
                db.log_event("BLOCKED", f"{r['server_id']}:{r['name']} blocked until it is re-scanned and "
                             f"re-approved", r, data)
        db.log_event("CHECK", "Integrity check: " + ", ".join(f"{n} {s.lower()}" for s, n in summary.items()),
                     data={"summary": summary, "errors": errors})

    return {"checked_at": time.time(), "summary": summary, "results": results, "errors": errors}
