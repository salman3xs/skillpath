import { decisionsBody } from "@skillpath/api-contract";
import { decideCheck } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const POST = userRoute<{ id: string }>(async ({ request, user, params }) => {
  const { accept } = await requireBody(request, decisionsBody);
  await decideCheck(await startDeps(), user.id, params.id, accept);
});
