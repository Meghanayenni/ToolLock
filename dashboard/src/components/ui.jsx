import { useState } from "react";
import { STATUS, TONE } from "../status.js";

export function StatusBadge({ status, size = "sm" }) {
  const s = STATUS[status];
  const t = TONE[s.tone];
  const pad = size === "lg" ? "px-3 py-1.5 text-xs" : "px-2 py-1 text-[10px]";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border font-mono font-semibold uppercase tracking-wider ${pad} ${t.text} ${t.bg} ${t.border}`}>
      <span aria-hidden>{s.icon}</span>
      {s.label}
    </span>
  );
}

export function Hash({ value, short = false, className = "" }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="font-mono text-ink-400">—</span>;
  const shown = short ? `${value.slice(0, 10)}…${value.slice(-8)}` : value;
  return (
    <button
      type="button"
      title={copied ? "Copied" : `${value} (click to copy)`}
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className={`cursor-copy break-all text-left font-mono hover:text-accent ${className}`}
    >
      {copied ? "copied ✓" : shown}
    </button>
  );
}

const BUTTON = {
  primary: "bg-accent text-ink-950 hover:bg-white",
  ok: "bg-ok text-ink-950 hover:brightness-110",
  danger: "bg-bad text-white hover:brightness-110",
  ghost: "border border-ink-600 text-ink-100 hover:border-ink-400 hover:bg-ink-800",
  dangerGhost: "border border-bad/60 text-bad hover:bg-bad/10",
};

export function Button({ kind = "ghost", busy = false, children, className = "", ...props }) {
  return (
    <button
      type="button"
      disabled={busy || props.disabled}
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 ${BUTTON[kind]} ${className}`}
    >
      {busy && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Panel({ children, className = "" }) {
  return <section className={`rounded-xl border border-ink-700 bg-ink-900/80 backdrop-blur ${className}`}>{children}</section>;
}
