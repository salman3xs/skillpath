import { triedBody } from "@skillpath/api-contract";
import { markTried } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

/** Records whether the learner tried the task. */
export const POST = userRoute<{ id: string }>(async ({ request, user, params }) => {
  const { tried } = await requireBody(request, triedBody);
  await markTried(await startDeps(), user.id, params.id, tried);
});
