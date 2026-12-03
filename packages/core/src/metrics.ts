/** Totals for the admin dashboard. Counts only: nothing here names a learner. */
import {
  contentItems,
  type Database,
  jdRaw,
  jobSources,
  lessonFeedback,
  pathItems,
  pushSubscriptions,
  quizQuestions,
  researchRuns,
  resumes,
  roles,
  users,
  userSubtopicProgress,
  userTargets,
} from "@skillpath/db";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  gte,
  isNotNull,
  max,
  sql,
  sum,
} from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { dailyCap, type UsageKind, usedToday } from "./usage";

const DAY = 86_400_000;

export interface DayCount {
  /** A date in UTC, as YYYY-MM-DD. */
  date: string;
  n: number;
}

export async function getMetrics(
  db: Database,
  days: number,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
) {
  // The range is whole UTC days, ending with today.
  const since = new Date(now);
  since.setUTCHours(0, 0, 0, 0);
  since.setTime(since.getTime() - (days - 1) * DAY);

  const total = async (table: PgTable, where?: SQL) => {
    const [row] = await db.select({ n: count() }).from(table).where(where);
    return row?.n ?? 0;
  };
  const people = async (table: PgTable, column: AnyPgColumn, where?: SQL) => {
    const [row] = await db
      .select({ n: countDistinct(column) })
      .from(table)
      .where(where);
    return row?.n ?? 0;
  };

  /** One number for each day of the range, with zeros for quiet days. */
  const daily = async (table: PgTable, at: AnyPgColumn, value: SQL<number>) => {
    const day = sql<string>`to_char(${at} at time zone 'UTC', 'YYYY-MM-DD')`;
    const rows = await db
      .select({ date: day, n: value })
      .from(table)
      .where(gte(at, since))
      .groupBy(sql`1`);
    const found = new Map(rows.map((r) => [r.date, Number(r.n)]));
    return Array.from({ length: days }, (_, i): DayCount => {
      const date = new Date(since.getTime() + i * DAY).toISOString().slice(0, 10);
      return { date, n: found.get(date) ?? 0 };
    });
  };

  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const older = sql`${users.createdAt} < ${weekAgo.toISOString()}`;
  const [olderTotal, olderActive] = await Promise.all([
    total(users, older),
    db
      .select({ n: countDistinct(pathItems.userId) })
      .from(pathItems)
      .innerJoin(users, eq(users.id, pathItems.userId))
      .where(and(older, gte(pathItems.completedAt, weekAgo)))
      .then(([row]) => row?.n ?? 0),
  ]);

  const [quiz] = await db
    .select({
      answered: sum(quizQuestions.timesAnswered),
      correct: sum(quizQuestions.timesCorrect),
    })
    .from(quizQuestions);

  const usage = await Promise.all(
    (["generation", "research", "coach"] as UsageKind[]).map(async (kind) => ({
      kind,
      used: await usedToday(db, kind, now),
      cap: dailyCap(kind, env),
    })),
  );

  const [lastPosting] = await db.select({ at: max(jdRaw.fetchedAt) }).from(jdRaw);
  const completed = gte(pathItems.completedAt, since);
  const researched = gte(researchRuns.createdAt, since);

  return {
    days,
    users: {
      total: await total(users),
      new: await total(users, gte(users.createdAt, since)),
      active: await people(pathItems, pathItems.userId, completed),
      /** Of those who joined over a week ago, how many finished something this week. */
      returning: { active: olderActive, of: olderTotal },
    },
    /** How far all accounts have got, in order. */
    funnel: [
      { step: "Signed up", n: await total(users) },
      { step: "Chose a target role", n: await people(userTargets, userTargets.userId) },
      {
        step: "Confirmed a path",
        n: await people(userTargets, userTargets.userId, isNotNull(userTargets.confirmedAt)),
      },
      {
        step: "Learned a first topic",
        n: await people(
          userSubtopicProgress,
          userSubtopicProgress.userId,
          isNotNull(userSubtopicProgress.learnedAt),
        ),
      },
      {
        step: "Active in the last 7 days",
        n: await people(pathItems, pathItems.userId, gte(pathItems.completedAt, weekAgo)),
      },
    ],
    resumesRead: await people(resumes, resumes.userId, eq(resumes.status, "parsed")),
    activeByDay: await daily(
      pathItems,
      pathItems.completedAt,
      sql<number>`count(distinct ${pathItems.userId})`,
    ),
    signupsByDay: await daily(users, users.createdAt, sql<number>`count(*)`),
    learning: {
      topics: await total(pathItems, and(completed, eq(pathItems.kind, "new"))),
      reviews: await total(pathItems, and(completed, eq(pathItems.kind, "review"))),
      tried: await total(pathItems, and(completed, eq(pathItems.tried, true))),
      /** All time. */
      quiz: { correct: Number(quiz?.correct ?? 0), answered: Number(quiz?.answered ?? 0) },
    },
    lessons: {
      written: await total(contentItems, gte(contentItems.generatedAt, since)),
      live: await total(contentItems, eq(contentItems.status, "live")),
      failed: await total(contentItems, eq(contentItems.status, "draft")),
      rewritten: await total(
        contentItems,
        and(
          gte(contentItems.generatedAt, since),
          sql`${contentItems.checks}->>'rewritten' = 'true'`,
        ),
      ),
      helpful: await total(
        lessonFeedback,
        and(gte(lessonFeedback.createdAt, since), eq(lessonFeedback.helpful, true)),
      ),
      rated: await total(
        lessonFeedback,
        and(gte(lessonFeedback.createdAt, since), isNotNull(lessonFeedback.helpful)),
      ),
      reports: await total(lessonFeedback, gte(lessonFeedback.reportedAt, since)),
    },
    usage,
    research: {
      done: await total(researchRuns, and(researched, eq(researchRuns.status, "done"))),
      failed: await total(researchRuns, and(researched, eq(researchRuns.status, "failed"))),
      /** Finished without enough job posts, so the list was drafted by the model. */
      thin: await total(
        researchRuns,
        and(researched, eq(researchRuns.status, "done"), eq(researchRuns.jdsRelevant, 0)),
      ),
    },
    jobs: {
      postings: await total(jdRaw),
      lastFetchedAt: lastPosting?.at ?? null,
      companies: await total(jobSources, eq(jobSources.active, true)),
      failing: await total(
        jobSources,
        and(eq(jobSources.active, true), gt(jobSources.failureCount, 0)),
      ),
    },
    reminders: {
      web: await people(
        pushSubscriptions,
        pushSubscriptions.userId,
        eq(pushSubscriptions.platform, "web"),
      ),
      android: await people(
        pushSubscriptions,
        pushSubscriptions.userId,
        eq(pushSubscriptions.platform, "android"),
      ),
    },
    topRoles: await db
      .select({ name: roles.name, n: countDistinct(userTargets.userId) })
      .from(userTargets)
      .innerJoin(roles, eq(roles.id, userTargets.roleId))
      .groupBy(roles.id, roles.name)
      .orderBy(desc(countDistinct(userTargets.userId)), roles.name)
      .limit(8),
  };
}

export type Metrics = Awaited<ReturnType<typeof getMetrics>>;
