/** A user's target roles and the skill path for each: recommended, then edited and confirmed. */
import {
  type Database,
  researchRuns,
  roles,
  roleSkills,
  skills,
  subtopics,
  userPathSkills,
  users,
  userSkills,
  userSubtopicProgress,
  userTargets,
} from "@skillpath/db";
import { groupBy, isUnderWay, levelRank } from "@skillpath/research";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { requireId, UserError } from "./errors";
import { rebuildQueue, researchAhead } from "./queue-state";
import { startResearch, type StartDeps } from "./research";
import { requireConfirmedResume, resumeState } from "./resume";

export const CHECK_AFTER_DAYS = 90;
export const MAX_TARGETS = 3;
export const MAX_PATH_SKILLS = 40;

export type PathStatus = "queued" | "learning" | "done" | "known" | "removed";

export async function loadTarget(db: Database, userId: string, targetId: string) {
  const [row] = await db
    .select({ target: userTargets, role: roles })
    .from(userTargets)
    .innerJoin(roles, eq(roles.id, userTargets.roleId))
    .where(and(eq(userTargets.id, requireId(targetId)), eq(userTargets.userId, userId)));
  if (!row || !row.target.isActive) {
    throw new UserError("not_found", "That role is not on your list.");
  }
  return row;
}

export async function listTargets(db: Database, userId: string) {
  return db
    .select({
      id: userTargets.id,
      roleId: userTargets.roleId,
      role: roles.name,
      confirmedAt: userTargets.confirmedAt,
      nextCheckAt: userTargets.nextCheckAt,
    })
    .from(userTargets)
    .innerJoin(roles, eq(roles.id, userTargets.roleId))
    .where(and(eq(userTargets.userId, userId), eq(userTargets.isActive, true)))
    .orderBy(asc(userTargets.createdAt));
}

async function countryOf(db: Database, userId: string) {
  const [user] = await db.select({ country: users.country }).from(users).where(eq(users.id, userId));
  return user?.country ?? "IN";
}

/** Chooses a role. A confirmed resume is required, and research starts if it is not recent. */
export async function createTarget(deps: StartDeps, userId: string, roleId: string) {
  const { db } = deps;
  await requireConfirmedResume(db, userId);
  const [role] = await db.select().from(roles).where(eq(roles.id, requireId(roleId)));
  if (!role || role.status === "hidden" || role.status === "merged") {
    throw new UserError("not_found", "That role does not exist.");
  }
  const current = await listTargets(db, userId);
  if (!current.some((t) => t.roleId === role.id) && current.length >= MAX_TARGETS) {
    throw new UserError("invalid_request", `Remove a role first. You can have ${MAX_TARGETS}.`);
  }
  const [target] = await db
    .insert(userTargets)
    .values({ userId, roleId: role.id, createdAt: deps.now?.() })
    .onConflictDoUpdate({
      target: [userTargets.userId, userTargets.roleId],
      set: { isActive: true },
    })
    .returning();
  const research = await startResearch(
    deps,
    { kind: "role", id: role.id },
    await countryOf(db, userId),
  );
  return { id: target!.id, research: research.status };
}

/** Tries the role research again after a failure or the daily limit. */
export async function retryRoleResearch(deps: StartDeps, userId: string, targetId: string) {
  const { target } = await loadTarget(deps.db, userId, targetId);
  const result = await startResearch(
    deps,
    { kind: "role", id: target.roleId },
    await countryOf(deps.db, userId),
  );
  if (result.status === "limit") {
    throw new UserError("rate_limited", "Today's research limit is reached. Try again tomorrow.");
  }
}

async function latestRun(db: Database, roleId: string) {
  const runs = await db
    .select()
    .from(researchRuns)
    .where(eq(researchRuns.roleId, roleId))
    .orderBy(desc(researchRuns.createdAt));
  return { latest: runs[0] ?? null, done: runs.find((r) => r.status === "done") ?? null };
}

/**
 * Fills an unconfirmed path from the current recommendation. Skills already held at the
 * needed level start as known. A confirmed path is never changed here.
 */
