import { confirmTarget } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const POST = userRoute<{ id: string }>(async ({ user, params }) => {
  await confirmTarget(await startDeps(), user.id, params.id);
});
