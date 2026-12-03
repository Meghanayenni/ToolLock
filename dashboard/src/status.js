// One place that decides how a tool's state is shown.
// Integrity (chain) wins over the scan verdict: a CHANGED tool is blocked no matter what.
// Every class below reads a palette variable from index.css.

export const STATUS = {
  VERIFIED: { label: "Verified", icon: "check", tone: "verified" },
  CHANGED: { label: "Changed · blocked", icon: "triangle", tone: "danger" },
  REVOKED: { label: "Revoked", icon: "ban", tone: "danger" },
  MALICIOUS: { label: "Malicious", icon: "triangle", tone: "danger" },
  SUSPICIOUS: { label: "Suspicious", icon: "triangle", tone: "warn" },
  PENDING: { label: "Awaiting approval", icon: "circle", tone: "neutral" },
  UNKNOWN: { label: "Chain offline", icon: "question", tone: "neutral" },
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

// Full class strings (so Tailwind can see them) per tone.
export const TONE = {
  verified: { text: "text-verified", bg: "bg-verified-bg", border: "border-verified", bar: "bg-verified" },
  warn: { text: "text-warn", bg: "bg-warn-bg", border: "border-warn", bar: "bg-warn" },
  danger: { text: "text-danger", bg: "bg-danger-bg", border: "border-danger", bar: "bg-danger" },
  neutral: { text: "text-ink-2", bg: "bg-sunk", border: "border-line", bar: "bg-ink-3" },
};

export const VERDICT_TONE = { SAFE: "verified", SUSPICIOUS: "warn", MALICIOUS: "danger" };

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
