import { listResearchRuns } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

export const GET = userRoute(async () => ({ runs: await listResearchRuns(getDb()) }), {
  admin: true,
});
