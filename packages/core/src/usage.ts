import { type Database, contentItems, researchRuns } from "@skillpath/db";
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
      const midnight = now();
      midnight.setUTCHours(0, 0, 0, 0);
      if (kind === "generation") {
        const cap = Number(env.DAILY_GENERATION_CAP || 20);
        const [row] = await db()
          .select({ n: count() })
          .from(contentItems)
          .where(gte(contentItems.generatedAt, midnight));
        return (row?.n ?? 0) < cap;
      }
      const cap = Number(env.DAILY_RESEARCH_CAP || 10);
      const [row] = await db()
        .select({ n: count() })
        .from(researchRuns)
        .where(gte(researchRuns.createdAt, midnight));
      return (row?.n ?? 0) < cap;
    },
  };
}
