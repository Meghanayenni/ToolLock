import { statusOf, TONE, VERDICT_TONE } from "../status.js";
import { FindingsTable, Highlighted, Reasons, suspiciousQuotes } from "./Findings.jsx";
import { ArrowLeft, ArrowRight } from "./icons.jsx";
import { explorerUrl, networkName } from "../chain.js";
import { Button, Hash, Label, Notice, Panel, PendingTx, StatusBadge } from "./ui.jsx";

export default function ToolDetail({ tool, chain, notice, busy, onApprove, onRescan, onRevoke, onOpenAlert, onBack }) {
  const status = statusOf(tool);
  const scan = tool.scan;
  const quotes = suspiciousQuotes(scan);
  const schemaText = JSON.stringify(tool.inputSchema, null, 2);
  const malicious = scan?.verdict === "MALICIOUS";

  return (
    <div className="space-y-14">
      <div>
        <button type="button" onClick={onBack} className="t-label inline-flex items-center gap-2 text-ink-2 hover:text-ink">
          <ArrowLeft /> Back to inventory
        </button>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <div>
            <Label>{tool.server_id} server · tool detail</Label>
            <h1 className="t-display mt-3 font-mono font-medium">{tool.name}</h1>
            <div className="t-data mt-3 text-ink-2">
              <span className="t-label mr-3">Tool key</span>
              <Hash value={tool.tool_key} className="text-ink" />
            </div>
          </div>
          <StatusBadge status={status} />
        </div>
        {status === "CHANGED" && (
          <button type="button" onClick={onOpenAlert}
            className="t-label mt-6 inline-flex h-9 items-center gap-2 rounded-[6px] border border-danger bg-danger px-4 text-surface">
            Changed after approval — open the change alert <ArrowRight />
          </button>
        )}
      </div>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-14">
          {/* Why: plain English first */}
          <section className="space-y-6">
            <h2 className="t-h2">Why this verdict</h2>
            {scan?.reasons?.length ? <Reasons reasons={scan.reasons} /> : <p className="t-body text-ink-2">No concerns found.</p>}
            <FindingsTable findings={scan?.findings} onDanger={malicious} />
          </section>

          {/* Definition */}
          <section className="space-y-6">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="t-h2">Definition · exactly what the AI reads</h2>
              {quotes.length > 0 && (
                <span className="t-data text-danger">
                  {quotes.length} suspicious passage{quotes.length === 1 ? "" : "s"} marked
                </span>
              )}
            </div>
            <Panel className="space-y-6 p-6">
              <CodeField label="Description">
                <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.6] text-ink">
                  <Highlighted text={tool.description} quotes={quotes} />
                </pre>
              </CodeField>
              <CodeField label="Input schema">
                <pre className="overflow-x-auto font-mono text-[13px] leading-[1.6] text-ink-2">
                  <Highlighted text={schemaText} quotes={quotes} />
                </pre>
              </CodeField>
              <div className="t-data text-ink-2">
                <span className="t-label mr-3">Live hash</span>
                <Hash value={tool.def_hash} className="text-ink" />
              </div>
            </Panel>
          </section>
        </div>

        <div className="space-y-6">
          <Panel className="p-6">
            <Label>Risk</Label>
            <Gauge score={scan?.risk_score ?? 0} verdict={scan?.verdict} />
            <div className="mt-4 grid grid-cols-2 border-t border-line pt-4">
              <ScoreCell label="Rules" value={scan?.rules_score} />
              <ScoreCell
                label="AI judge"
                value={scan?.ai_score}
                sub={scan?.ai_score == null ? shortStatus(scan?.ai_status) : scan?.ai_verdict}
              />
            </div>
            <p className="t-micro mt-4 text-ink-2">The final score is the higher of the two: the AI can raise the risk, never lower it.</p>
          </Panel>

          <OnChain tool={tool} chain={chain} />

          <Panel className="space-y-4 p-6">
            <Label>Actions</Label>
            <PendingTx active={busy === "approve"} action="Writing the approval on-chain" />
            <PendingTx active={busy === "revoke"} action="Revoking on-chain" />
            {notice && <Notice notice={notice} />}
            <div className="flex flex-wrap gap-3">
              {["PENDING", "SUSPICIOUS", "MALICIOUS", "REVOKED"].includes(status) && (
                <Button kind={status === "PENDING" || status === "REVOKED" ? "primary" : "secondary"} busy={busy === "approve"} onClick={onApprove}>
                  {busy === "approve" ? "Writing to chain…" : "Approve on-chain"}
                </Button>
              )}
              <Button busy={busy === "scan"} onClick={onRescan}>
                {busy === "scan" ? "Asking the AI judge…" : "Re-scan"}
              </Button>
              {status === "VERIFIED" && (
                <Button kind="danger" busy={busy === "revoke"} onClick={onRevoke}>
                  {busy === "revoke" ? "Revoking…" : "Revoke"}
                </Button>
              )}
            </div>
            <p className="t-micro text-ink-3">Re-scan asks the AI judge for a fresh opinion; it can take a few seconds.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function CodeField({ label, children }) {
  return (
    <div>
      <Label className="mb-2 text-ink-2">{label}</Label>
      <div className="rounded-[6px] border border-line bg-sunk p-4">{children}</div>
    </div>
  );
}

function ScoreCell({ label, value, sub }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="t-metric mt-2">{value ?? "—"}</div>
      {sub && <div className="t-micro mt-1 truncate font-mono text-ink-3">{sub}</div>}
    </div>
  );
}

