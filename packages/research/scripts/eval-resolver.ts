// Runs the fixture terms through the real model, in a throwaway database.
// Passes when each group ends up as one skill and no two groups share one.
//   pnpm --filter @skillpath/research eval:resolver
import { readFileSync } from "node:fs";
import { createTestDb } from "@skillpath/db/testing";
import { embeddingsFromEnv, llmFromEnv } from "@skillpath/llm";
import { type Resolution, resolveTerms } from "../src/resolve";
import { chunk } from "../src/text";

const fixture = JSON.parse(
  readFileSync(new URL("../fixtures/resolver-terms.json", import.meta.url), "utf8"),
) as { groups: { field: string; terms: string[] }[]; notSkills: string[]; ambiguous: string[] };

const { db, close } = await createTestDb();
const deps = { db, llm: llmFromEnv(), embeddings: embeddingsFromEnv() };

// Synonyms are spread out, so most meet a skill that already exists, as typed input would.
const rounds = [0, 1, 2].map((n) =>
  fixture.groups.flatMap((group) => (group.terms[n] ? [group.terms[n]] : [])),
);
rounds[0]!.push(...fixture.notSkills, ...fixture.ambiguous);

const results = new Map<string, Resolution>();
for (const round of rounds) {
  for (const batch of chunk(round, 8)) {
    for (const result of await resolveTerms(deps, "skill", batch)) {
      results.set(result.term, result);
    }
  }
}

const describe = (term: string) => {
  const result = results.get(term)!;
  return result.status === "matched" ? result.name : `<${result.status}>`;
};
const problems: string[] = [];
const owners = new Map<string, string>();
for (const group of fixture.groups) {
  const ids = group.terms.map((term) => {
    const result = results.get(term)!;
    return result.status === "matched" ? result.id : `${result.status}:${term}`;
  });
  const shown = group.terms.map((t) => `${t} → ${describe(t)}`).join(", ");
  if (new Set(ids).size > 1 || ids.some((id) => id.includes(":"))) {
    problems.push(`split or unresolved: ${shown}`);
  }
  for (const id of new Set(ids)) {
    const other = owners.get(id);
    if (other) problems.push(`merged: "${other}" and "${group.terms[0]}" are both ${shown}`);
    owners.set(id, group.terms[0]!);
  }
}
for (const term of fixture.notSkills) {
  if (results.get(term)!.status !== "rejected") problems.push(`accepted: ${term}`);
}
for (const term of fixture.ambiguous) {
  if (results.get(term)!.status !== "ambiguous") problems.push(`not offered as a choice: ${term}`);
}

const total = fixture.groups.reduce((n, g) => n + g.terms.length, 0);
const fields = new Set(fixture.groups.map((g) => g.field)).size;
console.log(`${total} skill terms, ${fixture.groups.length} expected skills, ${fields} fields`);
for (const group of fixture.groups) {
  console.log(`  ${group.terms.join(" | ")}  →  ${[...new Set(group.terms.map(describe))].join(" / ")}`);
}
for (const term of [...fixture.notSkills, ...fixture.ambiguous]) {
  console.log(`  ${term}  →  ${describe(term)}`);
}
console.log(problems.length ? `\nFAILED\n- ${problems.join("\n- ")}` : "\nPASSED");
await close();
process.exitCode = problems.length ? 1 : 0;
