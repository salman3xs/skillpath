import { getSettings, updateSettings, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { EnableNotifications } from "@/lib/notify-client";
import { requireUser } from "@/lib/session";
import { button, ErrorNote } from "@/lib/ui";

async function save(form: FormData) {
  "use server";
  const user = await requireUser();
  let next = "/app/settings?saved=1";
  try {
    await updateSettings(getDb(), user.id, {
      notifyTime: String(form.get("notifyTime")),
      timezone: String(form.get("timezone")).trim(),
      paused: form.get("paused") === "on",
    });
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    // Keep what was typed, so a mistake does not wipe the form.
    const typed = new URLSearchParams({
      error: error.message,
      time: String(form.get("notifyTime") ?? ""),
      zone: String(form.get("timezone") ?? ""),
      paused: form.get("paused") === "on" ? "1" : "",
    });
    next = `/app/settings?${typed}`;
  }
  revalidatePath("/app/settings");
  redirect(next);
}

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const user = await requireUser();
  const { error, saved, time, zone, paused } = await searchParams;
  const settings = await getSettings(getDb(), user.id);

  return (
    <>
      <h1 className="text-2xl font-semibold">Reminders</h1>
      <p className="text-slate-600">
        One reminder a day, when you have a lesson waiting. {settings.devices} device
        {settings.devices === 1 ? "" : "s"} will receive it.
      </p>
      <ErrorNote message={typeof error === "string" ? error : undefined} />
      {saved && <p role="status" className="rounded-lg bg-green-50 p-3 text-green-900">Saved.</p>}

      <form action={save} className="max-w-sm space-y-4">
        <label className="block space-y-1">
          <span className="font-medium">Time</span>
          <input
            type="time"
            name="notifyTime"
            defaultValue={typeof time === "string" && time ? time : settings.notifyTime}
            required
            className="block rounded-lg border border-slate-300 p-2"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Time zone</span>
          <input
            name="timezone"
            defaultValue={typeof zone === "string" && zone ? zone : settings.timezone}
            required
            className="block w-full rounded-lg border border-slate-300 p-2"
          />
          <span className="text-sm text-slate-500">For example Asia/Kolkata or Europe/London.</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="paused" defaultChecked={typeof error === "string" ? paused === "1" : settings.paused} />
          <span>Pause reminders</span>
        </label>
        <SubmitButton pending="Saving…" className={button}>
          Save
        </SubmitButton>
      </form>

      <EnableNotifications
        config={process.env.NEXT_PUBLIC_FIREBASE_CONFIG ?? null}
        vapidKey={process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? null}
      />
    </>
  );
}
