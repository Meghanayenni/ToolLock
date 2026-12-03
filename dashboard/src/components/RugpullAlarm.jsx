// The loudest thing on the screen: shown on every view while any tool is CHANGED.
export default function RugpullAlarm({ tools, onOpen }) {
  if (!tools.length) return null;
  return (
    <div className="animate-fade-in border-b-2 border-bad bg-[repeating-linear-gradient(135deg,rgb(244_63_94/0.22)_0_18px,rgb(244_63_94/0.12)_18px_36px)]">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 bg-bad/10 px-6 py-4">
        <div className="flex size-12 shrink-0 animate-pulse items-center justify-center rounded-full bg-bad text-2xl shadow-[0_0_30px_rgb(244_63_94/0.7)]">
          🚨
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl font-black uppercase tracking-wide text-white">Rug pull detected · tool blocked</div>
          <div className="mt-0.5 text-sm text-rose-100">
            {tools.map((t) => (
              <span key={t.tool_key} className="mr-3 font-mono font-semibold">
                {t.server_id}:{t.name}
              </span>
            ))}
            changed its definition after it was approved. Its live fingerprint no longer matches the blockchain, so
            ToolLock is blocking it.
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpen(tools[0].tool_key)}
          className="rounded-md bg-white px-5 py-2.5 text-sm font-bold text-bad shadow-lg transition hover:bg-rose-50"
        >
          See exactly what changed →
        </button>
      </div>
    </div>
  );
}
