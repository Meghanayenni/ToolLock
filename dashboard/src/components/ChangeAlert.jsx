import { useState } from "react";
import { clock } from "../status.js";
import { Button, Hash, Panel } from "./ui.jsx";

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
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="font-mono text-xs text-ink-400 hover:text-ink-100">
        ← back to inventory
      </button>

      {/* The banner */}
      <div className="animate-alarm overflow-hidden rounded-xl border-2 border-bad bg-bad/15">
        <div className="flex flex-wrap items-center gap-6 bg-[repeating-linear-gradient(135deg,rgb(244_63_94/0.16)_0_16px,transparent_16px_32px)] px-7 py-6">
          <div className="text-6xl font-black tracking-tight text-bad drop-shadow-[0_0_18px_rgb(244_63_94/0.6)]">
            BLOCKED
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-xl font-bold text-white">{label}</div>
            <div className="mt-1 text-sm text-rose-100">
              This tool changed after it was approved. Its live definition no longer matches the fingerprint locked on
              the blockchain, so no agent should load it.
            </div>
          </div>
          <Steps phase={phase} />
        </div>
      </div>

      {/* Fingerprints */}
      <Panel className="p-5">
        <div className="label mb-3">Fingerprint check</div>
        <div className="grid gap-3">
          <HashRow
            tone="ok"
            title="Approved · on-chain"
            hash={onchain?.def_hash}
            meta={
              <>
                approved {onchain ? clock(onchain.timestamp) : "—"} · risk {onchain?.risk_score ?? "—"} · by{" "}
                <Hash value={onchain?.approver} short className="text-ink-300" />
                {approval?.tx_hash && (
                  <>
                    {" "}· tx <Hash value={approval.tx_hash} short className="text-ok" />
                  </>
                )}
              </>
            }
          />
          <HashRow tone="bad" title="Live · served right now" hash={snapshot.live_hash} compareTo={onchain?.def_hash}
            meta="re-fingerprinted from the MCP server during the integrity check" />
        </div>
        <div className="mt-3 font-mono text-xs font-semibold text-bad">✗ hashes do not match</div>
      </Panel>

      {/* Diff */}
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700 px-5 py-3">
          <div className="label">What changed</div>
          {snapshot.diff && (
            <div className="font-mono text-xs">
              <span className="text-bad">+{snapshot.diff.added} new line{snapshot.diff.added === 1 ? "" : "s"}</span>
              <span className="mx-2 text-ink-600">|</span>
              <span className="text-ok">−{snapshot.diff.removed} line{snapshot.diff.removed === 1 ? "" : "s"} of the approved version</span>
            </div>
          )}
        </div>
        {snapshot.diff ? <SideBySide lines={snapshot.diff.lines} /> : (
          <div className="p-5 text-sm text-warn">{snapshot.diff_error || "No diff available."}</div>
        )}
      </Panel>

      {/* Actions and outcome */}
      <Panel className="p-5">
        {phase === "detected" && (
          <div className="flex flex-wrap items-center gap-4">
            <Button kind="primary" busy={busy === "approve"} onClick={rescanApprove}>
              {busy === "approve" ? "Scanning the new version…" : "Re-scan & re-approve"}
            </Button>
            <p className="max-w-xl text-xs text-ink-400">
              Uses the scan of the exact live definition (rules + AI). Its fingerprint is written on-chain only if it is not malicious.
            </p>
          </div>
        )}

        {refusal && <Refusal detail={refusal} />}

        {phase === "refused" && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Button kind="danger" busy={busy === "revoke"} onClick={revoke}>
              {busy === "revoke" ? "Revoking on-chain…" : "Revoke approval on-chain"}
            </Button>
            <p className="max-w-xl text-xs text-ink-400">
              Marks the approval inactive in the registry, so every agent checking this registry refuses the tool.
            </p>
          </div>
        )}

        {phase === "revoked" && (
          <RevokedLine label={label} tx={result?.tx_hash} />
        )}

        {phase === "approved" && (
          <div className="rounded-lg border border-ok/40 bg-ok/10 p-4 text-sm text-ok">
            <div className="font-semibold">Re-approved: the new version was scanned {result.verdict} (risk {result.risk_score}) and its fingerprint is now on-chain.</div>
            <div className="mt-1 font-mono text-xs">tx <Hash value={result.tx_hash} /></div>
          </div>
        )}

        {error && <div className="mt-3 font-mono text-xs text-warn">⚠ {error}</div>}
      </Panel>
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
    <ol className="flex items-center gap-2 font-mono text-[11px]">
      {steps.map(([key, text], i) => (
        <li key={key} className="flex items-center gap-2">
          <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
            i < reached ? "border-bad bg-bad text-white" : "border-ink-600 text-ink-400"}`}>
            {i < reached ? "✓" : i + 1} {text}
          </span>
          {i < steps.length - 1 && <span className="text-ink-600">→</span>}
        </li>
      ))}
    </ol>
  );
}

function HashRow({ tone, title, hash, compareTo, meta }) {
  const color = tone === "ok" ? "text-ok" : "text-bad";
  return (
    <div className={`rounded-lg border p-3 ${tone === "ok" ? "border-ok/30 bg-ok/5" : "border-bad/40 bg-bad/10"}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={`text-xs font-semibold uppercase tracking-wider ${color}`}>{title}</span>
        <span className="font-mono text-[11px] text-ink-400">{meta}</span>
      </div>
      <div className={`mt-1.5 break-all font-mono text-[15px] ${color}`}>
        {compareTo ? <MarkedHash hash={hash} other={compareTo} /> : hash}
      </div>
    </div>
  );
}

