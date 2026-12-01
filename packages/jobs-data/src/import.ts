import { type Database, jobSources } from "@skillpath/db";

/** Reads `adapter,company_slug,company_name,country` lines. The header and # lines are skipped. */
export function parseCompanies(csv: string) {
  return csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("adapter,"))
    .map((line, index) => {
      const [adapter, companySlug, companyName, country] = line.split(",").map((v) => v.trim());
      if (!adapter || !companySlug || !companyName) {
        throw new Error(`Company line ${index + 1} needs an adapter, a slug and a name: ${line}`);
      }
      return { adapter, companySlug, companyName, country: country || null };
    });
}

/** Adds companies that are not listed yet. Existing rows, including paused ones, are kept. */
export async function addCompanies(db: Database, csv: string): Promise<number> {
  const companies = parseCompanies(csv);
  if (companies.length === 0) return 0;
  const added = await db
    .insert(jobSources)
    .values(companies)
    .onConflictDoNothing()
    .returning({ id: jobSources.id });
  return added.length;
}
