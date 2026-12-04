import { type Database, contentItems, pathItems, researchRuns } from "@skillpath/db";
import type { UsageGate } from "@skillpath/plugins";
import { and, count, gte, ne, sql, sum } from "drizzle-orm";

export type UsageKind = Parameters<UsageGate["canRun"]>[0];

/** The most of each kind a day allows. */
export function dailyCap(kind: UsageKind, env: NodeJS.ProcessEnv = process.env): number {
  if (kind === "generation") return Number(env.DAILY_GENERATION_CAP || 20);
  if (kind === "coach") return Number(env.DAILY_COACH_CAP || 50);
  return Number(env.DAILY_RESEARCH_CAP || 10);
}

/** How much of each kind was used since midnight UTC. */
export async function usedToday(db: Database, kind: UsageKind, now: Date): Promise<number> {
  const midnight = new Date(now);
  midnight.setUTCHours(0, 0, 0, 0);
  if (kind === "generation") {
    const [row] = await db
      .select({ n: count() })
      .from(contentItems)
      // Imported lessons cost nothing here.
      .where(and(gte(contentItems.generatedAt, midnight), ne(contentItems.generatedBy, "seed")));
    return row?.n ?? 0;
  }
  if (kind === "coach") {
    // Replies written for one learner. Counted per item, by the day of its latest one.
    const [row] = await db
      .select({ n: sum(pathItems.coachCalls) })
      .from(pathItems)
      .where(gte(pathItems.coachedAt, midnight));
    return Number(row?.n ?? 0);
  }
  const [row] = await db
    .select({ n: count() })
    .from(researchRuns)
    .where(
      and(
        gte(researchRuns.createdAt, midnight),
        sql`${researchRuns.stage} is distinct from 'seed'`,
      ),
    );
  return row?.n ?? 0;
}

/** Daily limits that keep a self-hoster's model bill bounded. */
export function createUsageGate(
  db: () => Database,
  env: NodeJS.ProcessEnv = process.env,
  now: () => Date = () => new Date(),
): UsageGate {
  return {
    async canRun(kind) {
      return (await usedToday(db(), kind, now())) < dailyCap(kind, env);
    },
  };
}
