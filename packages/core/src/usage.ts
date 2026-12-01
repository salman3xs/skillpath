import { type Database, researchRuns } from "@skillpath/db";
import type { UsageGate } from "@skillpath/plugins";
import { count, gte } from "drizzle-orm";

/** Daily limits that keep a self-hoster's model bill bounded. */
export function createUsageGate(
  db: () => Database,
  env: NodeJS.ProcessEnv = process.env,
  now: () => Date = () => new Date(),
): UsageGate {
  return {
    async canRun(kind) {
      // TODO(spec): content generation arrives in M5; its cap is checked there.
      if (kind !== "research") return true;
      const cap = Number(env.DAILY_RESEARCH_CAP || 10);
      const midnight = now();
      midnight.setUTCHours(0, 0, 0, 0);
      const [row] = await db()
        .select({ n: count() })
        .from(researchRuns)
        .where(gte(researchRuns.createdAt, midnight));
      return (row?.n ?? 0) < cap;
    },
  };
}
