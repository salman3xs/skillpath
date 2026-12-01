// Collects current postings from every active company. Needs the database running.
//   pnpm collect
import { readFileSync } from "node:fs";
import { getDb } from "@skillpath/db";
import { jobBoardSources } from "../src/adapters";
import { createPoliteHttp } from "../src/http";
import { addCompanies } from "../src/import";
import { collectAll, dropStalePostings } from "../src/store";

const db = getDb();
const csv = readFileSync(new URL("../../../seed/companies.csv", import.meta.url), "utf8");
console.log(`Companies added: ${await addCompanies(db, csv)}`);

const http = createPoliteHttp({ userAgent: process.env.CRAWLER_USER_AGENT || "SkillPathBot/0.1" });
const country = process.env.DEFAULT_COUNTRY || "IN";
const results = await collectAll({ db, http, sources: jobBoardSources, country }, (r) =>
  console.log(`${r.company}: ${r.error ?? `${r.found} postings, ${r.added} new`}`),
);
console.log(
  `Done. ${results.reduce((n, r) => n + r.added, 0)} new postings, ` +
    `${results.filter((r) => r.error).length} companies failed, ` +
    `${await dropStalePostings(db)} old postings removed.`,
);
process.exit(0);
