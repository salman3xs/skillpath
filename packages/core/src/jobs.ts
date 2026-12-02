/** Background work. The web app adds jobs; the worker carries them out. */
import type { Kind } from "@skillpath/research";

export interface Jobs {
  resolve: { userId: string; kind: Kind; term: string };
  research: { runId: string };
  resume: { resumeId: string };
  collect: Record<string, never>;
  remind: Record<string, never>;
}
export type JobName = keyof Jobs;

export interface JobStatus<K extends JobName> {
  state: "waiting" | "done" | "failed";
  data: Jobs[K];
  /** What the handler returned. */
  output: unknown;
}

export interface JobQueue {
  send<K extends JobName>(name: K, data: Jobs[K]): Promise<string>;
  find<K extends JobName>(name: K, id: string): Promise<JobStatus<K> | null>;
}
