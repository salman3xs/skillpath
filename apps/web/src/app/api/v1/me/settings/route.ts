import { settingsBody } from "@skillpath/api-contract";
import { getSettings, updateSettings } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";

export const GET = userRoute(async ({ user }) => getSettings(getDb(), user.id));

/** Changes the reminder time, the time zone, or pauses and resumes reminders. */
export const PUT = userRoute(async ({ request, user }) => {
  await updateSettings(getDb(), user.id, await requireBody(request, settingsBody));
});
