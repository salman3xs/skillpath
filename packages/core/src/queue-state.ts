/** Keeps each user's next few days, and the research they depend on, up to date. */
import {
  type Database,
  pathItems,
  researchRuns,
  skills,
  subtopics,
  userPathSkills,
  users,
  userSkills,
  userSubtopicProgress,
  userTargets,
} from "@skillpath/db";
import { and, asc, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { type PlanInput, planQueue, type PlanSkill, QUEUE_DAYS, remaining } from "./planner";
import { startResearch, type StartDeps } from "./research";

/** The calendar day it is for the user. */
export function localDate(time: Date, timezone: string): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(time);
  try {
    return format(timezone);
  } catch {
    return format("UTC");
  }
}

const RETRY_FAILED_AFTER = 60 * 60_000;

export async function loadPlan(db: Database, userId: string, now: Date) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new Error("Unknown user");
  const today = localDate(now, user.timezone);

  const targets = await db
    .select({ id: userTargets.id })
    .from(userTargets)
    .where(
      and(
        eq(userTargets.userId, userId),
        eq(userTargets.isActive, true),
        isNotNull(userTargets.confirmedAt),
      ),
    )
    .orderBy(asc(userTargets.createdAt), asc(userTargets.id));
  const targetIds = targets.map((t) => t.id);

  const onPath = targetIds.length
    ? await db
        .select({
          targetId: userPathSkills.targetId,
          skillId: userPathSkills.skillId,
          status: userPathSkills.status,
          name: skills.name,
        })
        .from(userPathSkills)
        .innerJoin(skills, eq(skills.id, userPathSkills.skillId))
        .where(
          and(
            inArray(userPathSkills.targetId, targetIds),
            ne(userPathSkills.status, "removed"),
          ),
        )
        .orderBy(asc(userPathSkills.position))
    : [];
  const skillIds = [...new Set(onPath.map((s) => s.skillId))];

  const topics = skillIds.length
    ? await db
        .select({
          id: subtopics.id,
          skillId: subtopics.skillId,
          level: subtopics.level,
          demandShare: subtopics.demandShare,
          orderIndex: subtopics.orderIndex,
          prerequisites: subtopics.prerequisites,
        })
        .from(subtopics)
        .where(and(inArray(subtopics.skillId, skillIds), eq(subtopics.status, "active")))
    : [];
  const levels = await db.select().from(userSkills).where(eq(userSkills.userId, userId));
  const progressRows = await db
    .select()
    .from(userSubtopicProgress)
    .where(eq(userSubtopicProgress.userId, userId));

  const runs = skillIds.length
    ? await db
        .select({
          skillId: researchRuns.skillId,
          status: researchRuns.status,
          createdAt: researchRuns.createdAt,
        })
        .from(researchRuns)
        .where(inArray(researchRuns.skillId, skillIds))
        .orderBy(desc(researchRuns.createdAt))
    : [];
  const failedRecently = new Set(
    skillIds.filter((id) => {
      const latest = runs.find((r) => r.skillId === id);
      return (
        latest?.status === "failed" &&
        now.getTime() - latest.createdAt.getTime() < RETRY_FAILED_AFTER
      );
    }),
  );

  const planSkill = (skillId: string, name: string): PlanSkill => ({
    skillId,
    name,
    userLevel: levels.find((l) => l.skillId === skillId)?.level ?? null,
    subtopics: topics.filter((t) => t.skillId === skillId),
    unavailable: failedRecently.has(skillId),
  });

  const learned = progressRows.filter((p) => p.learnedAt);
  const input: PlanInput = {
    targets: targetIds.map((targetId) => ({
      targetId,
      skills: onPath
        .filter(
          (s) => s.targetId === targetId && (s.status === "queued" || s.status === "learning"),
        )
        .map((s) => planSkill(s.skillId, s.name)),
    })),
    progress: progressRows.map((p) => ({
      subtopicId: p.subtopicId,
      learned: p.learnedAt !== null,
      needsLearning: p.needsLearning,
      reviewDate: p.nextReviewAt ? localDate(p.nextReviewAt, user.timezone) : null,
    })),
    reviewable: onPath.flatMap((s) =>
      topics
        .filter((t) => t.skillId === s.skillId)
        .map((t) => ({ targetId: s.targetId, subtopicId: t.id, level: t.level })),
    ),
    today,
    learnedToday: learned.some((p) => localDate(p.learnedAt!, user.timezone) === today),
    learnedCount: learned.length,
  };
  return { user, today, input, onPath, topics };
}

/**
 * Brings the planned part of the queue up to date. What was completed stays as history, and
 * an item that is still planned keeps its id, so an open screen can still complete it.
 */
export async function rebuildQueue(
  deps: { db: Database; now?: () => Date },
  userId: string,
) {
  const now = deps.now?.() ?? new Date();
  const { input } = await loadPlan(deps.db, userId, now);
  const plan = planQueue(input);
  const keyOf = (item: { targetId: string; subtopicId: string; kind: string }) =>
    `${item.targetId}|${item.subtopicId}|${item.kind}`;

  await deps.db.transaction(async (tx) => {
    // One rebuild per user at a time.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    const planned = await tx
      .select()
      .from(pathItems)
      .where(and(eq(pathItems.userId, userId), eq(pathItems.status, "planned")));
    const unused = new Map(planned.map((row) => [keyOf(row), row]));
    for (const { date, ...item } of plan.items) {
      const row = unused.get(keyOf(item));
      const values = { ...item, userId, plannedDate: date };
      if (!row) {
        await tx.insert(pathItems).values(values);
        continue;
      }
      unused.delete(keyOf(item));
      if (row.plannedDate !== date || row.reason !== item.reason) {
        await tx.update(pathItems).set(values).where(eq(pathItems.id, row.id));
      }
    }
    const kept = new Set(unused.values());
    const stale = planned.filter((row) => kept.has(row)).map((row) => row.id);
    if (stale.length) await tx.delete(pathItems).where(inArray(pathItems.id, stale));
  });
  return plan;
}

/**
 * Starts research for the skills a learner will reach soon: the first two unfinished ones,
 * and the next one before the current skill runs out of topics. `limited` means today's
 * research limit stopped one of them.
 */
export async function researchAhead(deps: StartDeps, userId: string) {
  let limited = false;
  const now = deps.now?.() ?? new Date();
  const { user, input } = await loadPlan(deps.db, userId, now);
  const progress = new Map(input.progress.map((p) => [p.subtopicId, p]));

  for (const target of input.targets) {
    let topicsAhead = 0;
    let wanted = 0;
    for (const skill of target.skills) {
      const left = remaining(skill, progress).length;
      if (skill.subtopics.length > 0 && left === 0) continue;
      if (!skill.unavailable) {
        // Returns at once when the research is still fresh.
        const result = await startResearch(
          deps,
          { kind: "skill", id: skill.skillId },
          user.country,
        );
        limited ||= result.status === "limit";
      }
      topicsAhead += left;
      wanted++;
      if (wanted >= 2 && (topicsAhead > QUEUE_DAYS || skill.subtopics.length === 0)) break;
    }
  }
  return { limited };
}
