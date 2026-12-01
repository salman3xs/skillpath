import { resumes, users } from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { createFakeEmbeddings, createFakeLlm } from "@skillpath/llm/fake";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { buildFile, buildScan, sampleResumes } from "../fixtures/resumes";
import type { JobQueue } from "./jobs";
import {
  confirmSkills,
  discardAbandonedResumes,
  getResume,
  getUserSkills,
  MAX_RESUME_BYTES,
  requireConfirmedResume,
  resumeState,
  uploadResume,
} from "./resume";
import { parseResume } from "./resume-parse";

let database: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  database = await createTestDb();
});
afterAll(() => database.close());

const queued: unknown[] = [];
const queue: JobQueue = {
  send: async (name, data) => (queued.push({ name, data }), "job"),
  find: async () => null,
};

// The model reports one skill for each word it is told to expect.
let reported: { name: string; level: "beginner" | "intermediate" | "advanced" }[] = [];
const llm = createFakeLlm(({ system, prompt }) => {
  if (system.startsWith("You maintain")) {
    return {
      results: JSON.parse(prompt).map((input: { index: number; term: string }) => ({
        index: input.index,
        decision: "new",
        candidate: null,
        name: input.term,
        category: "other",
        volatility: "stable",
        choices: [],
      })),
    };
  }
  return {
    isResume: true,
    skills: reported.map((s) => ({ ...s, years: 2, evidence: "used at work" })),
    roles: [],
    education: [],
    suggestedRoles: ["Accounts Manager"],
  };
});
const deps = () => ({ db: database.db, llm, embeddings: createFakeEmbeddings() });

const newUser = async () => {
  const [user] = await database.db
    .insert(users)
    .values({ email: `r${Math.random()}@example.com` })
    .returning();
  return user!.id;
};
const upload = async (userId: string, bytes: Uint8Array, name: string, keep = false) =>
  (await uploadResume({ db: database.db, queue }, userId, { bytes, name }, keep)).id;
const row = async (id: string) =>
  (await database.db.select().from(resumes).where(eq(resumes.id, id)))[0]!;

describe("sample resumes", () => {
  test.each(sampleResumes)("$id is read without sending personal details", async (sample) => {
    const userId = await newUser();
    reported = sample.expect.map((name) => ({ name, level: "intermediate" as const }));
    const id = await upload(userId, await buildFile(sample), `cv.${sample.type}`);
    const before = llm.calls.length;

    await expect(parseResume(deps(), id)).resolves.toBe("parsed");

    const sent = llm.calls[before]!.prompt;
    for (const secret of [...sample.private, "14 March 1994"]) expect(sent).not.toContain(secret);
    // The work itself must still be there.
    for (const word of sample.expect) expect(sent.toLowerCase()).toContain(word);
    expect(await getUserSkills(database.db, userId)).toHaveLength(sample.expect.length);
    expect(await row(id)).toMatchObject({ status: "parsed", fileData: null, rawText: null });
  });
});

describe("resume rules", () => {
  test("explains an unreadable file and removes it", async () => {
    const userId = await newUser();
    for (const [bytes, message] of [
      [await buildScan(), "No text could be read"],
      [new TextEncoder().encode("%PDF-1.7 broken"), "could not be opened"],
    ] as const) {
      const id = await upload(userId, bytes, "cv.pdf");
      await expect(parseResume(deps(), id)).resolves.toBe("failed");
      const saved = await row(id);
      expect(saved.error).toContain(message);
      expect(saved.fileData).toBeNull();
    }
  });

  test("refuses other kinds of file, empty and oversized ones", async () => {
    const userId = await newUser();
    await expect(upload(userId, new TextEncoder().encode("hello"), "cv.txt")).rejects.toThrow(
      "PDF or Word",
    );
    await expect(upload(userId, new Uint8Array(), "cv.pdf")).rejects.toThrow("Choose a file");
    await expect(
      upload(userId, new Uint8Array(MAX_RESUME_BYTES + 1), "cv.pdf"),
    ).rejects.toThrow("larger than 5 MB");
  });

  test("keeps the text only with consent", async () => {
    const userId = await newUser();
    reported = [{ name: "Tally", level: "advanced" }];
    const id = await upload(userId, await buildFile(sampleResumes[0]!), "cv.pdf", true);
    await parseResume(deps(), id);
    expect((await row(id)).rawText).toContain("Tally Prime");
  });

  test("blocks role selection until the skills are confirmed", async () => {
    const { db } = database;
    const userId = await newUser();
    await expect(requireConfirmedResume(db, userId)).rejects.toThrow("confirm your skills");
    await expect(confirmSkills({ db }, userId, [])).rejects.toThrow("at least one");

    reported = [
      { name: "Bookkeeping", level: "intermediate" },
      { name: "Payroll", level: "advanced" },
    ];
    const id = await upload(userId, await buildFile(sampleResumes[0]!), "cv.pdf");
    await parseResume(deps(), id);
    await expect(requireConfirmedResume(db, userId)).rejects.toThrow();

    // The user lowers one level and drops the other skill.
    const held = await getUserSkills(db, userId);
    const bookkeeping = held.find((s) => s.name === "Bookkeeping")!;
    await confirmSkills({ db }, userId, [{ skillId: bookkeeping.skillId, level: "advanced" }]);

    await expect(requireConfirmedResume(db, userId)).resolves.toBeUndefined();
    expect(await getUserSkills(db, userId)).toMatchObject([
      { name: "Bookkeeping", level: "advanced", source: "self" },
    ]);
    expect((await resumeState(db, userId)).parsed!.suggestedRoles).toEqual(["Accounts Manager"]);

    // A newer resume does not lower a level the user set.
    reported = [{ name: "Bookkeeping", level: "beginner" }];
    const newer = await upload(userId, await buildFile(sampleResumes[0]!), "cv.pdf");
    await parseResume(deps(), newer);
    expect(await getUserSkills(db, userId)).toMatchObject([{ level: "advanced" }]);
    await expect(requireConfirmedResume(db, userId)).resolves.toBeUndefined();
  });

  test("hides other users' uploads and discards abandoned ones", async () => {
    const { db } = database;
    const owner = await newUser();
    const id = await upload(owner, await buildFile(sampleResumes[0]!), "cv.pdf");
    await expect(getResume(db, await newUser(), id)).rejects.toThrow("does not exist");

    await discardAbandonedResumes(db, new Date(Date.now() + 2 * 86_400_000));
    expect(await row(id)).toMatchObject({ status: "failed", fileData: null });
  });
});
