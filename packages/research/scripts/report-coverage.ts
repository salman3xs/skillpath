// How many collected postings match ten non-tech roles? Needs the database and a model key.
//   pnpm report:coverage
import { getDb, jdRaw, jobSources } from "@skillpath/db";
import { embeddingsFromEnv, llmFromEnv } from "@skillpath/llm";
import { count, eq, inArray } from "drizzle-orm";
import { matchRoleJds, MAX_ROLE_JDS } from "../src/match";
import { THIN_DATA } from "../src/role";

const roleNames = [
  "Sales Executive",
  "Customer Support Executive",
  "Talent Acquisition Specialist",
  "HR Generalist",
  "Accountant",
  "Digital Marketing Specialist",
  "Operations Executive",
  "Content Writer",
  "Medical Coder",
  "School Teacher",
];

const db = getDb();
const deps = { db, llm: llmFromEnv(), embeddings: embeddingsFromEnv() };
const country = process.env.DEFAULT_COUNTRY || "IN";
const [companies] = await db.select({ n: count() }).from(jobSources);
const [all] = await db.select({ n: count() }).from(jdRaw);
const [local] = await db.select({ n: count() }).from(jdRaw).where(eq(jdRaw.country, country));
console.log(`${companies!.n} companies, ${all!.n} postings, ${local!.n} in ${country}\n`);
console.log("Role | Matched | In country | Companies | Example titles");

for (const name of roleNames) {
  // Not added to the catalogue: this only measures coverage.
  const role = { id: "00000000-0000-0000-0000-000000000000", name, aliases: [] };
  const { ids } = await matchRoleJds(deps, role, country);
  const rows = ids.length
    ? await db
        .select({ title: jdRaw.title, company: jdRaw.company, country: jdRaw.country })
        .from(jdRaw)
        .where(inArray(jdRaw.id, ids))
    : [];
  const examples = [...new Set(rows.map((r) => r.title))].slice(0, 3).join("; ");
  console.log(
    `${name} | ${ids.length}${ids.length >= MAX_ROLE_JDS ? " (cap)" : ""}${ids.length < THIN_DATA ? " (thin)" : ""} | ` +
      `${rows.filter((r) => r.country === country).length} | ${new Set(rows.map((r) => r.company)).size} | ${examples}`,
  );
}
process.exit(0);
