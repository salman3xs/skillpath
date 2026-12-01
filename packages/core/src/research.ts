import { type Database, researchRuns, roleSkills } from "@skillpath/db";
import type { UsageGate } from "@skillpath/plugins";
import { requestResearch, type ResearchRequest, type ResearchTarget } from "@skillpath/research";
import { asc, eq } from "drizzle-orm";
import { requireId, UserError } from "./errors";
import type { JobQueue } from "./jobs";

export interface StartDeps {
  db: Database;
  usage: UsageGate;
  queue: JobQueue;
  now?: () => Date;
}

/** Starts research when it is needed, and hands it to the worker. */
export async function startResearch(
  deps: StartDeps,
  target: ResearchTarget,
  country: string,
): Promise<ResearchRequest> {
  const request = await requestResearch(deps, target, country);
  if (request.status === "pending" && request.isNew) {
    await deps.queue.send("research", { runId: request.runId });
  }
  return request;
}

/** After a role is researched, its first skills are prepared so a learner can start at once. */
export async function prepareFirstSkills(
  deps: StartDeps,
  roleId: string,
  country: string,
  howMany = 2,
): Promise<void> {
  const first = await deps.db
    .select({ skillId: roleSkills.skillId })
    .from(roleSkills)
    .where(eq(roleSkills.roleId, roleId))
    .orderBy(asc(roleSkills.position))
    .limit(howMany);
  for (const { skillId } of first) {
    await startResearch(deps, { kind: "skill", id: skillId }, country);
  }
}

/** The progress of one research, for a waiting screen. Research is shared by all users. */
export async function getResearch(db: Database, runId: string) {
  const [run] = await db
    .select({
      id: researchRuns.id,
      status: researchRuns.status,
      stage: researchRuns.stage,
      query: researchRuns.query,
    })
    .from(researchRuns)
    .where(eq(researchRuns.id, requireId(runId)));
  if (!run) throw new UserError("not_found", "That research does not exist.");
  return run;
}
