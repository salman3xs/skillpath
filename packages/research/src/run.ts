/** The record of each research: queued, running with a stage, then done or failed. */
import { type Database, researchRuns, roles, roleSkills, skills, subtopics } from "@skillpath/db";
import type { UsageGate } from "@skillpath/plugins";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import type { ResolveDeps } from "./resolve";
import { researchRole } from "./role";
import { researchSkill } from "./skill";

export const FRESH_DAYS = 90;
/** Research drafted without enough postings is tried again sooner. */
export const THIN_RETRY_DAYS = 7;
/** A run that has not finished after this long is considered lost. */
const STALLED_MINUTES = 30;
const DAY = 86_400_000;

/** Whether a run is still expected to finish. A stopped worker can leave one behind. */
export function isUnderWay(
  run: { status: string; createdAt: Date } | null | undefined,
  now = new Date(),
): boolean {
  return (
    (run?.status === "queued" || run?.status === "running") &&
    now.getTime() - run.createdAt.getTime() < STALLED_MINUTES * 60_000
  );
}

export type ResearchTarget = { kind: "role" | "skill"; id: string };

export async function setStage(deps: ResolveDeps, runId: string, stage: string): Promise<void> {
  await deps.db.update(researchRuns).set({ stage }).where(eq(researchRuns.id, runId));
}

export async function isFresh(db: Database, target: ResearchTarget, now = new Date()) {
  const table = target.kind === "role" ? roles : skills;
  const [entry] = await db
    .select({ at: table.lastResearchedAt })
    .from(table)
    .where(eq(table.id, target.id));
  if (!entry?.at) return false;
  const fromPostings =
    target.kind === "role"
      ? await db
          .select({ id: roleSkills.skillId })
          .from(roleSkills)
          .where(and(eq(roleSkills.roleId, target.id), eq(roleSkills.evidence, "jd")))
          .limit(1)
      : await db
          .select({ id: subtopics.id })
          .from(subtopics)
          .where(and(eq(subtopics.skillId, target.id), eq(subtopics.evidence, "jd")))
          .limit(1);
  const days = fromPostings.length ? FRESH_DAYS : THIN_RETRY_DAYS;
  return now.getTime() - entry.at.getTime() < days * DAY;
}

export type ResearchRequest =
  | { status: "fresh" }
  | { status: "limit" }
  /** `isNew` means the caller has to put a job on the queue. */
  | { status: "pending"; runId: string; isNew: boolean };

/** Starts research unless it is recent, already under way, or over today's limit. */
export async function requestResearch(
  deps: { db: Database; usage: UsageGate; now?: () => Date },
  target: ResearchTarget,
  country: string,
): Promise<ResearchRequest> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  if (await isFresh(db, target, now)) return { status: "fresh" };

  const column = target.kind === "role" ? researchRuns.roleId : researchRuns.skillId;
  const [open] = await db
    .select({ id: researchRuns.id })
    .from(researchRuns)
    .where(
      and(
        eq(column, target.id),
        inArray(researchRuns.status, ["queued", "running"]),
        gte(researchRuns.createdAt, new Date(now.getTime() - STALLED_MINUTES * 60_000)),
      ),
    )
    .orderBy(desc(researchRuns.createdAt))
    .limit(1);
  if (open) return { status: "pending", runId: open.id, isNew: false };
  if (!(await deps.usage.canRun("research"))) return { status: "limit" };

  const table = target.kind === "role" ? roles : skills;
  const [entry] = await db.select({ name: table.name }).from(table).where(eq(table.id, target.id));
  if (!entry) throw new Error(`Unknown ${target.kind}`);
  const [run] = await db
    .insert(researchRuns)
    .values({
      roleId: target.kind === "role" ? target.id : null,
      skillId: target.kind === "skill" ? target.id : null,
      query: entry.name,
      country,
      createdAt: now,
    })
    .returning({ id: researchRuns.id });
  return { status: "pending", runId: run!.id, isNew: true };
}

/** Carries out a queued research. A failure is recorded on the run, not thrown. */
export async function executeResearch(deps: ResolveDeps, runId: string): Promise<"done" | "failed"> {
  const { db } = deps;
  const [run] = await db.select().from(researchRuns).where(eq(researchRuns.id, runId));
  if (!run || run.status === "done") return "done";
  const now = () => deps.now?.() ?? new Date();
  await db
    .update(researchRuns)
    .set({ status: "running", startedAt: now(), error: null })
    .where(eq(researchRuns.id, runId));

  try {
    if (run.roleId) await researchRole(deps, { ...run, roleId: run.roleId });
    else await researchSkill(deps, { ...run, skillId: run.skillId! });
    await db
      .update(researchRuns)
      .set({ status: "done", stage: null, finishedAt: now() })
      .where(eq(researchRuns.id, runId));
    return "done";
  } catch (error) {
    console.error(`Research of "${run.query}" failed:`, error);
    await db
      .update(researchRuns)
      .set({
        status: "failed",
        stage: null,
        error: (error as Error).message.slice(0, 500),
        finishedAt: now(),
      })
      .where(eq(researchRuns.id, runId));
    return "failed";
  }
}
