/** What the worker does for each kind of job. */
import { type Database, researchRuns, userPathSkills, userTargets } from "@skillpath/db";
import { collectAll, dropStalePostings } from "@skillpath/jobs-data";
import type {
  CollectorHttp,
  EmbeddingProvider,
  JdSource,
  LlmProvider,
  Notifier,
  UsageGate,
} from "@skillpath/plugins";
import { executeResearch, resolveTerms } from "@skillpath/research";
import { and, eq, isNotNull } from "drizzle-orm";
import type { JobName, JobQueue, Jobs } from "./jobs";
import { rebuildQueue } from "./queue-state";
import { prepareFirstSkills } from "./research";
import { discardAbandonedResumes } from "./resume";
import { sendDueReminders } from "./notifications";
import { parseResume } from "./resume-parse";

export interface HandlerDeps {
  db: Database;
  llm: LlmProvider;
  embeddings: EmbeddingProvider;
  usage: UsageGate;
  notifier: Notifier;
  queue: JobQueue;
  jdSources: JdSource[];
  http: CollectorHttp;
  country: string;
  now?: () => Date;
}

export type JobHandlers = { [K in JobName]: (data: Jobs[K]) => Promise<unknown> };

export function createJobHandlers(deps: HandlerDeps): JobHandlers {
  return {
    async resolve({ userId, kind, term }) {
      const [result] = await resolveTerms(deps, kind, [term], { createdBy: userId });
      return result;
    },

    async research({ runId }) {
      const outcome = await executeResearch(deps, runId);
      const [run] = await deps.db.select().from(researchRuns).where(eq(researchRuns.id, runId));
      if (outcome === "done" && run?.roleId) {
        await prepareFirstSkills(deps, run.roleId, run.country);
      }
      if (run?.skillId) {
        // New or failed topics change the plan of everyone waiting for this skill.
        const waiting = await deps.db
          .selectDistinct({ userId: userTargets.userId })
          .from(userPathSkills)
          .innerJoin(userTargets, eq(userTargets.id, userPathSkills.targetId))
          .where(
            and(
              eq(userPathSkills.skillId, run.skillId),
              eq(userTargets.isActive, true),
              isNotNull(userTargets.confirmedAt),
            ),
          );
        for (const { userId } of waiting) await rebuildQueue(deps, userId);
      }
      return { outcome };
    },

    async resume({ resumeId }) {
      return { outcome: await parseResume(deps, resumeId) };
    },

    async collect() {
      const results = await collectAll({ ...deps, sources: deps.jdSources }, (r) =>
        console.log(`${r.company}: ${r.error ?? `${r.found} postings, ${r.added} new`}`),
      );
      const removed = await dropStalePostings(deps.db, deps.now?.());
      await discardAbandonedResumes(deps.db, deps.now?.());
      return { added: results.reduce((n, r) => n + r.added, 0), removed };
    },

    async remind() {
      return { reminded: await sendDueReminders(deps) };
    },
  };
}
