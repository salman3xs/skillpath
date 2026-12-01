import { startCheck } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const POST = userRoute<{ id: string }>(async ({ user, params }) =>
  startCheck(await startDeps(), user.id, params.id),
);
