import { clock } from "../status.js";

const TYPE_STYLE = {
  RUGPULL_DETECTED: "text-bad font-bold",
  BLOCKED: "text-bad",
  REVOKE: "text-bad",
  APPROVE: "text-ok",
  SCAN: "text-accent",
  CHECK: "text-ink-300",
  DEMO_RUGPULL: "text-warn",
};

export default function EventFeed({ events, error }) {
  return (
    <aside className="flex h-full flex-col border-l border-ink-700 bg-ink-950/70">
      <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
        <span className="label">Event feed</span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-400">
          <span className={`size-1.5 rounded-full ${error ? "bg-bad" : "animate-pulse bg-ok"}`} />
          {error ? "offline" : "live"}
        </span>
      </div>
      <ol className="flex-1 space-y-px overflow-y-auto p-2 font-mono text-[11px]">
        {events.map((e) => (
          <li
            key={e.id}
            className={`animate-fade-in rounded px-2 py-1.5 ${e.type === "RUGPULL_DETECTED" ? "bg-bad/15" : "hover:bg-ink-850"}`}
          >
            <div className="flex items-center gap-2">
              <span className="text-ink-400">{clock(e.ts)}</span>
              <span className={TYPE_STYLE[e.type] || "text-ink-300"}>{e.type}</span>
            </div>
            <div className="mt-0.5 leading-snug text-ink-300">{e.message}</div>
          </li>
        ))}
        {!events.length && <li className="px-2 py-4 text-ink-400">No events yet.</li>}
      </ol>
    </aside>
  );
}
