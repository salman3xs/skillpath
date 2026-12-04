/**
 * The quarterly check: has the market for a role changed? The user sees the differences and
 * decides; the path never changes without approval.
 */
import {
  pathChecks,
  researchRuns,
  roleSkillSnapshots,
  skills,
  userPathSkills,
  users,
  userSkills,
  userTargets,
} from "@skillpath/db";
import { isUnderWay, levelRank, type Level, TOP_SKILLS } from "@skillpath/research";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { requireId, UserError } from "./errors";
import { loadTarget, nextCheck, type PathStatus, refreshPlan } from "./path";
import { startResearch, type StartDeps } from "./research";

/** A skill counts as rising when its weight grows by at least this much. */
export const RISING_BY = 0.15;

export interface Weighted {
  skillId: string;
  weight: number;
}

export type Change =
  | { type: "new"; skillId: string; weight: number }
  | { type: "rising"; skillId: string; from: number; weight: number }
  | { type: "dropped"; skillId: string; from: number };

export function compareMarket(
  baseline: Weighted[],
  current: Weighted[],
  path: { skillId: string; status: PathStatus }[],
): Change[] {
  const top = [...current].sort((a, b) => b.weight - a.weight).slice(0, TOP_SKILLS);
  const before = new Map(baseline.map((s) => [s.skillId, s.weight]));
  const changes: Change[] = [];
  for (const skill of top) {
    const mine = path.find((p) => p.skillId === skill.skillId);
    const from = before.get(skill.skillId);
    if (!mine) {
      // A skill that was already recommended and the user left out is not new.
      if (from === undefined) changes.push({ type: "new", ...skill });
    } else if (
      (mine.status === "queued" || mine.status === "learning") &&
      from !== undefined &&
      // Rounding keeps exactly 0.15 from being missed.
      Math.round((skill.weight - from) * 1000) >= RISING_BY * 1000
    ) {
      changes.push({ type: "rising", ...skill, from });
    }
  }
  for (const mine of path) {
    const from = before.get(mine.skillId);
    if (
      (mine.status === "queued" || mine.status === "learning") &&
      from !== undefined &&
      !top.some((s) => s.skillId === mine.skillId)
    ) {
      changes.push({ type: "dropped", skillId: mine.skillId, from });
    }
  }
  return changes;
}