async function ensureDraft(
  db: Database,
  userId: string,
  target: typeof userTargets.$inferSelect,
  now: Date,
) {
  if (target.confirmedAt) return;
  const { latest, done } = await latestRun(db, target.roleId);
  if (!done || isUnderWay(latest, now) || target.researchRunId === done.id) return;

  const recommended = await db
    .select()
    .from(roleSkills)
    .where(eq(roleSkills.roleId, target.roleId))
    .orderBy(asc(roleSkills.position));
  const held = await db.select().from(userSkills).where(eq(userSkills.userId, userId));
  await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(userPathSkills)
      .where(eq(userPathSkills.targetId, target.id))
      .orderBy(asc(userPathSkills.position));
    // What the user added to an earlier draft stays, after the recommendation.
    const own = existing.filter(
      (s) => s.origin === "user" && !recommended.some((r) => r.skillId === s.skillId),
    );
    await tx.delete(userPathSkills).where(eq(userPathSkills.targetId, target.id));
    const rows = [
      ...recommended.map((r) => {
        const level = held.find((h) => h.skillId === r.skillId)?.level;
        const known = level !== undefined && levelRank(level) >= levelRank(r.requiredLevel);
        return {
          skillId: r.skillId,
          origin: "recommended" as const,
          status: known ? ("known" as const) : ("queued" as const),
        };
      }),
      ...own.map((s) => ({ skillId: s.skillId, origin: s.origin, status: s.status })),
    ];
    if (rows.length) {
      await tx
        .insert(userPathSkills)
        .values(rows.map((row, position) => ({ ...row, position, targetId: target.id })));
    }
    await tx
      .update(userTargets)
      .set({ researchRunId: done.id })
      .where(eq(userTargets.id, target.id));
  });
}

/** Everything the path screen shows. */
export async function getTargetView(
  db: Database,
  userId: string,
  targetId: string,
  now = new Date(),
) {
  const first = await loadTarget(db, userId, targetId);
  await ensureDraft(db, userId, first.target, now);
  const { target, role } = await loadTarget(db, userId, targetId);
  const { latest, done } = await latestRun(db, role.id);
  const underWay = isUnderWay(latest, now);

  const path = await db
    .select({ row: userPathSkills, name: skills.name, skillStatus: skills.status })
    .from(userPathSkills)
    .innerJoin(skills, eq(skills.id, userPathSkills.skillId))
    .where(eq(userPathSkills.targetId, target.id))
    .orderBy(asc(userPathSkills.position));
  const recommended = await db.select().from(roleSkills).where(eq(roleSkills.roleId, role.id));
  const held = await db.select().from(userSkills).where(eq(userSkills.userId, userId));
  const topicRows = path.length
    ? await db
        .select({
          id: subtopics.id,
          skillId: subtopics.skillId,
          name: subtopics.name,
          level: subtopics.level,
        })
        .from(subtopics)
        .where(
          and(
            inArray(
              subtopics.skillId,
              path.map((p) => p.row.skillId),
            ),
            eq(subtopics.status, "active"),
          ),
        )
        .orderBy(asc(subtopics.orderIndex))
    : [];
  const learnedIds = new Set(
    topicRows.length
      ? (
          await db
            .select({ id: userSubtopicProgress.subtopicId })
            .from(userSubtopicProgress)
            .where(
              and(
                eq(userSubtopicProgress.userId, userId),
                isNotNull(userSubtopicProgress.learnedAt),
                inArray(
                  userSubtopicProgress.subtopicId,
                  topicRows.map((t) => t.id),
                ),
              ),
            )
        ).map((r) => r.id)
      : [],
  );
  // The statistics shown come from the latest finished research.
  const relevantPosts = done?.jdsRelevant ?? 0;

  const state: "researching" | "failed" | "ready" =
    path.length > 0 ? "ready" : underWay ? "researching" : "failed";
  return {
    id: target.id,
    roleId: role.id,
    role: role.name,
    state,
    stage: underWay ? (latest!.stage ?? "Waiting to start") : null,
    error:
      state === "failed"
        ? (latest?.error ?? "The research has not run yet. Try starting it again.")
        : null,
    researchRunId: latest?.id ?? null,
    confirmed: target.confirmedAt !== null,
    nextCheckAt: target.nextCheckAt?.toISOString() ?? null,
    evidence: recommended.some((r) => r.evidence === "jd")
      ? ("jd" as const)
      : ("model" as const),
    relevantPosts,
    skills: path.map(({ row, name }) => {
      const advice = recommended.find((r) => r.skillId === row.skillId);
      const share =
        advice?.evidence === "jd" && relevantPosts > 0
          ? Math.min(1, advice.jdCount / relevantPosts)
          : null;
      return {
        skillId: row.skillId,
        name,
        status: row.status,
        origin: row.origin,
        share,
        reason: advice?.reason ?? null,
        requiredLevel: advice?.requiredLevel ?? null,
        userLevel: held.find((h) => h.skillId === row.skillId)?.level ?? null,
        topics: topicRows.filter((t) => t.skillId === row.skillId).length,
        subtopics: topicRows
          .filter((t) => t.skillId === row.skillId)
          .map((t) => ({ name: t.name, level: t.level, learned: learnedIds.has(t.id) })),
      };
    }),
  };
}
export type TargetView = Awaited<ReturnType<typeof getTargetView>>;

