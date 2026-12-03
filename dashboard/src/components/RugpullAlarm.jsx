import { ArrowRight } from "./icons.jsx";

// The one loud moment (DESIGN.md section 6): a full-bleed danger band below the
// header, pulsing opacity only, plus a 3px danger frame around the viewport.
export default function RugpullAlarm({ tools, onOpen }) {
  if (!tools.length) return null;
  const names = tools.map((t) => `${t.server_id}:${t.name}`).join(", ");
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-50 border-[3px] border-danger" aria-hidden />
      <div role="alert" className="animate-band bg-danger text-surface">
        <div className="flex items-center gap-8 px-10 py-4">
          <div className="min-w-0 flex-1">
            <div className="t-label opacity-90">Integrity violation</div>
            <div className="mt-1.5 text-[20px] font-semibold leading-tight">
              <span className="font-mono font-medium">{names}</span> changed after approval — tool blocked
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpen(tools[0].tool_key)}
            className="t-label inline-flex h-9 items-center gap-2 rounded-[6px] border border-surface bg-surface px-4 text-danger transition-colors duration-100 hover:bg-danger-bg"
          >
            See exactly what changed <ArrowRight />
          </button>
        </div>
      </div>
    </>
  );
}
