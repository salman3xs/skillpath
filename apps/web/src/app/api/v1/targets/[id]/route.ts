import { removeTarget } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const DELETE = userRoute<{ id: string }>(async ({ user, params }) => {
  await removeTarget(await startDeps(), user.id, params.id);
});
