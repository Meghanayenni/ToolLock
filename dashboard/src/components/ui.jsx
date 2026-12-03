import { useState } from "react";
import { STATUS, TONE } from "../status.js";
import { Ban, Check, Circle, Question, Triangle } from "./icons.jsx";

const ICONS = { check: Check, triangle: Triangle, ban: Ban, circle: Circle, question: Question };

export function StatusBadge({ status }) {
  const s = STATUS[status];
  const t = TONE[s.tone];
  const Icon = ICONS[s.icon];
  return (
    <span className={`t-label inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border px-2.5 ${t.text} ${t.bg} ${t.border}`}>
      <Icon />
      {s.label}
    </span>
  );
}

export function Label({ children, className = "" }) {
  const color = /(^|\s)text-/.test(className) ? "" : "text-ink-2"; // a passed colour wins
  return <div className={`t-label ${color} ${className}`}>{children}</div>;
}

export function Hash({ value, short = false, className = "" }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="font-mono text-ink-3">—</span>;
  const shown = short ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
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
      className={`cursor-copy break-all text-left font-mono hover:underline ${className}`}
    >
      {copied ? "copied" : shown}
    </button>
  );
}

const BUTTON = {
  primary: "bg-accent text-surface hover:bg-accent-hover border-accent",
  secondary: "bg-surface text-ink border-line hover:bg-sunk",
  danger: "bg-danger text-surface border-danger",
};

export function Button({ kind = "secondary", busy = false, children, className = "", ...props }) {
  return (
    <button
      type="button"
      disabled={busy || props.disabled}
      {...props}
      className={`t-label inline-flex h-9 items-center justify-center gap-2 rounded-[6px] border px-4 transition-colors duration-100 disabled:cursor-wait disabled:opacity-60 ${BUTTON[kind]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Panel({ children, className = "" }) {
  return <section className={`rounded-[6px] border border-line bg-surface ${className}`}>{children}</section>;
}

const NOTICE = {
  ok: "border-verified bg-verified-bg text-verified",
  bad: "border-danger bg-danger-bg text-danger",
  info: "border-line bg-sunk text-ink-2",
};

export function Notice({ notice }) {
  return (
    <div className={`rounded-[6px] border border-l-[3px] px-4 py-3 ${NOTICE[notice.kind]}`}>
      <div className="text-[14px] font-semibold">{notice.title}</div>
      {notice.text && <div className="t-micro mt-1 text-ink-2">{notice.text}</div>}
      {notice.reasons?.length > 0 && (
        <ol className="t-micro mt-2 max-w-[62ch] list-decimal space-y-1 pl-5 text-ink">
          {notice.reasons.map((r) => <li key={r}>{r}</li>)}
        </ol>
      )}
      {notice.tx && (
        <div className="t-data mt-1.5 text-ink-2">
          <span className="t-label mr-2 text-ink-2">tx</span>
          <Hash value={notice.tx} className="text-ink" />
        </div>
      )}
    </div>
  );
}

export function Metric({ label, value, tone = "text-ink" }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className={`t-metric mt-2 ${tone}`}>{value}</div>
    </div>
  );
}