/** After any change to a confirmed path: plan again and research what is now coming up. */
export async function refreshPlan(deps: StartDeps, userId: string) {
  await researchAhead(deps, userId);
  return rebuildQueue(deps, userId);
}

/**
 * Saves the user's order and choices. Progress is kept: a skill being learned or finished
 * stays so, and one left out of the list is marked removed.
 */
export async function savePath(
  deps: StartDeps,
  userId: string,
  targetId: string,
  list: { skillId: string; status: "queued" | "known" | "removed" }[],
) {
  const { db } = deps;
  const { target } = await loadTarget(db, userId, targetId);
  if (list.length > MAX_PATH_SKILLS) {
    throw new UserError("invalid_request", `A path holds at most ${MAX_PATH_SKILLS} skills.`);
  }
  const ids = list.map((s) => requireId(s.skillId));
  if (new Set(ids).size !== ids.length) {
    throw new UserError("invalid_request", "A skill appears twice.");
  }
  if (ids.length) {
    const found = await db.select({ id: skills.id }).from(skills).where(inArray(skills.id, ids));
    if (found.length !== ids.length) {
      throw new UserError("invalid_request", "One of those skills does not exist.");
    }
  }

  await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(userPathSkills)
      .where(eq(userPathSkills.targetId, target.id))
      .orderBy(asc(userPathSkills.position));
    const left = existing.filter((e) => !ids.includes(e.skillId));
    const ordered = [
      ...list,
      ...left.map((e) => ({ skillId: e.skillId, status: "removed" as const })),
    ];
    for (const [position, item] of ordered.entries()) {
      const before = existing.find((e) => e.skillId === item.skillId);
      const keepsProgress =
        item.status === "queued" && (before?.status === "learning" || before?.status === "done");
      const status = keepsProgress ? before!.status : item.status;
      await tx
        .insert(userPathSkills)
        .values({ targetId: target.id, skillId: item.skillId, position, status, origin: "user" })
        .onConflictDoUpdate({
          target: [userPathSkills.targetId, userPathSkills.skillId],
          set: { position, status },
        });
    }
  });
  if (target.confirmedAt) await refreshPlan(deps, userId);
}

export type PathEdit =
  | { type: "move"; skillId: string; by: -1 | 1 }
  | { type: "status"; skillId: string; status: "queued" | "known" | "removed" }
  | { type: "add"; skillId: string };

