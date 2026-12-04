import { STATUS, TONE, timeAgo } from "../status.js";
import { networkName } from "../chain.js";
import { Hash } from "./ui.jsx";
import { LockMark } from "./icons.jsx";

const COUNT_ORDER = ["VERIFIED", "PENDING", "SUSPICIOUS", "MALICIOUS", "CHANGED", "REVOKED"];

// Deep navy console band (DESIGN.md section 3).
export default function TopBar({ counts, lastCheck, chain, rugpull, onToggleRugpull, rugpullBusy, onCheck, checking, onHome }) {
  return (
    <header className="bg-ink text-surface">
      <div className="flex h-16 items-center gap-8 px-10">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onHome} title="Back to inventory" className="text-accent-soft">
            <LockMark />
          </button>
          <div>
            <button type="button" onClick={onHome} className="block text-[17px] font-semibold leading-none tracking-[-0.01em] text-accent-soft">
              ToolLock
            </button>
            <div className="mt-1 font-mono text-[12px] leading-none opacity-70">
              {chain ? (
                <>{networkName(chain)} · registry <Hash value={chain.registry_address} short explorer="address" className="text-surface" /></>
              ) : (
                "chain offline"
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {COUNT_ORDER.filter((s) => counts[s]).map((s) => {
            const t = TONE[STATUS[s].tone];
            return (
              <span key={s} className="t-label inline-flex h-7 items-center gap-2 rounded-[4px] border border-ink-2 px-2.5 text-accent-soft">
                <span className={`h-3 w-[3px] ${t.bar}`} aria-hidden />
                <span className="font-mono text-[13px] text-surface">{counts[s]}</span>
                {STATUS[s].label}
              </span>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-6">
          <div className="text-right">
            <div className="t-label text-accent-soft">Last integrity check</div>
            <div className="mt-1 font-mono text-[13px]">{timeAgo(lastCheck)}</div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={rugpull}
            onClick={onToggleRugpull}
            disabled={rugpullBusy}
            title="Creates or removes servers/.rugpull: the weather server silently changes its tool definition"
            className="t-label flex h-9 items-center gap-2.5 rounded-[6px] border border-ink-2 px-3 text-surface transition-colors duration-100 hover:border-accent-soft disabled:opacity-60"
          >
            <span className={`relative h-4 w-7 rounded-full transition-colors duration-100 ${rugpull ? "bg-accent-soft" : "bg-ink-2"}`}>
              <span className={`absolute top-0.5 size-3 rounded-full bg-surface ${rugpull ? "left-3.5" : "left-0.5"}`} />
            </span>
            Simulate rug pull
            <span className="font-mono text-[12px] text-accent-soft">{rugpull ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={onCheck}
            disabled={checking}
            className="t-label inline-flex h-9 items-center rounded-[6px] border border-surface bg-surface px-4 text-ink transition-colors duration-100 hover:bg-accent-soft disabled:cursor-wait disabled:opacity-60"
          >
            {checking ? "Checking…" : "Run integrity check"}
          </button>
        </div>
      </div>
    </header>
  );
}
