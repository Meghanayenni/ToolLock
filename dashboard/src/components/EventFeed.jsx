import { useState } from "react";
import { explorerUrl, useChain } from "../chain.js";
import { clock, shortHash, timeAgo } from "../status.js";
import { ExternalArrow } from "./icons.jsx";

// Dense mono log (DESIGN.md section 8).
const TYPES = {
  RUGPULL_DETECTED: { label: "Rug pull detected", group: "security", row: "bg-danger-bg border-l-danger" },
  BLOCKED: { label: "Blocked", group: "security", row: "bg-danger-bg border-l-danger" },
  REVOKE: { label: "Revoked", group: "security", row: "border-l-transparent" },
  APPROVE: { label: "Approved", group: "approvals", row: "border-l-verified" },
  SCAN: { label: "Scan", group: "scans", row: "border-l-transparent" },
  CHECK: { label: "Integrity check", group: "checks", row: "border-l-transparent" },
  DEMO_RUGPULL: { label: "Demo", group: "checks", row: "border-l-transparent" },
};
const FALLBACK = { label: "Event", group: "checks", row: "border-l-transparent" };

const FILTERS = [
  ["all", "All"],
  ["security", "Security"],
  ["approvals", "Approvals"],
  ["scans", "Scans"],
  ["checks", "Checks"],
];

export default function EventFeed({ events, error, onOpenTool }) {
  const [filter, setFilter] = useState("all");
  const chain = useChain();
  const typeOf = (e) => TYPES[e.type] || FALLBACK;
  const count = (group) => (group === "all" ? events.length : events.filter((e) => typeOf(e).group === group).length);
  const shown = filter === "all" ? events : events.filter((e) => typeOf(e).group === filter);

  return (
    <aside className="flex h-full flex-col border-l border-line bg-surface">
      <div className="border-b border-line px-5 pt-4">
        <div className="flex items-center justify-between">
          <span className="t-label text-ink">Event feed</span>
          <span className="t-label flex items-center gap-2 text-ink-2">
            <span className={`size-1.5 rounded-full ${error ? "bg-danger" : "animate-live bg-verified"}`} aria-hidden />
            {error ? "Offline" : "Live"}
          </span>
        </div>
        <div className="-mb-px mt-4 flex justify-between">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`t-label whitespace-nowrap border-b-2 pb-3 transition-colors duration-100 ${
                filter === key ? "border-accent text-ink" : "border-transparent text-ink-3 hover:text-ink-2"
              }`}
            >
              {label}
              {key === "security" && count(key) > 0 && <span className="ml-1 font-mono font-normal">{count(key)}</span>}
            </button>
          ))}
        </div>
      </div>

      <ol className="flex-1 overflow-y-auto">
        {shown.map((e) => {
          const t = typeOf(e);
          const clickable = Boolean(e.tool_key && onOpenTool);
          const txUrl = explorerUrl(chain, "tx", e.data?.tx_hash);
          return (
            <li key={e.id} className={`border-b border-l-[3px] border-b-line ${t.row}`}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onOpenTool(e.tool_key)}
                className={`block w-full px-5 py-3 text-left transition-colors duration-100 ${
                  clickable ? "hover:bg-sunk" : "cursor-default"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[12px] text-ink-3" title={timeAgo(e.ts)}>{clock(e.ts)}</span>
                  <span className="t-label text-ink">{t.label}</span>
                  <span className="ml-auto font-mono text-[12px] text-ink-3">{timeAgo(e.ts)}</span>
                </div>
                <div className="mt-1.5 font-mono text-[12px] leading-[1.45] text-ink-2">
                  {e.message}
                  <Details event={e} linked={Boolean(txUrl)} />
                </div>
              </button>
              {txUrl && (
                <a href={txUrl} target="_blank" rel="noopener noreferrer"
                  className="-mt-2 block px-5 pb-3 font-mono text-[12px] text-ink-2 underline decoration-1 underline-offset-[3px] hover:text-ink">
                  tx {shortHash(e.data.tx_hash, 6)} on Etherscan<ExternalArrow className="ml-1 inline align-baseline" />
                </a>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="t-micro px-5 py-8 text-center text-ink-3">No events here yet.</li>}
      </ol>
    </aside>
  );
}

// The most useful field of each event's data, appended to the message line.
function Details({ event, linked }) {
  const d = event.data || {};
  if ((event.type === "APPROVE" || event.type === "REVOKE") && d.tx_hash && !linked) {
    return <span className="text-ink-3"> · tx {shortHash(d.tx_hash, 6)}</span>;
  }
  if (event.type === "RUGPULL_DETECTED" && d.approved_hash) {
    return (
      <span className="text-ink"> · {shortHash(d.approved_hash, 4)} ≠ <span className="text-danger">{shortHash(d.live_hash, 4)}</span></span>
    );
  }
  return null;
}