// Highlight the characters of `hash` that differ from `other`.
function MarkedHash({ hash, other }) {
  return [...(hash || "")].map((ch, i) =>
    ch === other?.[i] ? (
      <span key={i} className="opacity-50">{ch}</span>
    ) : (
      <span key={i} className="rounded-[2px] bg-bad/35 text-white">{ch}</span>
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

function SideBySide({ lines }) {
  const rows = toRows(lines);
  return (
    <div className="grid grid-cols-2 font-mono text-[12.5px] leading-relaxed">
      <div className="border-b border-r border-ink-700 bg-ok/5 px-4 py-2 text-xs font-semibold text-ok">
        APPROVED · what you trusted
      </div>
      <div className="border-b border-ink-700 bg-bad/10 px-4 py-2 text-xs font-semibold text-bad">
        LIVE · what the server serves now
      </div>
      {rows.map((row, idx) => (
        <Row key={idx} row={row} />
      ))}
    </div>
  );
}

function Row({ row }) {
  const cell = (side, data) => {
    const changed = row.kind === "change";
    const tint = !changed ? "" : !data ? "bg-ink-950/60" : side === "l" ? "bg-ok/12 text-emerald-200" : "bg-bad/18 text-rose-100";
    const mark = changed && data ? (side === "l" ? "−" : "+") : " ";
    return (
      <div className={`flex min-w-0 ${side === "l" ? "border-r border-ink-700" : ""} ${tint}`}>
        <span className="w-10 shrink-0 select-none pr-2 text-right text-ink-600">{data?.n ?? ""}</span>
        <span className={`w-4 shrink-0 select-none ${side === "l" ? "text-ok" : "text-bad"}`}>{mark}</span>
        <span className={`min-w-0 whitespace-pre-wrap break-words pr-3 ${changed && data && side === "r" ? "font-semibold" : ""}`}>
          {data?.text ?? ""}
        </span>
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
    <div className="rounded-lg border border-bad/60 bg-bad/10 p-4">
      <div className="text-sm font-bold text-white">
        Re-approval refused: the changed version is {detail.verdict}
        <span className="ml-2 font-mono text-xs font-normal text-rose-200">
          rules {detail.rules_score} · AI {detail.ai_score ?? "n/a"} · risk {detail.risk_score}
        </span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-100">
        {(detail.reasons || []).map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  );
}

function RevokedLine({ label, tx }) {
  return (
    <div className="mt-4 animate-fade-in rounded-lg border-2 border-bad bg-ink-950 p-4">
      <div className="text-base font-bold text-white">
        ⛔ <span className="font-mono">{label}</span> is now blocked for every agent using this registry.
      </div>
      <div className="mt-1 font-mono text-xs text-ink-300">
        revoke tx <Hash value={tx} className="text-bad" />
      </div>
    </div>
  );
}
