import { targetBody } from "@skillpath/api-contract";
import { createTarget, listTargets } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const GET = userRoute(async ({ user }) => ({
  targets: await listTargets(getDb(), user.id),
}));

export const POST = userRoute(async ({ request, user }) => {
  const { roleId } = await requireBody(request, targetBody);
  return createTarget(await startDeps(), user.id, roleId);
});
