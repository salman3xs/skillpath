/** Typed text becomes a skill or role: at once if the name is known, otherwise via the worker. */
import type { Database } from "@skillpath/db";
import { cleanTerm, findExact, type Kind, type Resolution, slugify } from "@skillpath/research";
import { UserError, requireId } from "./errors";
import type { JobQueue } from "./jobs";

export type Lookup =
  | { status: "done"; result: Resolution }
  | { status: "pending"; id: string }
  | { status: "failed" };

export async function startLookup(
  deps: { db: Database; queue: JobQueue },
  userId: string,
  kind: Kind,
  text: string,
): Promise<Lookup> {
  const term = cleanTerm(text);
  const slug = slugify(term);
  if (!slug || term.length < 1) {
    throw new UserError("invalid_request", `Type the name of a ${kind}.`);
  }
  const known = (await findExact(deps.db, kind, [slug])).get(slug);
  if (known) return { status: "done", result: { term, ...known } };
  return { status: "pending", id: await deps.queue.send("resolve", { userId, kind, term }) };
}

export async function getLookup(
  deps: { queue: JobQueue },
  userId: string,
  id: string,
): Promise<Lookup> {
  const job = await deps.queue.find("resolve", requireId(id));
  // Someone else's lookup looks the same as a missing one.
  if (!job || job.data.userId !== userId) {
    throw new UserError("not_found", "That lookup does not exist.");
  }
  if (job.state === "failed") return { status: "failed" };
  if (job.state === "waiting") return { status: "pending", id };
  return { status: "done", result: job.output as Resolution };
}

/** Waits for a lookup, for pages that answer in one step. */
export async function lookupAndWait(
  deps: { db: Database; queue: JobQueue },
  userId: string,
  kind: Kind,
  text: string,
  timeoutMs = 30_000,
): Promise<Resolution> {
  let lookup = await startLookup(deps, userId, kind, text);
  const until = Date.now() + timeoutMs;
  while (lookup.status === "pending" && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    lookup = await getLookup(deps, userId, lookup.id);
  }
  if (lookup.status === "done") return lookup.result;
  throw new UserError(
    "not_ready",
    lookup.status === "failed"
      ? "Looking that up failed. Try again."
      : "Looking that up is taking too long. Check that the worker is running, then try again.",
  );
}

/** The sentence to show when text did not become a skill or role. */
export function rejectionMessage(
  kind: Kind,
  result: Extract<Resolution, { status: "rejected" }>,
): string {
  return result.reason === "daily_limit"
    ? "You have added many new entries today. Choose existing ones or try again tomorrow."
    : `"${result.term}" does not look like a ${kind === "skill" ? "skill" : "job role"}.`;
}
