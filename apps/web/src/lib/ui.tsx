// Shared styles and small pieces used by several pages.

export const button =
  "block w-full rounded-lg bg-slate-900 px-4 py-3 text-center text-white disabled:opacity-50";
export const quietButton = "rounded-lg border border-slate-300 px-3 py-2 text-sm";
export const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2";

export function ErrorNote({ message }: { message?: string | string[] }) {
  if (typeof message !== "string" || !message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      {message.slice(0, 300)}
    </p>
  );
}
