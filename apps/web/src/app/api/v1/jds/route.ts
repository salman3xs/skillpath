import { jdBody } from "@skillpath/api-contract";
import { addPastedJd } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const POST = userRoute(async ({ request, user }) => {
  const { targetId, title, text } = await requireBody(request, jdBody);
  return addPastedJd(await startDeps(), user.id, targetId, { title, text });
});
