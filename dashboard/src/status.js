// One place that decides how a tool's state is shown.
// Integrity (chain) wins over the scan verdict: a CHANGED tool is blocked no matter what.

export const STATUS = {
  VERIFIED: { label: "Verified", icon: "✓", tone: "ok", hint: "Matches its on-chain approval" },
  CHANGED: { label: "Changed · Blocked", icon: "🚨", tone: "bad", hint: "Definition changed after approval" },
  REVOKED: { label: "Revoked", icon: "⛔", tone: "bad", hint: "Approval revoked on-chain" },
  MALICIOUS: { label: "Malicious", icon: "⛔", tone: "bad", hint: "Scanner verdict: do not approve" },
  SUSPICIOUS: { label: "Suspicious", icon: "⚠", tone: "warn", hint: "Review before approving" },
  PENDING: { label: "Awaiting approval", icon: "○", tone: "idle", hint: "Scanned safe, not approved yet" },
  UNKNOWN: { label: "Chain offline", icon: "?", tone: "idle", hint: "Could not read the blockchain" },
};

export function statusOf(tool) {
  const integrity = tool.integrity?.status;
  if (!integrity) return "UNKNOWN";
  if (integrity === "UNAPPROVED") {
    const verdict = tool.scan?.verdict;
    return verdict === "MALICIOUS" || verdict === "SUSPICIOUS" ? verdict : "PENDING";
  }
  return integrity;
}

export const TONE = {
  ok: { text: "text-ok", bg: "bg-ok/10", border: "border-ok/40", dot: "bg-ok" },
  warn: { text: "text-warn", bg: "bg-warn/10", border: "border-warn/40", dot: "bg-warn" },
  bad: { text: "text-bad", bg: "bg-bad/10", border: "border-bad/50", dot: "bg-bad" },
  idle: { text: "text-ink-300", bg: "bg-ink-800", border: "border-ink-600", dot: "bg-ink-400" },
};

export function shortHash(h, n = 6) {
  return h ? `${h.slice(0, n + 2)}…${h.slice(-n)}` : "—";
}

export function timeAgo(ts) {
  if (!ts) return "never";
  const s = Math.max(0, Math.round(Date.now() / 1000 - ts));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return new Date(ts * 1000).toLocaleTimeString();
}

export function clock(ts) {
  return ts ? new Date(ts * 1000).toLocaleTimeString([], { hour12: false }) : "—";
}
