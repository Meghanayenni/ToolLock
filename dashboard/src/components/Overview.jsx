import { STATUS, TONE, VERDICT_TONE, statusOf } from "../status.js";
import { Button, Hash, Label, Notice, PendingTx, StatusBadge } from "./ui.jsx";

export default function Overview({ tools, loading, notices, busy, onApprove, onOpen }) {
  if (loading && !tools.length) {
    return <div className="t-data py-10 text-ink-2">Connecting to MCP servers and scanning tools…</div>;
  }
  return (
    <div className="space-y-14">
      <div>
        <Label>Tool inventory</Label>
        <h1 className="t-display mt-3">MCP tools your agents can load</h1>
        <p className="t-body mt-3 max-w-[62ch] text-ink-2">
          Every tool is scanned before it is trusted. Approved tools are fingerprinted on-chain, and any later change
          is blocked.
        </p>
      </div>
      <div className="@container">
        <div className="grid grid-cols-1 items-stretch gap-4 @min-[40rem]:grid-cols-2 @min-[66rem]:grid-cols-3">
          {tools.map((tool) => (
            <ToolRecord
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
    </div>
  );
}

function ToolRecord({ tool, notice, busy, onApprove, onOpen }) {
  const status = statusOf(tool);
  const tone = TONE[STATUS[status].tone];
  const scan = tool.scan;
  const changed = status === "CHANGED";
  const canApprove = ["PENDING", "SUSPICIOUS", "MALICIOUS"].includes(status);
  const onchainHash = tool.integrity?.onchain?.def_hash;
  const approveTx = status === "VERIFIED" ? tool.integrity?.approval?.tx_hash : null;
  const verdictText = TONE[VERDICT_TONE[scan?.verdict] || "neutral"].text;

  const buttons = changed
    ? [<Button key="change" kind="danger" onClick={onOpen} className={`${CARD_BUTTON} col-span-2`}>View the change</Button>]
    : [
        canApprove && (
          <Button key="approve" kind={status === "PENDING" ? "primary" : "secondary"} busy={busy === "approve"} onClick={onApprove} className={CARD_BUTTON}>
            {busy === "approve" ? "Writing to chain…" : "Approve on-chain"}
          </Button>
        ),
        <Button key="details" onClick={onOpen} className={`${CARD_BUTTON} ${canApprove ? "" : "col-span-2"}`}>Details</Button>,
      ].filter(Boolean);

  return (
    <article className={`relative flex h-full flex-col overflow-hidden rounded-[6px] border ${changed ? "border-danger bg-danger-bg" : "border-line bg-surface"}`}>
      <div className={`absolute inset-x-0 top-0 h-[3px] ${tone.bar}`} aria-hidden />
      <div className="flex flex-1 flex-col gap-[14px] px-[18px] pb-[18px] pt-[21px]">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <Label>{tool.server_id} server</Label>
            <StatusBadge status={status} />
          </div>
          <div className="t-tool mt-1.5 truncate text-[20px]!" title={tool.name}>{tool.name}</div>
        </div>

        <p className="t-body line-clamp-2 min-h-[2lh] text-[14px]! text-ink-2" title={changed ? undefined : tool.description}>
          {changed
            ? "Changed after approval. Its live fingerprint no longer matches the chain, so it is blocked."
            : firstLine(tool.description)}
        </p>

        <div className="grid grid-cols-3 gap-3 rounded-[6px] border border-line bg-sunk px-[14px] py-3">
          <SmallMetric label="Risk" value={scan?.risk_score ?? "—"} tone={verdictText} />
          <SmallMetric label="Rules" value={scan?.rules_score ?? "—"} />
          <SmallMetric label="AI" value={scan?.ai_score ?? "n/a"} />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-[14px]">
          <HashField label="Live hash" className={changed ? "text-danger" : "text-ink"}>
            <Hash value={tool.def_hash} short />
          </HashField>
          <HashField label="On-chain">
            {onchainHash ? <Hash value={onchainHash} short /> : <span className="text-ink-3">not approved</span>}
          </HashField>
          {approveTx && (
            <HashField label="Tx" wide>
              <Hash value={approveTx} short explorer="tx" />
            </HashField>
          )}
        </dl>

        <PendingTx active={busy === "approve"} action="Scanning and writing the fingerprint on-chain" />
        {notice && <Notice notice={notice} />}

        <div className="mt-auto grid grid-cols-2 gap-2.5">{buttons}</div>
      </div>
    </article>
  );
}

const CARD_BUTTON = "w-full h-8! px-2! text-[10px]! whitespace-nowrap";

function SmallMetric({ label, value, tone = "text-ink" }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className={`mt-1.5 font-mono text-[22px] font-medium leading-none ${tone}`}>{value}</div>
    </div>
  );
}

function HashField({ label, wide = false, className = "text-ink", children }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="t-label text-ink-2">{label}</dt>
      <dd className={`t-data mt-1 truncate ${className}`}>{children}</dd>
    </div>
  );
}

function firstLine(text) {
  return (text || "").split("\n")[0];
}