/** One change from the path screen. Removed skills are listed last and skipped when moving. */
export async function editPath(
  deps: StartDeps,
  userId: string,
  targetId: string,
  edit: PathEdit,
) {
  const view = await getTargetView(deps.db, userId, targetId, deps.now?.());
  if (view.state !== "ready") {
    throw new UserError("not_ready", "The recommended skills are not ready yet.");
  }
  const list = view.skills.map((s) => ({
    skillId: s.skillId,
    status: (s.status === "learning" || s.status === "done" ? "queued" : s.status) as
      | "queued"
      | "known"
      | "removed",
  }));
  const at = list.findIndex((s) => s.skillId === edit.skillId);

  if (edit.type === "add") {
    if (at < 0) list.push({ skillId: edit.skillId, status: "queued" });
    else if (list[at]!.status === "removed") list[at]!.status = "queued";
  } else if (at < 0) {
    throw new UserError("not_found", "That skill is not on this path.");
  } else if (edit.type === "status") {
    list[at]!.status = edit.status;
  } else {
    let other = at + edit.by;
    while (list[other]?.status === "removed") other += edit.by;
    if (list[other]) [list[at], list[other]] = [list[other]!, list[at]!];
  }
  list.sort((a, b) => Number(a.status === "removed") - Number(b.status === "removed"));
  await savePath(deps, userId, targetId, list);
}

export const nextCheck = (from: Date) =>
  new Date(from.getTime() + CHECK_AFTER_DAYS * 86_400_000);

/** Nothing is planned until the user confirms. */
export async function confirmTarget(deps: StartDeps, userId: string, targetId: string) {
  const { db } = deps;
  await requireConfirmedResume(db, userId);
  const view = await getTargetView(db, userId, targetId, deps.now?.());
  if (view.state !== "ready") {
    throw new UserError("not_ready", "The recommended skills are not ready yet.");
  }
  if (!view.skills.some((s) => s.status === "queued" || s.status === "learning")) {
    throw new UserError("invalid_request", "Keep at least one skill to learn.");
  }
  const now = deps.now?.() ?? new Date();
  await db
    .update(userTargets)
    .set({
      confirmedAt: now,
      nextCheckAt: nextCheck(now),
    })
    .where(and(eq(userTargets.id, view.id), eq(userTargets.userId, userId)));
  await refreshPlan(deps, userId);
}

export async function removeTarget(deps: StartDeps, userId: string, targetId: string) {
  const { target } = await loadTarget(deps.db, userId, targetId);
  await deps.db
    .update(userTargets)
    .set({ isActive: false })
    .where(eq(userTargets.id, target.id));
  await refreshPlan(deps, userId);
}

/** Roles to offer: those the resume reading proposed, and researched roles sharing skills. */
export async function suggestRoles(db: Database, userId: string) {
  const { parsed } = await resumeState(db, userId);
  const chosen = new Set((await listTargets(db, userId)).map((t) => t.role.toLowerCase()));
  const shared = await db
    .select({ id: roles.id, name: roles.name, weight: roleSkills.weight })
    .from(userSkills)
    .innerJoin(roleSkills, eq(roleSkills.skillId, userSkills.skillId))
    .innerJoin(roles, eq(roles.id, roleSkills.roleId))
    .where(and(eq(userSkills.userId, userId), eq(roles.status, "active")));
  const overlap = [...groupBy(shared, (s) => s.id).values()]
    .map((rows) => ({ name: rows[0]!.name, score: rows.reduce((n, r) => n + r.weight, 0) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((r) => r.name);
  const names = [...(parsed?.suggestedRoles ?? []), ...overlap.slice(0, 3)];
  const unique = new Map(names.map((n) => [n.toLowerCase(), n]));
  return [...unique].filter(([key]) => !chosen.has(key)).map(([, name]) => name).slice(0, 6);
}

/** Learned topics out of all current topics, for one path. */
export async function pathProgress(db: Database, userId: string, targetId: string) {
  const rows = await db
    .select({ id: subtopics.id, learnedAt: userSubtopicProgress.learnedAt })
    .from(userPathSkills)
    .innerJoin(
      subtopics,
      and(eq(subtopics.skillId, userPathSkills.skillId), eq(subtopics.status, "active")),
    )
    .leftJoin(
      userSubtopicProgress,
      and(
        eq(userSubtopicProgress.subtopicId, subtopics.id),
        eq(userSubtopicProgress.userId, userId),
        isNotNull(userSubtopicProgress.learnedAt),
      ),
    )
    .where(
      and(
        eq(userPathSkills.targetId, targetId),
        inArray(userPathSkills.status, ["queued", "learning", "done"]),
      ),
    );
  return { learned: rows.filter((r) => r.learnedAt).length, total: rows.length };
}
