import { tokenBody } from "@skillpath/api-contract";
import { registerToken, removeToken } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";

/** Saves the Firebase token of a browser or phone that wants the daily reminder. */
export const POST = userRoute(async ({ request, user }) => {
  const { token, platform } = await requireBody(request, tokenBody);
  await registerToken(getDb(), user.id, token, platform);
});

export const DELETE = userRoute(async ({ request, user }) => {
  const { token } = await requireBody(request, tokenBody.pick({ token: true }));
  await removeToken(getDb(), user.id, token);
});