/** Starts a check against the role's research, which is done once and does not expire. */
export async function startCheck(deps: StartDeps, userId: string, targetId: string) {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const { target, role } = await loadTarget(db, userId, targetId);
  if (!target.confirmedAt) {
    throw new UserError("not_ready", "Confirm your path first.");
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  const research = await startResearch(deps, { kind: "role", id: role.id }, user!.country);
  if (research.status === "limit") {
    throw new UserError("rate_limited", "Today's research limit is reached. Try again tomorrow.");
  }
  let runId = research.status === "pending" ? research.runId : null;
  if (!runId) {
    const [done] = await db
      .select({ id: researchRuns.id })
      .from(researchRuns)
      .where(and(eq(researchRuns.roleId, role.id), eq(researchRuns.status, "done")))
      .orderBy(desc(researchRuns.createdAt))
      .limit(1);
    runId = done?.id ?? null;
  }

  // An unanswered check is reused rather than piling up.
  const [open] = await db
    .select()
    .from(pathChecks)
    .where(and(eq(pathChecks.targetId, target.id), isNull(pathChecks.decisions)));
  if (open) {
    await db
      .update(pathChecks)
      .set({ researchRunId: runId, changes: null, checkedAt: null })
      .where(eq(pathChecks.id, open.id));
    return { id: open.id };
  }
  const [created] = await db
    .insert(pathChecks)
    .values({ targetId: target.id, researchRunId: runId, promptedAt: now })
    .returning({ id: pathChecks.id });
  return { id: created!.id };
}

async function loadCheck(deps: StartDeps, userId: string, checkId: string) {
  const [row] = await deps.db
    .select({ check: pathChecks, target: userTargets })
    .from(pathChecks)
    .innerJoin(userTargets, eq(userTargets.id, pathChecks.targetId))
    .where(and(eq(pathChecks.id, requireId(checkId)), eq(userTargets.userId, userId)));
  if (!row) throw new UserError("not_found", "That check does not exist.");
  return row;
}

async function finish(
  deps: StartDeps,
  check: typeof pathChecks.$inferSelect,
  decisions: Record<string, "accept" | "ignore">,
) {
  const now = deps.now?.() ?? new Date();
  await deps.db.update(pathChecks).set({ decisions }).where(eq(pathChecks.id, check.id));
  // The next check compares against what the user has now seen.
  await deps.db
    .update(userTargets)
    .set({ nextCheckAt: nextCheck(now), researchRunId: check.researchRunId })
    .where(eq(userTargets.id, check.targetId));
}

export async function getCheck(deps: StartDeps, userId: string, checkId: string) {
  const { db } = deps;
  const { check, target } = await loadCheck(deps, userId, checkId);
  const base = { id: check.id, targetId: target.id, decided: check.decisions !== null };

  let changes = check.changes as Change[] | null;
  if (!changes) {
    const [run] = check.researchRunId
      ? await db.select().from(researchRuns).where(eq(researchRuns.id, check.researchRunId))
      : [];
    if (!run || (run.status !== "done" && !isUnderWay(run, deps.now?.()))) {
      return { ...base, state: "failed" as const, stage: null, changes: [] };
    }
    if (run.status !== "done") {
      return {
        ...base,
        state: "researching" as const,
        stage: run.stage ?? "Waiting to start",
        changes: [],
      };
    }
    const snapshot = async (runId: string | null) =>
      runId
        ? db
            .select({ skillId: roleSkillSnapshots.skillId, weight: roleSkillSnapshots.weight })
            .from(roleSkillSnapshots)
            .where(eq(roleSkillSnapshots.researchRunId, runId))
        : [];
    const path = await db
      .select({ skillId: userPathSkills.skillId, status: userPathSkills.status })
      .from(userPathSkills)
      .where(eq(userPathSkills.targetId, target.id));
    changes = compareMarket(
      await snapshot(target.researchRunId),
      await snapshot(run.id),
      path,
    );
    await db
      .update(pathChecks)
      .set({ changes, checkedAt: deps.now?.() ?? new Date() })
      .where(eq(pathChecks.id, check.id));
    // With nothing to decide, the check is complete.
    if (changes.length === 0) {
      await finish(deps, check, {});
      return { ...base, decided: true, state: "ready" as const, stage: null, changes: [] };
    }
  }

  const names = changes.length
    ? await db
        .select({ id: skills.id, name: skills.name })
        .from(skills)
        .where(
          inArray(
            skills.id,
            changes.map((c) => c.skillId),
          ),
        )
    : [];
  return {
    ...base,
    state: "ready" as const,
    stage: null,
    changes: changes.map((c) => ({
      ...c,
      name: names.find((n) => n.id === c.skillId)?.name ?? "A skill",
    })),
  };
}
export type CheckView = Awaited<ReturnType<typeof getCheck>>;

/**
 * Applies the accepted changes: a new skill joins the end of the path, a rising one moves to
 * the front of what is waiting, and a dropped one is removed. Progress is kept.
 */
export async function decideCheck(
  deps: StartDeps,
  userId: string,
  checkId: string,
  accept: string[],
) {
  const { db } = deps;
  const view = await getCheck(deps, userId, checkId);
  if (view.state !== "ready") throw new UserError("not_ready", "The check is still running.");
  if (view.decided) throw new UserError("invalid_request", "This check was already answered.");
  const { check } = await loadCheck(deps, userId, checkId);
  const accepted = view.changes.filter((c) => accept.includes(c.skillId));

  const held = await db.select().from(userSkills).where(eq(userSkills.userId, userId));
  const required = check.researchRunId
    ? await db
        .select()
        .from(roleSkillSnapshots)
        .where(eq(roleSkillSnapshots.researchRunId, check.researchRunId))
    : [];

  await db.transaction(async (tx) => {
    const path = await tx
      .select()
      .from(userPathSkills)
      .where(eq(userPathSkills.targetId, check.targetId))
      .orderBy(asc(userPathSkills.position));
    let order = path.map((p) => ({ skillId: p.skillId, status: p.status as PathStatus }));

    for (const change of accepted) {
      if (change.type === "dropped") {
        order = order.map((s) =>
          s.skillId === change.skillId ? { ...s, status: "removed" as const } : s,
        );
      } else if (change.type === "new") {
        const level = held.find((h) => h.skillId === change.skillId)?.level;
        const need = required.find((r) => r.skillId === change.skillId)?.requiredLevel as
          | Level
          | undefined;
        const known = level && need && levelRank(level) >= levelRank(need);
        order.push({ skillId: change.skillId, status: known ? "known" : "queued" });
      }
    }
    // Rising skills go ahead of the others still waiting, strongest first, after any
    // skill already being learned.
    const rising = accepted
      .filter((c) => c.type === "rising")
      .sort((a, b) => (b.type === "rising" ? b.weight : 0) - (a.type === "rising" ? a.weight : 0))
      .map((c) => c.skillId);
    const moved = rising.flatMap((id) => order.filter((s) => s.skillId === id));
    const rest = order.filter((s) => !rising.includes(s.skillId));
    const front = rest.findIndex((s) => s.status === "queued");
    rest.splice(front < 0 ? rest.length : front, 0, ...moved);
    rest.sort((a, b) => Number(a.status === "removed") - Number(b.status === "removed"));

    for (const [position, item] of rest.entries()) {
      await tx
        .insert(userPathSkills)
        .values({ targetId: check.targetId, ...item, position, origin: "recommended" })
        .onConflictDoUpdate({
          target: [userPathSkills.targetId, userPathSkills.skillId],
          set: { position, status: item.status },
        });
    }
  });

  await finish(
    deps,
    check,
    Object.fromEntries(
      view.changes.map((c) => [c.skillId, accept.includes(c.skillId) ? "accept" : "ignore"]),
    ),
  );
  await refreshPlan(deps, userId);
}
