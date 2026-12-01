/**
 * Decides what a person learns on which day. Plain code with no model and no clock, so the
 * same input always gives the same plan.
 */
import { type Level, levelRank } from "@skillpath/research";

export const QUEUE_DAYS = 5;

export interface PlanSubtopic {
  id: string;
  level: Level;
  demandShare: number;
  orderIndex: number;
  prerequisites: string[];
}

export interface PlanSkill {
  skillId: string;
  name: string;
  /** The level the user already holds, if any. */
  userLevel: Level | null;
  /** Active subtopics. Empty until the skill has been researched. */
  subtopics: PlanSubtopic[];
  /** Research failed recently, so the next skill is taken meanwhile. */
  unavailable?: boolean;
}

export interface PlanTarget {
  targetId: string;
  /** Skills still to learn, in the user's order. */
  skills: PlanSkill[];
}

export interface PlanProgress {
  subtopicId: string;
  learned: boolean;
  needsLearning: boolean;
  /** The day the next review is due. */
  reviewDate: string | null;
}

export interface PlanItem {
  date: string;
  targetId: string;
  subtopicId: string;
  level: Level;
  kind: "new" | "review";
  reason: string;
}

export interface PlanInput {
  targets: PlanTarget[];
  progress: PlanProgress[];
  /** Subtopics of every skill on a path, including finished ones: these can be reviewed. */
  reviewable: { targetId: string; subtopicId: string; level: Level }[];
  today: string;
  /** A new topic was already learned today. */
  learnedToday: boolean;
  /** How many topics have been learned, which decides whose turn it is between targets. */
  learnedCount: number;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Topics below the user's level are taken as known unless a quiz showed otherwise. */
export function isAssumedKnown(
  subtopic: { id: string; level: Level },
  userLevel: Level | null,
  progress: Map<string, PlanProgress>,
): boolean {
  return (
    userLevel !== null &&
    levelRank(subtopic.level) < levelRank(userLevel) &&
    !progress.get(subtopic.id)?.needsLearning
  );
}

/** The topics of a skill still to be learned, best first. */
export function remaining(
  skill: PlanSkill,
  progress: Map<string, PlanProgress>,
  planned: Set<string> = new Set(),
): PlanSubtopic[] {
  const done = (s: PlanSubtopic) =>
    planned.has(s.id) ||
    progress.get(s.id)?.learned === true ||
    isAssumedKnown(s, skill.userLevel, progress);
  const open = skill.subtopics.filter((s) => !done(s));
  const openIds = new Set(open.map((s) => s.id));
  return open.sort(
    (a, b) =>
      // Ready ones (no open prerequisite) first, then level, demand and drafted order.
      Number(a.prerequisites.some((p) => openIds.has(p))) -
        Number(b.prerequisites.some((p) => openIds.has(p))) ||
      levelRank(a.level) - levelRank(b.level) ||
      b.demandShare - a.demandShare ||
      a.orderIndex - b.orderIndex ||
      a.id.localeCompare(b.id),
  );
}

export function planQueue(input: PlanInput) {
  const progress = new Map(input.progress.map((p) => [p.subtopicId, p]));
  const planned = new Set<string>();
  const waiting = new Map<string, { targetId: string; skillId: string }>();
  const items: PlanItem[] = [];

  const nextFor = (target: PlanTarget) => {
    for (const skill of target.skills) {
      if (skill.subtopics.length === 0) {
        if (skill.unavailable) continue;
        // The user's order is kept: wait for this skill rather than jump ahead.
        waiting.set(`${target.targetId}:${skill.skillId}`, {
          targetId: target.targetId,
          skillId: skill.skillId,
        });
        return null;
      }
      const [subtopic] = remaining(skill, progress, planned);
      if (subtopic) return { skill, subtopic };
    }
    return null;
  };

  // One new topic a day, taking turns between targets.
  let turn = input.learnedCount;
  for (let day = input.learnedToday ? 1 : 0; day < QUEUE_DAYS; day++) {
    for (let offset = 0; offset < input.targets.length; offset++) {
      const target = input.targets[(turn + offset) % input.targets.length]!;
      const next = nextFor(target);
      if (!next) continue;
      planned.add(next.subtopic.id);
      items.push({
        date: addDays(input.today, day),
        targetId: target.targetId,
        subtopicId: next.subtopic.id,
        level: next.subtopic.level,
        kind: "new",
        reason: `Next in ${next.skill.name}`,
      });
      turn++;
      break;
    }
  }

  const last = addDays(input.today, QUEUE_DAYS - 1);
  const reviewed = new Set<string>();
  for (const entry of input.reviewable) {
    const state = progress.get(entry.subtopicId);
    if (!state?.reviewDate || state.reviewDate > last || reviewed.has(entry.subtopicId)) continue;
    reviewed.add(entry.subtopicId);
    items.push({
      date: state.reviewDate < input.today ? input.today : state.reviewDate,
      targetId: entry.targetId,
      subtopicId: entry.subtopicId,
      level: entry.level,
      kind: "review",
      reason: "Time to review",
    });
  }
  items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.kind.localeCompare(b.kind) ||
      a.subtopicId.localeCompare(b.subtopicId),
  );
  return { items, waiting: [...waiting.values()] };
}
