import { useEffect, useRef, useState } from "react";
import { clock, shortHash, timeAgo } from "../status.js";

const TYPES = {
  RUGPULL_DETECTED: { icon: "🚨", label: "Rug pull", style: "text-bad font-bold", group: "security" },
  BLOCKED: { icon: "⛔", label: "Blocked", style: "text-bad", group: "security" },
  REVOKE: { icon: "⛓", label: "Revoked", style: "text-bad", group: "security" },
  APPROVE: { icon: "✓", label: "Approved", style: "text-ok", group: "approvals" },
  SCAN: { icon: "◎", label: "Scan", style: "text-accent", group: "scans" },
  CHECK: { icon: "↻", label: "Check", style: "text-ink-300", group: "checks" },
  DEMO_RUGPULL: { icon: "⚑", label: "Demo", style: "text-warn", group: "checks" },
};
const FALLBACK = { icon: "•", label: "Event", style: "text-ink-300", group: "checks" };

const FILTERS = [
  ["all", "All"],
  ["security", "Security"],
  ["approvals", "Approvals"],
  ["scans", "Scans"],
  ["checks", "Checks"],
];

export default function EventFeed({ events, error, onOpenTool }) {
  const [filter, setFilter] = useState("all");
  const fresh = useFreshIds(events);
  const typeOf = (e) => TYPES[e.type] || FALLBACK;
  const count = (group) => (group === "all" ? events.length : events.filter((e) => typeOf(e).group === group).length);
  const shown = filter === "all" ? events : events.filter((e) => typeOf(e).group === filter);
  const securityCount = count("security");

  return (
    <aside className="flex h-full flex-col border-l border-ink-700 bg-ink-950/70">
      <div className="border-b border-ink-700 px-4 pt-3">
        <div className="flex items-center justify-between">
          <span className="label">Event feed</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-400">
            <span className={`size-1.5 rounded-full ${error ? "bg-bad" : "animate-pulse bg-ok"}`} />
            {error ? "offline" : "live"}
          </span>
        </div>
        <div className="-mb-px mt-3 flex gap-1 overflow-x-auto">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`whitespace-nowrap border-b-2 px-2 pb-2 text-[11px] font-semibold transition ${
                filter === key ? "border-accent text-ink-100" : "border-transparent text-ink-400 hover:text-ink-300"
              }`}
            >
              {label}
              <span className={`ml-1 font-mono ${key === "security" && securityCount ? "text-bad" : "text-ink-600"}`}>
                {count(key)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <ol className="flex-1 space-y-1 overflow-y-auto p-2">
        {shown.map((e) => {
          const t = typeOf(e);
          const clickable = Boolean(e.tool_key && onOpenTool);
          return (
            <li key={e.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onOpenTool(e.tool_key)}
                className={`block w-full rounded-md border px-2.5 py-2 text-left transition ${
                  e.type === "RUGPULL_DETECTED" ? "border-bad/60 bg-bad/15" : "border-transparent"
                } ${clickable ? "hover:border-ink-600 hover:bg-ink-850" : "cursor-default"} ${
                  fresh.has(e.id) ? "animate-fade-in ring-1 ring-accent/60" : ""
                }`}
              >
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className={`w-4 text-center ${t.style}`} aria-hidden>{t.icon}</span>
                  <span className={`uppercase tracking-wide ${t.style}`}>{t.label}</span>
                  <span className="ml-auto text-ink-400" title={clock(e.ts)}>{timeAgo(e.ts)}</span>
                </div>
                <div className="mt-1 pl-6 text-[12px] leading-snug text-ink-300">{e.message}</div>
                <Details event={e} />
              </button>
            </li>
          );
        })}
        {!shown.length && <li className="px-2 py-6 text-center text-xs text-ink-400">No events here yet.</li>}
      </ol>
    </aside>
  );
}

// The most useful field of each event's data, in one short mono line.
function Details({ event }) {
  const d = event.data || {};
  let content = null;
  if ((event.type === "APPROVE" || event.type === "REVOKE") && d.tx_hash) {
    content = <>tx {shortHash(d.tx_hash, 8)}</>;
  } else if (event.type === "RUGPULL_DETECTED" && d.approved_hash) {
    content = (
      <>
        <span className="text-ok">{shortHash(d.approved_hash, 4)}</span>
        <span className="text-ink-400"> on-chain ≠ live </span>
        <span className="text-bad">{shortHash(d.live_hash, 4)}</span>
      </>
    );
  } else if (event.type === "SCAN" && d.def_hash) {
    content = <>def {shortHash(d.def_hash, 6)}</>;
  }
  if (!content) return null;
  return <div className="mt-1 pl-6 font-mono text-[10.5px] text-ink-400">{content}</div>;
}

// Ids of events that arrived after the feed first loaded, kept for a few seconds.
function useFreshIds(events) {
  const seen = useRef(null);
  const [fresh, setFresh] = useState(new Set());
  useEffect(() => {
    if (!events.length) return;
    if (seen.current === null) {
      seen.current = new Set(events.map((e) => e.id));
      return;
    }
    const arrived = events.filter((e) => !seen.current.has(e.id)).map((e) => e.id);
    if (!arrived.length) return;
    arrived.forEach((id) => seen.current.add(id));
    setFresh((f) => new Set([...f, ...arrived]));
    // No cleanup: the feed re-polls every 2s, which must not cancel this timer.
    setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !arrived.includes(id)))), 4000);
  }, [events]);
  return fresh;
}
