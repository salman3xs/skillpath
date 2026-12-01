import { type Database, jdRaw, jobSources, researchRuns, roles, skills } from "@skillpath/db";
import { AdminError, type Kind } from "@skillpath/research";
import { count, desc, ne } from "drizzle-orm";

/** The newest entries first, so duplicates and junk are noticed. */
export async function listTaxonomy(db: Database, kind: Kind, limit = 100) {
  const table = (kind === "skill" ? skills : roles) as typeof roles;
  return db
    .select({
      id: table.id,
      name: table.name,
      aliases: table.aliases,
      status: table.status,
      createdAt: table.createdAt,
    })
    .from(table)
    .where(ne(table.status, "merged"))
    .orderBy(desc(table.createdAt))
    .limit(limit);
}

export async function listResearchRuns(db: Database, limit = 50) {
  return db.select().from(researchRuns).orderBy(desc(researchRuns.createdAt)).limit(limit);
}

export async function listJobSources(db: Database) {
  const sources = await db.select().from(jobSources).orderBy(jobSources.companyName);
  const counts = await db
    .select({ id: jdRaw.jobSourceId, n: count() })
    .from(jdRaw)
    .groupBy(jdRaw.jobSourceId);
  return sources.map((s) => ({ ...s, postings: counts.find((c) => c.id === s.id)?.n ?? 0 }));
}

export interface NewJobSource {
  adapter: string;
  companySlug: string;
  companyName: string;
  country?: string | null;
  active?: boolean;
}

/** Adds a company, or pauses and resumes one that is listed. */
export async function saveJobSource(
  db: Database,
  adapters: string[],
  source: NewJobSource,
): Promise<void> {
  if (!adapters.includes(source.adapter)) {
    throw new AdminError(`Choose one of these sources: ${adapters.join(", ")}.`);
  }
  await db
    .insert(jobSources)
    .values(source)
    .onConflictDoUpdate({
      target: [jobSources.adapter, jobSources.companySlug],
      set: { companyName: source.companyName, active: source.active ?? true, failureCount: 0 },
    });
}
