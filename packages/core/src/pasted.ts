/** A job description the user pastes when too few were found for their role. */
import { jdRaw, roles, users } from "@skillpath/db";
import { savePosting } from "@skillpath/jobs-data";
import { cleanTerm, redactContacts } from "@skillpath/research";
import { and, count, eq, gte } from "drizzle-orm";
import { UserError } from "./errors";
import { loadTarget } from "./path";
import { startResearch, type StartDeps } from "./research";

export const MIN_PASTE = 200;
export const MAX_PASTE = 20_000;
/** Across the installation: pasted text is not tied to the person who sent it. */
export const PASTES_PER_DAY = 30;

export async function addPastedJd(
  deps: StartDeps,
  userId: string,
  targetId: string,
  input: { title: string; text: string },
) {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const { role } = await loadTarget(db, userId, targetId);
  const title = cleanTerm(redactContacts(input.title || role.name));
  const text = input.text.trim();
  if (text.length < MIN_PASTE || text.length > MAX_PASTE) {
    throw new UserError(
      "invalid_request",
      `Paste the whole job description (${MIN_PASTE} to ${MAX_PASTE} characters).`,
    );
  }
  const [today] = await db
    .select({ n: count() })
    .from(jdRaw)
    .where(
      and(eq(jdRaw.source, "paste"), gte(jdRaw.fetchedAt, new Date(now.getTime() - 86_400_000))),
    );
  if (today!.n >= PASTES_PER_DAY) {
    throw new UserError("rate_limited", "No more job descriptions can be added today.");
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId));

  const added = await savePosting(
    db,
    {
      externalId: "",
      title,
      company: null,
      location: null,
      country: user!.country,
      // Contact details are removed before the text joins the shared data.
      text: redactContacts(text),
      url: null,
      postedAt: now,
    },
    "paste",
    null,
    now,
  );
  if (!added) throw new UserError("invalid_request", "That job description is already here.");

  // A list drafted without postings is researched again straight away.
  await db.update(roles).set({ lastResearchedAt: null }).where(eq(roles.id, role.id));
  const research = await startResearch(deps, { kind: "role", id: role.id }, user!.country);
  return { research: research.status };
}
