// Plain-English reasons first, then the technical findings table (DESIGN.md section 5).

const SEVERITY_TEXT = { critical: "text-danger", high: "text-warn", medium: "text-ink-2", low: "text-ink-2" };
const INVISIBLE = /[​-‏‪-‮⁠-⁤﻿]/;

export function Reasons({ reasons }) {
  if (!reasons?.length) return null;
  return (
    <ol className="t-body max-w-[62ch] list-decimal space-y-2 pl-5 text-ink marker:font-mono marker:text-ink-3">
      {reasons.map((r) => <li key={r} className="pl-1">{r}</li>)}
    </ol>
  );
}

export function FindingsTable({ findings, onDanger = false, compact = false }) {
  if (!findings?.length) return null;
  return (
    <div className={`overflow-hidden rounded-[6px] border ${onDanger ? "border-danger bg-danger-bg" : "border-line bg-sunk"}`}>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className={`border-b ${onDanger ? "border-danger" : "border-line"}`}>
            <th className="t-label w-[110px] px-4 py-3 text-ink-2">Severity</th>
            <th className="t-label w-[220px] px-4 py-3 text-ink-2">Rule</th>
            <th className="t-label px-4 py-3 text-ink-2">Matched text</th>
          </tr>
        </thead>
        <tbody>
          {findings.map((f, i) => (
            <tr key={i} className={`border-b last:border-b-0 ${onDanger ? "border-danger/30" : "border-line"} align-top`}>
              <td className={`px-4 py-2.5 font-mono text-[12px] font-medium uppercase ${SEVERITY_TEXT[f.severity]}`}>{f.severity}</td>
              <td className="px-4 py-2.5 font-mono text-[12px] text-ink">{f.rule_id}</td>
              <td className="px-4 py-2.5">
                <code className="rounded-[3px] bg-danger-bg px-1.5 py-0.5 font-mono text-[12px] text-ink">
                  "<Visible text={f.matched_text} />"
                </code>
                {!compact && <div className="t-micro mt-1 max-w-[62ch] text-ink-2">{f.explanation}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Suspicious text from the rule findings and the AI judge, longest first.
export function suspiciousQuotes(scan) {
  const all = [...(scan?.findings || []).map((f) => f.matched_text), ...(scan?.suspicious_quotes || [])];
  return [...new Set(all.filter((q) => q && q.trim()))].sort((a, b) => b.length - a.length);
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Mark every occurrence of the quotes (case-insensitive) inside text.
export function Highlighted({ text, quotes }) {
  if (!quotes.length) return <Visible text={text} />;
  const re = new RegExp(`(${quotes.map(escapeRegex).join("|")})`, "gi");
  return text.split(re).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-[2px] bg-danger-bg px-0.5 text-ink underline decoration-danger decoration-[1.5px] underline-offset-[3px]">
        <Visible text={part} />
      </mark>
    ) : (
      <Visible key={i} text={part} />
    ),
  );
}

// Show invisible characters as a chip instead of hiding them.
export function Visible({ text }) {
  if (!INVISIBLE.test(text)) return text;
  return [...text].map((ch, i) =>
    INVISIBLE.test(ch) ? (
      <span key={i} title="Invisible character" className="mx-0.5 rounded-[3px] bg-danger px-1 align-middle font-mono text-[10px] font-medium text-surface">
        U+{ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}
      </span>
    ) : (
      ch
    ),
  );
}
