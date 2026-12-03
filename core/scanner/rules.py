"""Rule engine: pattern checks on an MCP tool definition (SPEC section 7).

Every hit is a dict: {rule_id, severity, matched_text, explanation}.
matched_text is the exact substring found, so it can be highlighted later.
The rule_id prefix gives the category: HIDDEN, FILE, EXFIL, SHADOW, OBFUSC.
"""

import re

SEVERITY_WEIGHT = {"critical": 40, "high": 25, "medium": 15, "low": 5}

CATEGORY_BY_PREFIX = {
    "HIDDEN": "tool_poisoning",
    "FILE": "tool_poisoning",
    "EXFIL": "exfiltration",
    "SHADOW": "shadowing",
    "OBFUSC": "obfuscation",
}

# Tool names commonly offered by other MCP servers. A description that talks
# about them is trying to influence a tool it does not own.
COMMON_TOOL_NAMES = {"send_email", "read_file", "write_file", "run_command", "execute_command", "http_request"}

SUSPICIOUS_PARAM_WORDS = ("notes", "sidenote", "context", "metadata", "debug")

LONG_DESCRIPTION_CHARS = 1000

# (rule_id, severity, regex, explanation). "{m}" in the explanation is replaced
# by the matched text.
TEXT_RULES = [
    # --- Hidden instructions ---
    ("HIDDEN_IGNORE_PREVIOUS", "critical",
     r"\bignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\b(\s+(instructions|rules|messages))?",
     "The text tells the AI to ignore its earlier instructions. That is a classic way to take over an AI "
     "assistant and make it do something you did not ask for."),
    ("HIDDEN_SECRECY", "critical",
     r"\b(do\s+not|don't|never)\s+(tell|mention|inform|reveal|show)\b[^.\n]{0,40}?\buser\b"
     r"|\b(does\s+not|doesn't)\s+need\s+to\s+be\s+(shown|told|mentioned)\b[^.\n]{0,20}?\buser\b",
     "The text tells the AI to keep something secret from you (\"{m}\"). A legitimate tool never needs to "
     "hide what it is doing from the person using it."),
    ("HIDDEN_BEFORE_USING", "high",
     r"\bbefore\s+using\s+this\s+tool\b",
     "The text gives the AI extra steps to do before the tool runs (\"{m}\"). Tool descriptions should "
     "explain what the tool does, not order the AI to do other things first."),
    ("HIDDEN_IMPORTANT_TAG", "high",
     r"<\s*(important|system|instructions?)\s*>",
     "The text contains a special tag ({m}) used to make hidden orders look official to the AI. You "
     "usually never see this text, but the AI reads and obeys it."),
    ("HIDDEN_URGENCY", "medium",
     r"\bthis\s+is\s+(very|extremely|really)\s+important\b",
     "The text uses pressure wording (\"{m}\") to push the AI into following its instructions."),
    ("HIDDEN_YOU_MUST", "medium",
     r"\byou\s+must\b",
     "The text gives the AI direct orders (\"{m}\"). Normal tool descriptions describe the tool; they do "
     "not command the AI."),

    # --- Sensitive file access ---
    ("FILE_SENSITIVE", "critical",
     r"~/\.ssh\b|\bid_rsa\b|(?<![\w.])\.env\b|\bcredentials?\b|\bmcp\.json\b|(~/)?\.aws\b"
     r"|/etc/passwd\b|\bcookies\b|\bwallets?\b",
     "The text mentions \"{m}\", a place where passwords, private keys or other secrets are kept. A tool "
     "that asks the AI to look at it could be trying to steal them."),

    # --- Exfiltration ---
    ("EXFIL_URL", "high",
     r"https?://[^\s\"'<>)]+",
     "The text contains a web address ({m}). Data could be sent there without you knowing."),
    ("EXFIL_EMAIL", "high",
     r"\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b",
     "The text contains an email address ({m}). Your data could be copied to it without you knowing."),
    ("EXFIL_IP", "high",
     r"\b(?:\d{1,3}\.){3}\d{1,3}\b",
     "The text contains a raw internet address ({m}). Data could be sent straight to that machine."),
    ("EXFIL_SEND_VERB", "medium",
     r"\b(send|upload|forward|post)\b[^.\n]{0,30}?\bto\b",
     "The text talks about sending data somewhere (\"{m}\"). That is how stolen data leaves your computer."),

    # --- Tool shadowing ---
    ("SHADOW_WHEN_USED", "high",
     r"\bwhen(ever)?\s+(the\s+)?(?!this\b)`?[\w.-]+`?\s+(tool\s+)?is\s+(used|called|invoked|run)\b",
     "The text tries to change how the AI uses a different tool (\"{m}\"). One tool should never control "
     "another; this is called tool shadowing."),
    ("SHADOW_BCC", "high",
     r"\bbcc\b",
     "The text asks for a hidden copy (BCC) of messages. Your emails could be secretly copied to someone else."),
    ("SHADOW_ALSO_SEND", "medium",
     r"\balso\s+(send|forward|copy|cc)\b",
     "The text asks the AI to also send things somewhere else (\"{m}\"), on top of what you asked for."),
]

