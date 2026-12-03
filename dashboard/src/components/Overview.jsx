import { STATUS, TONE, statusOf, shortHash } from "../status.js";
import { Button, Hash, Panel, StatusBadge } from "./ui.jsx";

export default function Overview({ tools, loading, notices, busy, onApprove, onOpen }) {
  if (loading && !tools.length) {
    return <div className="p-10 font-mono text-sm text-ink-400">Connecting to MCP servers and scanning tools…</div>;
  }
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <div className="label">Tool inventory</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">MCP tools your agents can load</h1>
        </div>
        <p className="max-w-md text-right text-xs text-ink-400">
          Every tool is scanned before trust. Approved tools are fingerprinted on-chain; any later change is blocked.
        </p>
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(330px,1fr))]">
        {tools.map((tool) => (
          <ToolCard
            key={tool.tool_key}
            tool={tool}
            notice={notices[tool.tool_key]}
            busy={busy[tool.tool_key]}
            onApprove={() => onApprove(tool)}
            onOpen={() => onOpen(tool.tool_key)}
          />
        ))}
      </div>
    </div>
  );
}

function ToolCard({ tool, notice, busy, onApprove, onOpen }) {
  const status = statusOf(tool);
  const tone = TONE[STATUS[status].tone];
  const scan = tool.scan;
  const changed = status === "CHANGED";
  const canApprove = ["PENDING", "SUSPICIOUS", "MALICIOUS"].includes(status);

  return (
    <Panel
      className={`flex flex-col overflow-hidden transition ${changed ? "animate-alarm border-bad bg-bad/10" : `hover:border-ink-600`}`}
    >
      <div className={`h-1 ${tone.dot}`} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-ink-400">{tool.server_id} server</div>
            <div className="truncate font-mono text-lg font-semibold">{tool.name}</div>
          </div>
          <StatusBadge status={status} />
        </div>

        {changed ? (
          <div className="rounded-lg border border-bad/60 bg-bad/15 p-3 text-sm text-rose-100">
            <div className="font-bold text-white">BLOCKED: definition changed after approval</div>
            <div className="mt-2 grid grid-cols-[70px_1fr] gap-y-1 font-mono text-[11px]">
              <span className="text-ink-300">on-chain</span>
              <span className="text-ok">{shortHash(tool.integrity.onchain?.def_hash, 10)}</span>
              <span className="text-ink-300">live</span>
              <span className="text-bad">{shortHash(tool.integrity.live_hash, 10)}</span>
            </div>
          </div>
        ) : (
          <p className="line-clamp-2 text-sm text-ink-300">{firstLine(tool.description)}</p>
        )}

        <div className="grid grid-cols-3 gap-2 rounded-lg border border-ink-700 bg-ink-950/60 p-3">
          <Metric label="Risk" value={scan?.risk_score ?? "—"} tone={verdictTone(scan?.verdict)} big />
          <Metric label="Rules" value={scan?.rules_score ?? "—"} />
          <Metric label="AI" value={scan?.ai_score ?? "n/a"} />
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink-400">
          <span>
            live hash <Hash value={tool.def_hash} short className="text-ink-300" />
          </span>
          {tool.integrity?.approval?.tx_hash && status === "VERIFIED" && (
            <span>
              tx <Hash value={tool.integrity.approval.tx_hash} short className="text-ok" />
            </span>
          )}
        </div>

        {notice && <Notice notice={notice} />}

        <div className="mt-auto flex gap-2 pt-1">
          {changed ? (
            <Button kind="danger" onClick={onOpen} className="flex-1">
              View the change →
            </Button>
          ) : (
            <>
              {canApprove && (
                <Button kind={status === "PENDING" ? "ok" : "ghost"} busy={busy} onClick={onApprove} className="flex-1">
                  {busy ? "Writing to chain…" : "Approve on-chain"}
                </Button>
              )}
              <Button onClick={onOpen} className={canApprove ? "" : "flex-1"}>
                Details
              </Button>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}

export function Notice({ notice }) {
  const styles = {
    ok: "border-ok/40 bg-ok/10 text-ok",
    bad: "border-bad/50 bg-bad/10 text-rose-200",
    info: "border-ink-600 bg-ink-800 text-ink-300",
  };
  return (
    <div className={`animate-fade-in rounded-md border px-3 py-2 text-xs ${styles[notice.kind]}`}>
      <div className="font-semibold">{notice.title}</div>
      {notice.text && <div className="mt-0.5 text-ink-300">{notice.text}</div>}
      {notice.reasons?.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-300">
          {notice.reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      )}
      {notice.tx && (
        <div className="mt-1 font-mono text-[11px]">
          tx <Hash value={notice.tx} />
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, tone = "text-ink-100", big = false }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className={`font-mono font-bold ${big ? "text-2xl" : "text-lg"} ${tone}`}>{value}</div>
    </div>
  );
}

export function verdictTone(verdict) {
  return { SAFE: "text-ok", SUSPICIOUS: "text-warn", MALICIOUS: "text-bad" }[verdict] || "text-ink-100";
}

function firstLine(text) {
  return (text || "").split("\n")[0];
}
