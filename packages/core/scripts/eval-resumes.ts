// Reads the invented sample resumes with the real model, in a throwaway database.
//   pnpm --filter @skillpath/core eval:resumes
import { mkdirSync, writeFileSync } from "node:fs";
import { users } from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { embeddingsFromEnv, llmFromEnv } from "@skillpath/llm";
import { buildFile, sampleResumes } from "../fixtures/resumes";
import { getUserSkills, resumeState, uploadResume } from "../src/resume";
import { parseResume } from "../src/resume-parse";

// `--files <folder>` only writes the sample files, for trying the app by hand.
const filesAt = process.argv.indexOf("--files");
if (filesAt >= 0) {
  const folder = process.argv[filesAt + 1]!;
  mkdirSync(folder, { recursive: true });
  for (const sample of sampleResumes) {
    writeFileSync(`${folder}/${sample.id}.${sample.type}`, await buildFile(sample));
  }
  console.log(`Wrote ${sampleResumes.length} sample resumes to ${folder}`);
  process.exit(0);
}

const { db, close } = await createTestDb();
const deps = { db, llm: llmFromEnv(), embeddings: embeddingsFromEnv() };
const queue = { send: async () => "job", find: async () => null };
let failures = 0;

for (const sample of sampleResumes) {
  const [user] = await db
    .insert(users)
    .values({ email: `${sample.id}@example.com` })
    .returning();
  const { id } = await uploadResume(
    { db, queue },
    user!.id,
    { bytes: await buildFile(sample), name: `cv.${sample.type}` },
    false,
  );
  const started = Date.now();
  const outcome = await parseResume(deps, id);
  const held = await getUserSkills(db, user!.id);
  // "Source candidates" may come back as "Candidate Sourcing", so word stems are compared.
  const names = held.map((s) => s.name.toLowerCase()).join(" | ");
  const missing = sample.expect.filter((word) => !names.includes(word.replace(/e$/, "")));
  if (outcome !== "parsed" || missing.length > 1) failures++;
  console.log(
    `${sample.id} (${sample.type}): ${outcome}, ${held.length} skills, ${((Date.now() - started) / 1000).toFixed(0)}s` +
      (missing.length ? `, not found by name: ${missing.join(", ")}` : ""),
  );
  console.log(`  ${held.map((s) => `${s.name} [${s.level[0]}]`).join(", ")}`);
  console.log(
    `  suggested roles: ${(await resumeState(db, user!.id)).parsed?.suggestedRoles.join(", ")}`,
  );
}

console.log(failures ? `\nFAILED: ${failures} resumes` : "\nPASSED");
await close();
process.exitCode = failures ? 1 : 0;
