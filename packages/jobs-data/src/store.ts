import { createHash } from "node:crypto";
import { type Database, jdRaw, jobSources } from "@skillpath/db";
import type { CollectorHttp, JdSource, RawJd } from "@skillpath/plugins";
import { and, asc, eq, lt, sql } from "drizzle-orm";

export const MAX_FAILURES = 5;
export const KEEP_DAYS = 180;
const MIN_TEXT = 200;
const MAX_TEXT = 20_000;

/** Identifies the same posting however it reached us. */
export function jdHash(title: string, company: string | null, text: string): string {
  const normalised = `${title} ${company ?? ""} ${text.slice(0, 500)}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return createHash("sha256").update(normalised).digest("hex");
}

export interface Posting extends RawJd {
  company: string | null;
}

/** Adds a posting, or marks it as seen again. Returns true when it is new. */
export async function savePosting(
  db: Database,
  posting: Posting,
  source: string,
  jobSourceId: string | null,
  now = new Date(),
): Promise<boolean> {
  const text = posting.text.slice(0, MAX_TEXT);
  const hash = jdHash(posting.title, posting.company, text);
  const fields = {
    title: posting.title,
    location: posting.location,
    country: posting.country,
    text,
    url: posting.url,
    postedAt: posting.postedAt,
    lastSeenAt: now,
  };

  if (jobSourceId) {
    const [same] = await db
      .select({ id: jdRaw.id, hash: jdRaw.hash, title: jdRaw.title })
      .from(jdRaw)
      .where(and(eq(jdRaw.jobSourceId, jobSourceId), eq(jdRaw.externalId, posting.externalId)));
    if (same) {
      const [taken] = await db.select({ id: jdRaw.id }).from(jdRaw).where(eq(jdRaw.hash, hash));
      await db
        .update(jdRaw)
        .set({
          ...fields,
          hash: taken && taken.id !== same.id ? same.hash : hash,
          // A changed title has to be embedded again.
          ...(same.title !== posting.title ? { titleEmbedding: null } : {}),
        })
        .where(eq(jdRaw.id, same.id));
      return false;
    }
  }

  const inserted = await db
    .insert(jdRaw)
    .values({
      ...fields,
      hash,
      source,
      jobSourceId,
      externalId: posting.externalId,
      company: posting.company,
      fetchedAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: jdRaw.id });
  if (inserted.length === 0) {
    await db.update(jdRaw).set({ lastSeenAt: now }).where(eq(jdRaw.hash, hash));
  }
  return inserted.length > 0;
}

export interface CollectResult {
  company: string;
  adapter: string;
  found: number;
  added: number;
  error?: string;
}

export interface CollectDeps {
  db: Database;
  http: CollectorHttp;
  sources: JdSource[];
  /** The country whose copy is kept when one advert is posted for several. */
  country?: string;
  now?: () => Date;
}

/** Collects every active company, one after another. One failure does not stop the rest. */
export async function collectAll(
  deps: CollectDeps,
  onResult: (result: CollectResult) => void = () => {},
): Promise<CollectResult[]> {
  const { db, http, sources } = deps;
  const companies = await db
    .select()
    .from(jobSources)
    .where(eq(jobSources.active, true))
    .orderBy(asc(jobSources.adapter), asc(jobSources.companySlug));

  const results: CollectResult[] = [];
  for (const company of companies) {
    const adapter = sources.find((s) => s.id === company.adapter);
    if (!adapter) continue;
    const now = deps.now?.() ?? new Date();
    const result: CollectResult = {
      company: company.companyName,
      adapter: company.adapter,
      found: 0,
      added: 0,
    };
    try {
      const postings: RawJd[] = [];
      for await (const raw of adapter.collect(company, http)) {
        if (raw.title && raw.text.length >= MIN_TEXT) postings.push(raw);
      }
      result.found = postings.length;
      // The same advert is often posted for several places and stored once, so the
      // preferred country's copy goes first.
      const preferred = deps.country ?? "IN";
      postings.sort((a, b) => Number(b.country === preferred) - Number(a.country === preferred));
      for (const raw of postings) {
        const posting = { ...raw, company: company.companyName };
        if (await savePosting(db, posting, adapter.id, company.id, now)) result.added++;
      }
      await db
        .update(jobSources)
        .set({ lastCrawledAt: now, failureCount: 0 })
        .where(eq(jobSources.id, company.id));
    } catch (error) {
      result.error = (error as Error).message.slice(0, 200);
      // A source that keeps failing is paused until someone re-enables it.
      await db
        .update(jobSources)
        .set({
          failureCount: sql`${jobSources.failureCount} + 1`,
          active: sql`${jobSources.failureCount} + 1 < ${MAX_FAILURES}`,
        })
        .where(eq(jobSources.id, company.id));
    }
    results.push(result);
    onResult(result);
  }
  return results;
}

export async function dropStalePostings(db: Database, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000);
  const gone = await db.delete(jdRaw).where(lt(jdRaw.lastSeenAt, cutoff)).returning({ id: jdRaw.id });
  return gone.length;
}
