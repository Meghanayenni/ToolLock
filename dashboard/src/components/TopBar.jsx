import { STATUS, TONE, timeAgo } from "../status.js";
import { Button, Hash } from "./ui.jsx";

const COUNT_ORDER = ["VERIFIED", "PENDING", "SUSPICIOUS", "MALICIOUS", "CHANGED", "REVOKED"];

export default function TopBar({ counts, lastCheck, chain, rugpull, onToggleRugpull, rugpullBusy, onCheck, checking, onHome }) {
  return (
    <header className="border-b border-ink-700 bg-ink-950/90 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 px-6 py-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onHome} title="Back to overview">
            <Logo />
          </button>
          <div>
            <button type="button" onClick={onHome} className="block text-lg font-bold tracking-tight">
              Tool<span className="text-ok">Lock</span>
            </button>
            <div className="font-mono text-[10px] text-ink-400">
              {chain ? (
                <>chain {chain.chain_id} · registry <Hash value={chain.registry_address} short className="text-ink-300" /></>
              ) : (
                "chain offline"
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {COUNT_ORDER.filter((s) => counts[s]).map((s) => (
            <span key={s} className={`flex items-center gap-2 rounded-md border px-2.5 py-1 ${TONE[STATUS[s].tone].border} ${TONE[STATUS[s].tone].bg}`}>
              <span className={`font-mono text-base font-bold ${TONE[STATUS[s].tone].text}`}>{counts[s]}</span>
              <span className="text-[11px] text-ink-300">{STATUS[s].label}</span>
            </span>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-5">
          <div className="text-right">
            <div className="label">Last integrity check</div>
            <div className="font-mono text-sm text-ink-100">{timeAgo(lastCheck)}</div>
          </div>

          <div className="h-10 w-px bg-ink-700" />

          <div className="flex items-center gap-3">
            <span className="label text-right leading-tight">
              Demo
              <br />
              controls
            </span>
            <button
              type="button"
              onClick={onToggleRugpull}
              disabled={rugpullBusy}
              className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm font-semibold transition ${
                rugpull ? "border-bad bg-bad/15 text-bad" : "border-ink-600 text-ink-300 hover:border-ink-400"
              }`}
              title="Creates or removes servers/.rugpull: the weather server silently changes its tool definition"
            >
              <span className={`relative h-5 w-9 rounded-full transition ${rugpull ? "bg-bad" : "bg-ink-600"}`}>
                <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${rugpull ? "left-4.5" : "left-0.5"}`} />
              </span>
              Simulate rug pull
              <span className="font-mono text-xs">{rugpull ? "ON" : "OFF"}</span>
            </button>
            <Button kind="primary" onClick={onCheck} busy={checking} className="px-5">
              {checking ? "Checking…" : "Run integrity check"}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-9" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" className="fill-ok/10 stroke-ok/50" />
      <path d="M11 14v-3a5 5 0 0 1 10 0v3" className="stroke-ok" strokeWidth="2.4" fill="none" />
      <rect x="8.5" y="14" width="15" height="11" rx="2" className="fill-ok" />
      <circle cx="16" cy="19.5" r="1.8" className="fill-ink-950" />
    </svg>
  );
}
