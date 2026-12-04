import { useState } from "react";
import { clock, shortHash } from "../status.js";
import { Reasons } from "./Findings.jsx";
import { ArrowLeft, Check } from "./icons.jsx";
import { Button, Hash, Label, Panel, PendingTx } from "./ui.jsx";

// Shown when a tool's live definition no longer matches its on-chain approval.
// Story on screen: detected -> re-approval refused -> revoked for every agent.
export default function ChangeAlert({ tool, onRescanApprove, onRevoke, onBack }) {
  // Keep the evidence from the moment the change was detected, even after a revoke.
  const [snapshot] = useState(tool.integrity);
  const [phase, setPhase] = useState("detected"); // detected | refused | approved | revoked
  const [busy, setBusy] = useState(null);
  const [result, setResult] = useState(null);
  const [refusal, setRefusal] = useState(null); // kept on screen after the revoke
  const [error, setError] = useState(null);

  const label = `${tool.server_id}:${tool.name}`;
  const approval = snapshot.approval;
  const onchain = snapshot.onchain;

  const rescanApprove = async () => {
    setBusy("approve");
    setError(null);
    try {
      const res = await onRescanApprove(tool.tool_key);
      setResult(res);
      setRefusal(res.refused || null);
      setPhase(res.refused ? "refused" : "approved");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    setBusy("revoke");
    setError(null);
    try {
      setResult(await onRevoke(tool.tool_key));
      setPhase("revoked");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-14">
      <div>
        <button type="button" onClick={onBack} className="t-label inline-flex items-center gap-2 text-ink-2 hover:text-ink">
          <ArrowLeft /> Back to inventory
        </button>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <div>
            <Label className="text-danger">Blocked · integrity violation</Label>
            <h1 className="t-display mt-3">
              <span className="font-mono font-medium">{label}</span> changed after approval
            </h1>
            <p className="t-body mt-3 max-w-[62ch] text-ink-2">
              Its live definition no longer matches the fingerprint locked on the blockchain, so no agent should load it.
            </p>
          </div>
          <Steps phase={phase} />
        </div>
      </div>

      {/* Fingerprints: the proof */}
      <section className="space-y-6">
        <h2 className="t-h2">Fingerprint check</h2>
        <Panel className="space-y-5 p-6">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-3">
            <span className="t-label text-ink-2">On-chain</span>
            <span className="t-data text-ink-2">{onchain?.def_hash}</span>
            <span className="t-label text-danger">≠</span>
            <span className="t-label text-ink-2">Live</span>
            <span className="t-data text-ink"><MarkedHash hash={snapshot.live_hash} other={onchain?.def_hash} /></span>
          </div>
          <div className="t-micro flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-4 text-ink-2">
            <span>approved <span className="font-mono">{onchain ? clock(onchain.timestamp) : "—"}</span></span>
            <span>risk at approval <span className="font-mono">{onchain?.risk_score ?? "—"}</span></span>
            <span>approver <Hash value={onchain?.approver} short className="text-ink" /></span>
            {approval?.tx_hash && <span>approve tx <Hash value={approval.tx_hash} short explorer="tx" className="text-ink" /></span>}
          </div>
        </Panel>
      </section>

      {/* Diff */}
      <section className="space-y-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="t-h2">What changed</h2>
          {snapshot.diff && (
            <span className="t-data text-ink-2">
              +{snapshot.diff.added} added · −{snapshot.diff.removed} removed
            </span>
          )}
        </div>
        {snapshot.diff ? (
          <SideBySide lines={snapshot.diff.lines} approvedHash={onchain?.def_hash} liveHash={snapshot.live_hash} />
        ) : (
          <Panel className="t-body p-6 text-warn">{snapshot.diff_error || "No diff available."}</Panel>
        )}
      </section>

      {/* Actions and outcome */}
      <section className="space-y-6">
        <h2 className="t-h2">Response</h2>
        {phase === "detected" && (
          <div className="flex flex-wrap items-center gap-6">
            <Button kind="primary" busy={busy === "approve"} onClick={rescanApprove}>
              {busy === "approve" ? "Checking the new version…" : "Re-scan & re-approve"}
            </Button>
            <p className="t-micro max-w-[62ch] text-ink-2">
              Uses the scan of the exact live definition (rules + AI). Its fingerprint is written on-chain only if it is
              not malicious.
            </p>
          </div>
        )}

        <PendingTx active={busy === "approve"} action="Scanning the new version; it is written on-chain only if it passes" />
        {refusal && <Refusal detail={refusal} />}

        {phase === "refused" && (
          <div className="flex flex-wrap items-center gap-6">
            <Button kind="danger" busy={busy === "revoke"} onClick={revoke}>
              {busy === "revoke" ? "Revoking on-chain…" : "Revoke approval on-chain"}
            </Button>
            <p className="t-micro max-w-[62ch] text-ink-2">
              Marks the approval inactive in the registry, so every agent checking this registry refuses the tool.
            </p>
          </div>
        )}

        <PendingTx active={busy === "revoke"} action="Revoking the approval on-chain" />
        {phase === "revoked" && <RevokedLine label={label} tx={result?.tx_hash} />}

        {phase === "approved" && (
          <div className="relative overflow-hidden rounded-[6px] border border-line bg-surface py-4 pl-7 pr-5">
            <div className="absolute inset-y-0 left-0 w-[3px] bg-verified" aria-hidden />
            <div className="t-body font-semibold text-verified">
              Re-approved: the new version scanned {result.verdict} (risk {result.risk_score}) and its fingerprint is now on-chain.
            </div>
            <div className="t-data mt-1 text-ink-2">tx <Hash value={result.tx_hash} explorer="tx" className="text-ink" /></div>
          </div>
        )}

        {error && <div className="t-data text-warn">{error}</div>}
      </section>
    </div>
  );
}

function Steps({ phase }) {
  const steps = [
    ["detected", "Change detected"],
    ["refused", "Re-approval refused"],
    ["revoked", "Revoked on-chain"],
  ];
  const reached = { detected: 1, refused: 2, revoked: 3, approved: 1 }[phase];
  return (
    <ol className="flex items-center gap-3">
      {steps.map(([key, text], i) => (
        <li key={key} className="flex items-center gap-3">
          <span className={`t-label inline-flex h-7 items-center gap-1.5 rounded-[4px] border px-2.5 ${
            i < reached ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink-3"}`}>
            {i < reached ? <Check /> : <span className="font-mono">{i + 1}</span>}
            {text}
          </span>
          {i < steps.length - 1 && <span className="h-px w-4 bg-line" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

// Mark the characters of `hash` that differ from `other` in danger.
function MarkedHash({ hash, other }) {
  return [...(hash || "")].map((ch, i) =>
    ch === other?.[i] ? (
      <span key={i}>{ch}</span>
    ) : (
      <span key={i} className="bg-danger-bg font-medium text-danger">{ch}</span>
    ),
  );
}

// Turn the API's [{op, text}] list into aligned left/right rows.
function toRows(lines) {
  const rows = [];
  let left = 0;
  let right = 0;
  let i = 0;
  while (i < lines.length) {
    if (lines[i].op === "equal") {
      rows.push({ kind: "equal", l: { n: ++left, text: lines[i].text }, r: { n: ++right, text: lines[i].text } });
      i++;
      continue;
    }
    const removed = [];
    const added = [];
    while (i < lines.length && lines[i].op !== "equal") {
      (lines[i].op === "remove" ? removed : added).push(lines[i].text);
      i++;
    }
    for (let k = 0; k < Math.max(removed.length, added.length); k++) {
      rows.push({
        kind: "change",
        l: k < removed.length ? { n: ++left, text: removed[k] } : null,
        r: k < added.length ? { n: ++right, text: added[k] } : null,
      });
    }
  }
  return rows;
}

function SideBySide({ lines, approvedHash, liveHash }) {
  const rows = toRows(lines);
  return (
    <div className="overflow-hidden rounded-[6px] border border-line bg-surface">
      <div className="grid grid-cols-2 border-b border-line bg-sunk font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-ink-2">
        <div className="border-r border-line px-4 py-2.5">Approved · on-chain {shortHash(approvedHash, 4)}</div>
        <div className="px-4 py-2.5">Live · {shortHash(liveHash, 4)}</div>
      </div>
      <div className="grid grid-cols-2 font-mono text-[13px] leading-[1.6]">
        {rows.map((row, idx) => (
          <Row key={idx} row={row} />
        ))}
      </div>
    </div>
  );
}

function Row({ row }) {
  const cell = (side, data) => {
    const changed = row.kind === "change";
    let tint = "bg-surface text-ink";
    let bar = "";
    if (changed && !data) tint = "bg-sunk";
    else if (changed && side === "l") tint = "bg-sunk text-ink-2";
    else if (changed && side === "r") {
      tint = "bg-danger-bg text-ink";
      bar = "border-l-[3px] border-l-danger";
    }
    const mark = changed && data ? (side === "l" ? "−" : "+") : "";
    return (
      <div className={`flex min-w-0 ${side === "l" ? "border-r border-line" : ""} ${tint}`}>
        <span className={`w-[44px] shrink-0 select-none pr-2 text-right text-ink-3 ${bar}`}>{data?.n ?? ""}</span>
        <span className={`w-5 shrink-0 select-none text-center ${side === "r" ? "text-danger" : "text-ink-2"}`}>{mark}</span>
        <span className="min-w-0 whitespace-pre-wrap break-words pr-4">{data?.text ?? ""}</span>
      </div>
    );
  };
  return (
    <>
      {cell("l", row.l)}
      {cell("r", row.r)}
    </>
  );
}

function Refusal({ detail }) {
  return (
    <div className="relative overflow-hidden rounded-[6px] border border-danger bg-danger-bg py-5 pl-8 pr-6">
      <div className="absolute inset-y-0 left-0 w-[3px] bg-danger" aria-hidden />
      <Label className="text-danger">Re-approval refused</Label>
      <div className="t-h2 mt-2">The changed version is {detail.verdict}</div>
      <div className="t-data mt-1 text-ink-2">
        rules {detail.rules_score} · AI {detail.ai_score ?? "n/a"} · risk {detail.risk_score}
      </div>
      <div className="mt-4">
        <Reasons reasons={detail.reasons} />
      </div>
    </div>
  );
}

function RevokedLine({ label, tx }) {
  return (
    <div className="relative overflow-hidden rounded-[6px] border border-line bg-surface py-5 pl-8 pr-6">
      <div className="absolute inset-y-0 left-0 w-[3px] bg-danger" aria-hidden />
      <Label className="text-danger">Revoked on-chain</Label>
      <div className="t-h2 mt-2">
        <span className="font-mono font-medium">{label}</span> is now blocked for every agent using this registry.
      </div>
      <div className="t-data mt-2 text-ink-2">
        revoke tx <Hash value={tx} explorer="tx" className="text-ink" />
      </div>
    </div>
  );
}
