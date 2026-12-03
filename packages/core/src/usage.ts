import { type Database, contentItems, pathItems, researchRuns } from "@skillpath/db";
import type { UsageGate } from "@skillpath/plugins";
import { count, gte, sum } from "drizzle-orm";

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
      if (kind === "coach") {
        // Replies written for one learner. Counted per item, by the day of its latest one.
        const cap = Number(env.DAILY_COACH_CAP || 50);
        const [row] = await db()
          .select({ n: sum(pathItems.coachCalls) })
          .from(pathItems)
          .where(gte(pathItems.coachedAt, midnight));
        return Number(row?.n ?? 0) < cap;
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
