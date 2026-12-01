import { pathList } from "@skillpath/api-contract";
import { getTargetView, savePath } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

/** The recommended and chosen skills, with the state of the research behind them. */
export const GET = userRoute<{ id: string }>(async ({ user, params }) =>
  getTargetView(getDb(), user.id, params.id),
);

export const PUT = userRoute<{ id: string }>(async ({ request, user, params }) => {
  const { skills } = await requireBody(request, pathList);
  await savePath(await startDeps(), user.id, params.id, skills);
  return getTargetView(getDb(), user.id, params.id);
});
