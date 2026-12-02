// Shared styles and small pieces used by several pages.
import type { ReactNode } from "react";

export const button =
  "block w-full rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-4 py-3 text-center font-medium text-white shadow-md shadow-brand-600/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.98] disabled:opacity-50 disabled:hover:translate-y-0";
export const quietButton =
  "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition duration-200 hover:border-brand-500 hover:text-brand-700 active:scale-[0.97] disabled:opacity-50";
export const field =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100";
export const card =
  "rounded-2xl border border-white/70 bg-white/90 p-5 shadow-sm shadow-slate-200/70 backdrop-blur";

export function ErrorNote({ message }: { message?: string | string[] }) {
  if (typeof message !== "string" || !message) return null;
  return (
    <p role="alert" className="animate-rise rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
      {message.slice(0, 300)}
    </p>
  );
}

const chipTones = {
  brand: "bg-brand-50 text-brand-700",
  leaf: "bg-leaf-50 text-leaf-600",
  sun: "bg-sun-50 text-amber-700",
  slate: "bg-slate-100 text-slate-600",
} as const;

export function Chip({
  tone = "slate",
  children,
}: {
  tone?: keyof typeof chipTones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${chipTones[tone]}`}
    >
      {children}
    </span>
  );
}

/** A bar that grows into place. `value` and `max` are counts. */
export function Bar({
  value,
  max,
  tone = "brand",
}: {
  value: number;
  max: number;
  tone?: "brand" | "leaf";
}) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemax={max}
      className="h-2 overflow-hidden rounded-full bg-slate-200/80"
    >
      <div
        className={`grow-bar h-full rounded-full ${tone === "leaf" ? "bg-leaf-500" : "bg-gradient-to-r from-brand-500 to-violet-400"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

/** A ring that shows a share of something done. */
export function Ring({ value, max, label }: { value: number; max: number; label?: string }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" role="img" aria-label={label}>
      <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="7" className="stroke-slate-200" />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        className="stroke-brand-500 transition-all duration-1000"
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
        strokeDasharray="30"
        className="animate-draw"
      />
    </svg>
  );
}

/** The narrow single column used by the signed-in app and its sign-in pages. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-6 sm:px-6">
      {children}
    </main>
  );
}
