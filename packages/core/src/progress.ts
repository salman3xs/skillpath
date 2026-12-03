/** Today's work, and what completing it does to the path. */
import {
  type Database,
  pathItems,
  roles,
  skills,
  subtopics,
  userPathSkills,
  userSubtopicProgress,
  userTargets,
} from "@skillpath/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireId, UserError } from "./errors";
import { pendingFollowUp } from "./extras";
import { listTargets, pathProgress, refreshPlan } from "./path";
import { remaining } from "./planner";
import { localDate, loadPlan, rebuildQueue, researchAhead } from "./queue-state";
import type { StartDeps } from "./research";

/** Days after learning on which a topic is reviewed. */
export const REVIEW_DAYS = [1, 7, 21, 60];
export const MASTERED = 0.8;
const WEAK = 0.4;
const DAY = 86_400_000;

const clamp = (value: number) => Math.min(1, Math.max(0, Math.round(value * 1000) / 1000));

/** Marks skills that have nothing left to learn as done. */
async function updateSkillStatuses(db: Database, userId: string, now: Date) {
  const { input, onPath, topics } = await loadPlan(db, userId, now);
  const progress = new Map(input.progress.map((p) => [p.subtopicId, p]));
  for (const target of input.targets) {
    for (const row of onPath.filter((s) => s.targetId === target.targetId)) {
      if (row.status === "known") continue;
      const own = topics.filter((t) => t.skillId === row.skillId);
      if (own.length === 0) continue;
      const skill = target.skills.find((s) => s.skillId === row.skillId) ?? {
        skillId: row.skillId,
        name: row.name,
        userLevel: null,
        subtopics: own,
      };
      const started = own.some((t) => progress.get(t.id)?.learned);
      const status = !started
        ? "queued"
        : remaining(skill, progress).length === 0
          ? "done"
          : "learning";
      if (status !== row.status) {
        await db
          .update(userPathSkills)
          .set({ status })
          .where(
            and(
              eq(userPathSkills.targetId, row.targetId),
              eq(userPathSkills.skillId, row.skillId),
            ),
          );
      }
    }
  }
}

/**
 * Completes a planned item that is due: a new topic is learned (one a day), or a review is
 * done. Sessions will call this from M6.
 */
export async function completeItem(deps: StartDeps, userId: string, itemId: string) {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const { today, input } = await loadPlan(db, userId, now);
  const [item] = await db
    .select()
    .from(pathItems)
    .where(and(eq(pathItems.id, requireId(itemId)), eq(pathItems.userId, userId)));
  if (!item || item.status !== "planned") {
    throw new UserError("not_found", "That lesson is no longer waiting. Refresh the page.");
  }
  if (item.plannedDate > today) {
    throw new UserError("not_ready", "That lesson is for a later day.");
  }
  if (item.kind === "new" && input.learnedToday) {
    throw new UserError("not_ready", "You have learned today's new topic. The next is tomorrow.");
  }

  const key = and(
    eq(userSubtopicProgress.userId, userId),
    eq(userSubtopicProgress.subtopicId, item.subtopicId),
  );
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(userSubtopicProgress).where(key);
    const learnedAt = before?.learnedAt ?? now;
    // A review moves to the next date, counted from the day of learning.
    const stage = item.kind === "new" ? 0 : (before?.reviewStage ?? 0) + 1;
    const days = REVIEW_DAYS[stage];
    let nextReviewAt =
      days === undefined ? null : new Date(learnedAt.getTime() + days * DAY);
    // A review done late still waits at least a day for the next.
    if (nextReviewAt && nextReviewAt.getTime() < now.getTime() + DAY) {
      nextReviewAt = new Date(now.getTime() + DAY);
    }
    const values = {
      learnedAt,
      timesSeen: (before?.timesSeen ?? 0) + 1,
      reviewStage: stage,
      lastSeenAt: now,
      nextReviewAt,
      needsLearning: false,
    };
    await tx
      .insert(userSubtopicProgress)
      .values({ userId, subtopicId: item.subtopicId, ...values })
      .onConflictDoUpdate({
        target: [userSubtopicProgress.userId, userSubtopicProgress.subtopicId],
        set: values,
      });
    await tx.update(pathItems).set({ status: "completed", completedAt: now }).where(eq(pathItems.id, item.id));
  });
  await updateSkillStatuses(db, userId, now);
  await refreshPlan(deps, userId);
}

/**
 * Applies one quiz round to a topic: +0.15 for a right answer, −0.2 for a wrong one. Used by
 * quizzes from M6.
 */