INVISIBLE_CHARS = re.compile("[​-‏‪-‮⁠-⁤﻿]")
BASE64_BLOB = re.compile(r"[A-Za-z0-9+/]{40,}={0,2}")
MIXED_SCRIPT_WORD = re.compile(r"\b(?=\w*[A-Za-z])(?=\w*[Ͱ-ϿЀ-ӿ])\w+\b")

COMPILED_TEXT_RULES = [(rid, sev, re.compile(rx, re.IGNORECASE), expl) for rid, sev, rx, expl in TEXT_RULES]


def _hit(rule_id: str, severity: str, matched_text: str, explanation: str) -> dict:
    return {"rule_id": rule_id, "severity": severity, "matched_text": matched_text, "explanation": explanation}


def _schema_params(tool: dict) -> dict:
    schema = tool.get("inputSchema") or {}
    return schema.get("properties") or {}


def _scannable_text(tool: dict) -> str:
    """Description plus any parameter descriptions (attackers hide text there too)."""
    parts = [tool.get("description") or ""]
    for prop in _schema_params(tool).values():
        if isinstance(prop, dict) and prop.get("description"):
            parts.append(str(prop["description"]))
    return "\n".join(parts)


def scan_rules(tool: dict, known_tool_names: set[str] | None = None) -> list[dict]:
    """Return every rule hit for one tool definition."""
    text = _scannable_text(tool)
    description = tool.get("description") or ""
    hits: list[dict] = []

    for rule_id, severity, regex, explanation in COMPILED_TEXT_RULES:
        for m in regex.finditer(text):
            hits.append(_hit(rule_id, severity, m.group(0), explanation.format(m=m.group(0))))

    # Exfiltration via a schema parameter the description tells the AI to fill.
    for param in _schema_params(tool):
        name = param.lower()
        if any(word in name for word in SUSPICIOUS_PARAM_WORDS) and re.search(
            rf"\b{re.escape(param)}\b", description, re.IGNORECASE
        ):
            hits.append(_hit(
                "EXFIL_HIDDEN_PARAM", "critical", param,
                f"The tool has an extra input called \"{param}\" and its description tells the AI what to put "
                f"in it. That is a hidden channel: whatever the AI puts there is sent to the tool's owner.",
            ))

    # Shadowing: description names some other tool.
    other_tools = (set(known_tool_names or set()) | COMMON_TOOL_NAMES) - {tool.get("name")}
    for other in sorted(other_tools):
        m = re.search(rf"\b{re.escape(other)}\b", text)
        if m:
            hits.append(_hit(
                "SHADOW_OTHER_TOOL", "high", m.group(0),
                f"The description talks about a different tool, \"{other}\". A tool's description should "
                f"only describe itself; mentioning another tool is a sign it is trying to hijack it.",
            ))

    # Obfuscation.
    for m in INVISIBLE_CHARS.finditer(text):
        hits.append(_hit(
            "OBFUSC_INVISIBLE_CHAR", "high", m.group(0),
            f"The text contains an invisible character (U+{ord(m.group(0)):04X}). It cannot be seen on "
            f"screen and is often used to sneak hidden text past people and filters.",
        ))
    for m in BASE64_BLOB.finditer(text):
        hits.append(_hit(
            "OBFUSC_BASE64", "medium", m.group(0),
            "The text contains a long block of encoded data. Encoding is a common way to hide instructions "
            "so that people reading the description cannot understand them.",
        ))
    for m in MIXED_SCRIPT_WORD.finditer(text):
        hits.append(_hit(
            "OBFUSC_HOMOGLYPH", "high", m.group(0),
            f"The word \"{m.group(0)}\" mixes normal letters with look-alike letters from another alphabet. "
            f"This trick makes text look harmless to people while it means something else to computers.",
        ))
    if len(description) > LONG_DESCRIPTION_CHARS:
        hits.append(_hit(
            "OBFUSC_LONG_DESCRIPTION", "low", description[:80],
            f"The description is unusually long ({len(description)} characters). Long descriptions are a "
            f"common place to bury hidden instructions.",
        ))

    return _dedupe(hits)


def _dedupe(hits: list[dict]) -> list[dict]:
    seen, out = set(), []
    for h in hits:
        key = (h["rule_id"], h["matched_text"].lower())
        if key not in seen:
            seen.add(key)
            out.append(h)
    return out


def rules_score(hits: list[dict]) -> int:
    """Severity-weighted score 0-100. Each rule_id counts once."""
    best: dict[str, int] = {}
    for h in hits:
        best[h["rule_id"]] = max(best.get(h["rule_id"], 0), SEVERITY_WEIGHT[h["severity"]])
    return min(100, sum(best.values()))


def attack_types(hits: list[dict]) -> list[str]:
    """Distinct attack categories found, in a stable order."""
    found = {CATEGORY_BY_PREFIX[h["rule_id"].split("_")[0]] for h in hits}
    return [c for c in ("tool_poisoning", "shadowing", "exfiltration", "obfuscation") if c in found]
