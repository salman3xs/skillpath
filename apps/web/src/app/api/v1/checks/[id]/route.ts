import { getCheck } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const GET = userRoute<{ id: string }>(async ({ user, params }) =>
  getCheck(await startDeps(), user.id, params.id),
);