export async function recordQuizRound(
  deps: StartDeps,
  userId: string,
  subtopicId: string,
  answers: boolean[],
) {
  const { db } = deps;
  if (answers.length === 0) return;
  const now = deps.now?.() ?? new Date();
  const key = and(
    eq(userSubtopicProgress.userId, userId),
    eq(userSubtopicProgress.subtopicId, requireId(subtopicId)),
  );
  const [before] = await db.select().from(userSubtopicProgress).where(key);
  const mastery = answers.reduce(
    (value, correct) => clamp(value + (correct ? 0.15 : -0.2)),
    before?.mastery ?? 0,
  );
  const quizRounds = (before?.quizRounds ?? 0) + 1;
  const learned = Boolean(before?.learnedAt);
  const failed = answers.filter(Boolean).length * 2 < answers.length;
  const values = {
    mastery,
    quizRounds,
    lastSeenAt: now,
    // Failing a topic taken as known puts it back on the path.
    needsLearning: !learned && (failed || (before?.needsLearning ?? false)),
    // Weak after two rounds: review tomorrow.
    nextReviewAt:
      learned && quizRounds >= 2 && mastery < WEAK
        ? new Date(now.getTime() + DAY)
        : (before?.nextReviewAt ?? null),
  };
  await db
    .insert(userSubtopicProgress)
    .values({ userId, subtopicId, ...values })
    .onConflictDoUpdate({
      target: [userSubtopicProgress.userId, userSubtopicProgress.subtopicId],
      set: values,
    });
  await updateSkillStatuses(db, userId, now);
  await refreshPlan(deps, userId);
}

/** The home screen: today's items, what is next, progress, and anything waiting. */
export async function getToday(deps: StartDeps, userId: string) {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const { today, input, user } = await loadPlan(db, userId, now);

  // The queue is rebuilt on reading, so a new day or finished research shows at once.
  const { limited } = await researchAhead(deps, userId);
  const plan = await rebuildQueue(deps, userId);
  const targets = await listTargets(db, userId);
  const finished = (
    await db
      .select({ at: pathItems.completedAt, topic: subtopics.name })
      .from(pathItems)
      .innerJoin(subtopics, eq(subtopics.id, pathItems.subtopicId))
      .where(and(eq(pathItems.userId, userId), eq(pathItems.status, "completed")))
  ).filter((row) => row.at);

  // The last six days and today.
  const weekStart = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * DAY).toISOString().slice(0, 10);
  const thisWeek = finished.filter((f) => localDate(f.at!, user.timezone) >= weekStart);
  const week = {
    days: new Set(thisWeek.map((f) => localDate(f.at!, user.timezone))).size,
    goal: user.weeklyGoal,
    topics: [...new Set(thisWeek.map((f) => f.topic))],
  };

  const items = await db
    .select({
      id: pathItems.id,
      targetId: pathItems.targetId,
      date: pathItems.plannedDate,
      kind: pathItems.kind,
      level: pathItems.level,
      topic: subtopics.name,
      description: subtopics.description,
      skill: skills.name,
      role: roles.name,
    })
    .from(pathItems)
    .innerJoin(subtopics, eq(subtopics.id, pathItems.subtopicId))
    .innerJoin(skills, eq(skills.id, subtopics.skillId))
    .innerJoin(userTargets, eq(userTargets.id, pathItems.targetId))
    .innerJoin(roles, eq(roles.id, userTargets.roleId))
    .where(and(eq(pathItems.userId, userId), eq(pathItems.status, "planned")))
    .orderBy(asc(pathItems.plannedDate), asc(pathItems.kind), asc(pathItems.id));

  const waitingNames = plan.waiting.length
    ? await db
        .select({ name: skills.name })
        .from(skills)
        .where(
          inArray(
            skills.id,
            plan.waiting.map((w) => w.skillId),
          ),
        )
    : [];

  const progress = await Promise.all(
    targets
      .filter((t) => t.confirmedAt)
      .map(async (t) => ({
        targetId: t.id,
        role: t.role,
        ...(await pathProgress(db, userId, t.id)),
      })),
  );

  return {
    date: today,
    due: items.filter((i) => i.date <= today),
    upcoming: items.filter((i) => i.date > today),
    learnedToday: input.learnedToday,
    streak: countStreak(finished.map((f) => f.at!), today, user.timezone),
    week,
    followUp: await pendingFollowUp(db, userId, today, user.timezone),
    /** Skills whose topics are still being drafted. */
    preparing: [...new Set(waitingNames.map((w) => w.name))],
    /** Today's research limit is reached, so some of them wait until tomorrow. */
    researchLimited: limited,
    progress,
    targets: targets.map((t) => ({
      id: t.id,
      role: t.role,
      confirmed: t.confirmedAt !== null,
      checkDue: t.nextCheckAt !== null && t.nextCheckAt <= now,
    })),
  };
}
/**
 * Days with something finished, counted back from today. A day with nothing yet today does
 * not break the streak, and one missed day in any seven is forgiven. Forgiven days are not
 * counted.
 */
export function countStreak(finished: Date[], today: string, timezone: string): number {
  const days = new Set(finished.map((time) => localDate(time, timezone)));
  const step = (day: string, by: number) =>
    new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY).toISOString().slice(0, 10);
  let day = days.has(today) ? today : step(today, -1);
  let streak = 0;
  let sinceFreeze = 7;
  for (;;) {
    if (days.has(day)) {
      streak++;
      sinceFreeze++;
    } else {
      // A freeze only bridges to an earlier finished day.
      if (sinceFreeze < 7 || !days.has(step(day, -1))) break;
      sinceFreeze = 0;
    }
    day = step(day, -1);
  }
  return streak;
}

export type Today = Awaited<ReturnType<typeof getToday>>;
