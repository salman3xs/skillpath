import { requireDatabaseUrl } from "@skillpath/db";
import { PgBoss } from "pg-boss";
import type { JobName, JobQueue, Jobs } from "./jobs";

// A failed research or lookup is already retried inside the model adapter.
const queues: Record<JobName, { retryLimit: number; expireInSeconds: number; retryDelay?: number }> =
  {
    resolve: { retryLimit: 1, expireInSeconds: 300 },
    research: { retryLimit: 0, expireInSeconds: 1800 },
    resume: { retryLimit: 1, retryDelay: 20, expireInSeconds: 900 },
    collect: { retryLimit: 0, expireInSeconds: 3600 },
    remind: { retryLimit: 0, expireInSeconds: 300 },
  };

/** `sender` only adds and reads jobs; `worker` also looks after the queue tables. */
export async function startPgQueue(mode: "sender" | "worker", url = requireDatabaseUrl()) {
  const boss = new PgBoss(
    mode === "worker"
      ? { connectionString: url }
      : { connectionString: url, supervise: false, schedule: false, max: 3 },
  );
  boss.on("error", (error) => console.error("Queue error:", error.message));
  await boss.start();
  for (const [name, options] of Object.entries(queues)) await boss.createQueue(name, options);

  const queue: JobQueue = {
    async send(name, data) {
      const id = await boss.send(name, data);
      if (!id) throw new Error(`Could not queue the ${name} job.`);
      return id;
    },
    async find<K extends JobName>(name: K, id: string) {
      const job = await boss.getJobById<Jobs[K]>(name, id);
      if (!job) return null;
      const state =
        job.state === "completed"
          ? ("done" as const)
          : job.state === "failed" || job.state === "cancelled"
            ? ("failed" as const)
            : ("waiting" as const);
      return { state, data: job.data, output: (job as { output?: unknown }).output };
    },
  };
  return { boss, queue };
}

const globalForQueue = globalThis as typeof globalThis & { skillpathQueue?: Promise<JobQueue> };

/** The web app's connection to the queue, opened on first use. */
export function getJobQueue(): Promise<JobQueue> {
  globalForQueue.skillpathQueue ??= startPgQueue("sender").then(
    ({ queue }) => queue,
    (error) => {
      globalForQueue.skillpathQueue = undefined;
      throw error;
    },
  );
  return globalForQueue.skillpathQueue;
}
