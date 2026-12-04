// Hand-written inline SVG marks: 14px box, 1.5px stroke, currentColor.
const base = {
  width: 14, height: 14, viewBox: "0 0 14 14", fill: "none", stroke: "currentColor",
  strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
};

export const Check = (p) => (<svg {...base} {...p}><path d="M2.5 7.5l3 3 6-7" /></svg>);
export const Triangle = (p) => (<svg {...base} {...p}><path d="M7 1.75l5.5 10H1.5z" /><path d="M7 5.5v2.75M7 10.1v.1" /></svg>);
export const Circle = (p) => (<svg {...base} {...p}><circle cx="7" cy="7" r="4.75" /></svg>);
export const Ban = (p) => (<svg {...base} {...p}><circle cx="7" cy="7" r="5.25" /><path d="M3.3 10.7l7.4-7.4" /></svg>);
export const Question = (p) => (<svg {...base} {...p}><circle cx="7" cy="7" r="5.25" /><path d="M5.4 5.5a1.7 1.7 0 1 1 2.3 1.6c-.5.2-.7.5-.7 1v.3M7 10v.1" /></svg>);
export const ArrowLeft = (p) => (<svg {...base} {...p}><path d="M11.5 7h-9M6 3.5L2.5 7 6 10.5" /></svg>);
export const ArrowRight = (p) => (<svg {...base} {...p}><path d="M2.5 7h9M8 3.5L11.5 7 8 10.5" /></svg>);
export const ExternalArrow = (p) => (<svg {...base} width={10} height={10} {...p}><path d="M4.5 2.5h7v7M11.5 2.5l-9 9" /></svg>);

export function LockMark({ className = "" }) {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="5" y="11" width="16" height="11" rx="1.5" />
      <path d="M8.5 11V8a4.5 4.5 0 0 1 9 0v3" />
      <path d="M13 15.25v2.5" />
    </svg>
  );
}
