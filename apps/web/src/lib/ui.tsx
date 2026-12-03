// Shared styles and small pieces used by several pages. The styles live in app/globals.css.
import type { ReactNode } from "react";

export const button = "btn btn--primary btn--block";
export const quietButton = "btn btn--small";
export const field = "field";
export const card = "card";

export function ErrorNote({ message }: { message?: string | string[] }) {
  if (typeof message !== "string" || !message) return null;
  return (
    <p role="alert" className="note note--error enter">
      {message.slice(0, 300)}
    </p>
  );
}

/** A bar that grows into place. `value` and `max` are counts. */
export function Bar({ value, max }: { value: number; max: number }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemax={max} className="meter">
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

/** A ring that shows a share of something done. */
export function Ring({ value, max, label }: { value: number; max: number; label?: string }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <svg viewBox="0 0 64 64" className="h-20 w-20 -rotate-90" role="img" aria-label={label}>
      <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="7" stroke="var(--color-paper-3)" />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        stroke="var(--color-mint-deep)"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - share)}
      />
    </svg>
  );
}

/** A tick that draws itself. */
export function Tick({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="draw"
      />
    </svg>
  );
}

/** The narrow single column used by the signed-in app and its sign-in pages. */
export function Shell({ children }: { children: ReactNode }) {
  return <main className="shell">{children}</main>;
}
