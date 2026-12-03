"""Scanner: rules + AI judge -> one risk score and verdict (SPEC section 7).

risk_score = max(rules_score, ai_score)   when the AI answered
risk_score = rules_score                  when it did not
verdict: < 30 SAFE, 30-69 SUSPICIOUS, >= 70 MALICIOUS

Design decision: the AI judge can only escalate risk, never reduce it. The
rules are deterministic evidence; a description crafted to talk the model into
a low score must still be caught by them. Both scores stay in the result
(rules_score, ai_score) so the UI can show e.g. "rules: 100, AI: 85".
"""

from core.fingerprint import def_hash, tool_key
from core.scanner.ai_judge import judge
from core.scanner.rules import SEVERITY_WEIGHT, attack_types, rules_score, scan_rules


def verdict_for(score: int) -> str:
    if score >= 70:
        return "MALICIOUS"
    if score >= 30:
        return "SUSPICIOUS"
    return "SAFE"


def _top_rule_reasons(findings: list[dict], limit: int = 3) -> list[str]:
    """One plain-English reason per rule, most severe first."""
    reasons, seen = [], set()
    for f in sorted(findings, key=lambda f: -SEVERITY_WEIGHT[f["severity"]]):
        if f["rule_id"] not in seen:
            seen.add(f["rule_id"])
            reasons.append(f["explanation"])
    return reasons[:limit]


def scan_tool(tool: dict, known_tool_names: set[str] | None = None, use_ai: bool = True,
              fresh_ai: bool = False) -> dict:
    """Scan one tool definition. fresh_ai=True ignores the AI cache."""
    h = def_hash(tool)
    findings = scan_rules(tool, known_tool_names)
    r_score = rules_score(findings)

    ai, ai_status = judge(tool, h, use_cache=not fresh_ai) if use_ai else (None, "skipped: AI disabled")
    if ai:
        score = max(r_score, ai["risk_score"])  # AI may raise the risk, never lower it
        reasons = ai["reasons"] or _top_rule_reasons(findings)
        types = sorted(set(attack_types(findings)) | set(ai["attack_types"]))
        ai_quotes = ai["suspicious_quotes"]
    else:
        score = r_score
        reasons = _top_rule_reasons(findings)
        types = attack_types(findings)
        ai_quotes = []

    quotes = list(dict.fromkeys([f["matched_text"] for f in findings] + ai_quotes))

    return {
        "server_id": tool["server_id"],
        "name": tool["name"],
        "tool_key": tool_key(tool["server_id"], tool["name"]),
        "def_hash": h,
        "risk_score": score,
        "verdict": verdict_for(score),
        "rules_score": r_score,
        "ai_score": ai["risk_score"] if ai else None,
        "ai_verdict": ai["verdict"] if ai else None,
        "ai_status": ai_status,
        "attack_types": types,
        "reasons": reasons,
        "suspicious_quotes": quotes,
        "findings": findings,
    }


def scan_tools(tools: list[dict], use_ai: bool = True) -> list[dict]:
    """Scan a batch. Every tool name in the batch counts as 'known' for shadowing checks."""
    names = {t["name"] for t in tools}
    return [scan_tool(t, names, use_ai) for t in tools]
