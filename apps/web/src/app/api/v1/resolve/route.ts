import { resolveBody } from "@skillpath/api-contract";
import { getJobQueue, startLookup } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";

export const POST = userRoute(async ({ request, user }) => {
  const { kind, text } = await requireBody(request, resolveBody);
  return startLookup({ db: getDb(), queue: await getJobQueue() }, user.id, kind, text);
});