function shortStatus(s) {
  return s ? s.split(":")[0] : "";
}

// Semicircle gauge 0-100. Bands: verified teal (SAFE), warn amber (SUSPICIOUS), danger red (MALICIOUS).
function Gauge({ score, verdict }) {
  const r = 80;
  const arc = (from, to) => {
    const a0 = Math.PI * (1 - from / 100);
    const a1 = Math.PI * (1 - to / 100);
    const p = (a) => `${100 + r * Math.cos(a)} ${100 - r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
  };
  const clamped = Math.min(100, Math.max(0, score));
  const needle = Math.PI * (1 - clamped / 100);
  const tone = VERDICT_TONE[verdict];
  const color = tone ? `var(--color-${tone === "verified" ? "verified" : tone === "warn" ? "warn" : "danger"})` : "var(--color-ink-3)";
  return (
    <div className="mt-4">
      <svg viewBox="0 0 200 112" className="mx-auto w-full max-w-[260px]" role="img" aria-label={`Risk ${score} of 100, ${verdict}`}>
        <path d={arc(0, 29.4)} stroke="var(--color-verified-bg)" strokeWidth="12" fill="none" />
        <path d={arc(30.6, 69.4)} stroke="var(--color-warn-bg)" strokeWidth="12" fill="none" />
        <path d={arc(70.6, 100)} stroke="var(--color-danger-bg)" strokeWidth="12" fill="none" />
        {clamped > 0 && <path d={arc(0, clamped)} stroke={color} strokeWidth="12" fill="none" />}
        <line x1="100" y1="100" x2={100 + 58 * Math.cos(needle)} y2={100 - 58 * Math.sin(needle)}
          stroke="var(--color-ink)" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="100" cy="100" r="3.5" fill="var(--color-ink)" />
      </svg>
      <div className="-mt-1 text-center">
        <div className="t-metric" style={{ color }}>{score}</div>
        <div className={`t-label mt-2 ${tone ? TONE[tone].text : "text-ink-2"}`}>{verdict || "—"}</div>
      </div>
    </div>
  );
}

function OnChain({ tool, chain }) {
  const integrity = tool.integrity;
  const onchain = integrity?.onchain;
  const approval = integrity?.approval;
  const matches = onchain && onchain.def_hash === tool.def_hash;
  return (
    <Panel className="p-6">
      <Label>On-chain record</Label>
      {!integrity ? (
        <p className="t-body mt-3 text-warn">Blockchain unavailable.</p>
      ) : !onchain ? (
        <p className="t-body mt-3 text-ink-2">Never approved. No fingerprint is locked on-chain for this tool yet.</p>
      ) : (
        <dl className="mt-4 grid grid-cols-[108px_1fr] items-start gap-x-4 gap-y-3">
          <Row label="Status">
            <span className={onchain.active ? "text-verified" : "text-danger"}>{onchain.active ? "active approval" : "revoked"}</span>
          </Row>
          <Row label="Def hash"><Hash value={onchain.def_hash} className="text-ink" /></Row>
          <Row label="Matches live">
            <span className={matches ? "text-verified" : "text-danger"}>{matches ? "yes" : "no — changed"}</span>
          </Row>
          <Row label="Approved">{new Date(onchain.timestamp * 1000).toLocaleString()}</Row>
          <Row label="Approver"><Hash value={onchain.approver} short className="text-ink" /></Row>
          <Row label="Risk">{onchain.risk_score}</Row>
          {approval?.tx_hash && <Row label="Approve tx"><Hash value={approval.tx_hash} explorer="tx" className="text-ink" /></Row>}
          {approval?.revoke_tx_hash && <Row label="Revoke tx"><Hash value={approval.revoke_tx_hash} explorer="tx" className="text-ink" /></Row>}
        </dl>
      )}
      {chain && (
        <p className="t-micro mt-5 border-t border-line pt-4 font-mono text-ink-3">
          {networkName(chain)} · registry <Hash value={chain.registry_address} short explorer="address" />
          {!explorerUrl(chain, "address", chain.registry_address) && " · no public explorer"}
        </p>
      )}
    </Panel>
  );
}

function Row({ label, children }) {
  return (
    <>
      <dt className="t-label pt-[3px] text-ink-2">{label}</dt>
      <dd className="t-data min-w-0 break-all text-ink">{children}</dd>
    </>
  );
}
