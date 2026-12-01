import { retryRoleResearch } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

/** Starts the role research again after a failure. */
export const POST = userRoute<{ id: string }>(async ({ user, params }) => {
  await retryRoleResearch(await startDeps(), user.id, params.id);
});
