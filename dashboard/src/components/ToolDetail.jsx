import { useState } from "react";
import { clock, statusOf } from "../status.js";
import { verdictTone, Notice } from "./Overview.jsx";
import { Button, Hash, Panel, StatusBadge } from "./ui.jsx";

const INVISIBLE = /[​-‏‪-‮⁠-⁤﻿]/;
const SEVERITY_STYLE = {
  critical: "bg-bad text-white",
  high: "bg-bad/20 text-bad",
  medium: "bg-warn/15 text-warn",
  low: "bg-ink-700 text-ink-300",
};

export default function ToolDetail({ tool, chain, notice, busy, onApprove, onRescan, onRevoke, onOpenAlert, onBack }) {
  const status = statusOf(tool);
  const scan = tool.scan;
  const quotes = suspiciousQuotes(scan);
  const schemaText = JSON.stringify(tool.inputSchema, null, 2);

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="font-mono text-xs text-ink-400 hover:text-ink-100">
        ← back to inventory
      </button>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">{tool.server_id} server</div>
          <h1 className="mt-1 font-mono text-3xl font-bold">{tool.name}</h1>
          <div className="mt-1 font-mono text-[11px] text-ink-400">
            tool_key <Hash value={tool.tool_key} className="text-ink-300" />
          </div>
        </div>
        <StatusBadge status={status} size="lg" />
      </div>

      {status === "CHANGED" && (
        <button type="button" onClick={onOpenAlert}
          className="w-full animate-alarm rounded-lg border border-bad bg-bad/15 px-5 py-3 text-left font-semibold text-white">
          🚨 This tool changed after approval and is blocked. Open the change alert →
        </button>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left: what the AI reads */}
        <div className="min-w-0 space-y-5">
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-700 px-5 py-3">
              <span className="label">Definition · exactly what the AI reads</span>
              {quotes.length > 0 && (
                <span className="font-mono text-[11px] text-bad">
                  {quotes.length} suspicious passage{quotes.length === 1 ? "" : "s"} highlighted
                </span>
              )}
            </div>
            <div className="space-y-4 p-5">
              <Field label="description">
                <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ink-100">
                  <Highlighted text={tool.description} quotes={quotes} />
                </pre>
              </Field>
              <Field label="inputSchema">
                <pre className="overflow-x-auto font-mono text-[12px] leading-relaxed text-ink-300">
                  <Highlighted text={schemaText} quotes={quotes} />
                </pre>
              </Field>
              <div className="font-mono text-[11px] text-ink-400">
                live def_hash <Hash value={tool.def_hash} className="text-ink-300" />
              </div>
            </div>
          </Panel>

          {scan?.findings?.length > 0 && (
            <Panel className="overflow-hidden">
              <div className="border-b border-ink-700 px-5 py-3">
                <span className="label">Rule findings · {scan.findings.length}</span>
              </div>
              <ul className="divide-y divide-ink-700">
                {scan.findings.map((f, i) => (
                  <li key={i} className="grid gap-1 px-5 py-3 md:grid-cols-[86px_190px_1fr]">
                    <span className={`h-fit w-fit rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${SEVERITY_STYLE[f.severity]}`}>
                      {f.severity}
                    </span>
                    <span className="font-mono text-[11px] text-ink-300">{f.rule_id}</span>
                    <div className="min-w-0">
                      <code className="rounded bg-bad/15 px-1.5 py-0.5 font-mono text-[12px] text-rose-200">
                        <Visible text={f.matched_text} />
                      </code>
                      <p className="mt-1 text-[13px] text-ink-300">{f.explanation}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        {/* Right: verdict, chain record, actions */}
        <div className="space-y-5">
          <Panel className="p-5">
            <div className="label">Risk</div>
            <Gauge score={scan?.risk_score ?? 0} verdict={scan?.verdict} />
            <div className="mt-2 grid grid-cols-2 gap-2 text-center">
              <ScoreBox label="Rules" value={scan?.rules_score} />
              <ScoreBox label="AI judge" value={scan?.ai_score} sub={scan?.ai_score == null ? shortStatus(scan?.ai_status) : scan?.ai_verdict} />
            </div>
            <p className="mt-2 text-center text-[11px] text-ink-400">Final score is the higher of the two: the AI can raise the risk, never lower it.</p>
            {scan?.reasons?.length > 0 && (
              <>
                <div className="label mt-5">Why</div>
                <ul className="mt-2 space-y-2">
                  {scan.reasons.map((r) => (
                    <li key={r} className="flex gap-2 text-sm text-ink-100">
                      <span className={verdictTone(scan.verdict)}>●</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          <OnChain tool={tool} chain={chain} />

          <Panel className="space-y-3 p-5">
            <div className="label">Actions</div>
            {notice && <Notice notice={notice} />}
            <div className="flex flex-wrap gap-2">
              {["PENDING", "SUSPICIOUS", "MALICIOUS", "REVOKED"].includes(status) && (
                <Button kind={status === "PENDING" || status === "REVOKED" ? "ok" : "ghost"} busy={busy === "approve"} onClick={onApprove}>
                  {busy === "approve" ? "Writing to chain…" : "Approve on-chain"}
                </Button>
              )}
              <Button busy={busy === "scan"} onClick={onRescan}>
                {busy === "scan" ? "Asking the AI judge…" : "Re-scan (fresh AI opinion)"}
              </Button>
              {status === "VERIFIED" && (
                <Button kind="dangerGhost" busy={busy === "revoke"} onClick={onRevoke}>
                  {busy === "revoke" ? "Revoking…" : "Revoke approval"}
                </Button>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <div className="mb-1.5 font-mono text-[11px] text-ink-400">{label}:</div>
      <div className="rounded-lg border border-ink-700 bg-ink-950/70 p-4">{children}</div>
    </div>
  );
}

function ScoreBox({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-950/60 py-2">
      <div className="label">{label}</div>
      <div className="font-mono text-xl font-bold">{value ?? "—"}</div>
      {sub && <div className="truncate px-2 font-mono text-[10px] text-ink-400">{sub}</div>}
    </div>
  );
}

function shortStatus(s) {
  return s ? s.split(":")[0] : "";
}

// Semicircle gauge 0-100 with SAFE / SUSPICIOUS / MALICIOUS bands.
function Gauge({ score, verdict }) {
  const r = 80;
  const arc = (from, to) => {
    const a0 = Math.PI * (1 - from / 100);
    const a1 = Math.PI * (1 - to / 100);
    const p = (a) => `${100 + r * Math.cos(a)} ${100 - r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
  };
  const needle = Math.PI * (1 - Math.min(100, Math.max(0, score)) / 100);
  const color = { SAFE: "var(--color-ok)", SUSPICIOUS: "var(--color-warn)", MALICIOUS: "var(--color-bad)" }[verdict] || "var(--color-ink-300)";
  return (
    <svg viewBox="0 0 200 118" className="mx-auto mt-2 w-full max-w-[280px]">
      <path d={arc(0, 29.5)} stroke="var(--color-ok)" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      <path d={arc(30.5, 69.5)} stroke="var(--color-warn)" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      <path d={arc(70.5, 100)} stroke="var(--color-bad)" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      {score > 0 && <path d={arc(0, Math.min(score, 100))} stroke={color} strokeWidth="14" fill="none" strokeLinecap="butt" />}
      <line x1="100" y1="100" x2={100 + 62 * Math.cos(needle)} y2={100 - 62 * Math.sin(needle)} stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="100" cy="100" r="5" fill="white" />
      <text x="100" y="82" textAnchor="middle" fontSize="30" fontWeight="800" fill={color} fontFamily="var(--font-mono)">{score}</text>
      <text x="100" y="116" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="2" fill={color}>{verdict || "—"}</text>
    </svg>
  );
}

function OnChain({ tool, chain }) {
  const integrity = tool.integrity;
  const onchain = integrity?.onchain;
  const approval = integrity?.approval;
  return (
    <Panel className="p-5">
      <div className="label">On-chain record</div>
      {!integrity ? (
        <p className="mt-2 text-sm text-warn">Blockchain unavailable.</p>
      ) : !onchain ? (
        <p className="mt-2 text-sm text-ink-300">Never approved. No fingerprint is locked on-chain for this tool yet.</p>
      ) : (
        <dl className="mt-3 grid grid-cols-[92px_1fr] gap-x-3 gap-y-2 font-mono text-[12px]">
          <dt className="text-ink-400">state</dt>
          <dd className={onchain.active ? "text-ok" : "text-bad"}>{onchain.active ? "active approval" : "revoked"}</dd>
          <dt className="text-ink-400">def_hash</dt>
          <dd><Hash value={onchain.def_hash} className={onchain.def_hash === tool.def_hash ? "text-ok" : "text-bad"} /></dd>
          <dt className="text-ink-400">matches live</dt>
          <dd className={onchain.def_hash === tool.def_hash ? "text-ok" : "text-bad"}>
            {onchain.def_hash === tool.def_hash ? "yes ✓" : "NO ✗"}
          </dd>
          <dt className="text-ink-400">approved</dt>
          <dd>{new Date(onchain.timestamp * 1000).toLocaleString()}</dd>
          <dt className="text-ink-400">approver</dt>
          <dd><Hash value={onchain.approver} short /></dd>
          <dt className="text-ink-400">risk score</dt>
          <dd>{onchain.risk_score}</dd>
          {approval?.tx_hash && (<><dt className="text-ink-400">approve tx</dt><dd><Hash value={approval.tx_hash} className="text-accent" /></dd></>)}
          {approval?.revoke_tx_hash && (<><dt className="text-ink-400">revoke tx</dt><dd><Hash value={approval.revoke_tx_hash} className="text-bad" /></dd></>)}
        </dl>
      )}
      {chain && (
        <p className="mt-4 border-t border-ink-700 pt-3 font-mono text-[10px] text-ink-400">
          chain {chain.chain_id} · registry <Hash value={chain.registry_address} short />
          {chain.chain_id === 31337 && " · local Hardhat node (no public explorer)"}
        </p>
      )}
    </Panel>
  );
}

// Suspicious text from the rule findings and the AI judge, longest first.
function suspiciousQuotes(scan) {
  const all = [...(scan?.findings || []).map((f) => f.matched_text), ...(scan?.suspicious_quotes || [])];
  return [...new Set(all.filter((q) => q && q.trim()))].sort((a, b) => b.length - a.length);
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Mark every occurrence of the quotes (case-insensitive) inside text.
function Highlighted({ text, quotes }) {
  if (!quotes.length) return <Visible text={text} />;
  const re = new RegExp(`(${quotes.map(escapeRegex).join("|")})`, "gi");
  return text.split(re).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-[3px] bg-bad/30 px-0.5 text-rose-100 underline decoration-bad decoration-2 underline-offset-2">
        <Visible text={part} />
      </mark>
    ) : (
      <Visible key={i} text={part} />
    ),
  );
}

// Show invisible characters as a red chip instead of hiding them.
function Visible({ text }) {
  if (!INVISIBLE.test(text)) return text;
  return [...text].map((ch, i) =>
    INVISIBLE.test(ch) ? (
      <span key={i} title="Invisible character" className="mx-0.5 rounded bg-bad px-1 align-middle font-mono text-[9px] font-bold text-white">
        U+{ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}
      </span>
    ) : (
      ch
    ),
  );
}
