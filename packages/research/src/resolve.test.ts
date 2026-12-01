import { roles, skills, users } from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { createFakeEmbeddings, createFakeLlm } from "@skillpath/llm/fake";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { NEW_ENTRIES_PER_DAY, resolveTerms } from "./resolve";
import { slugify } from "./text";

let test_db: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test_db = await createTestDb();
});
afterAll(() => test_db.close());
beforeEach(async () => {
  await test_db.db.delete(skills);
  await test_db.db.delete(roles);
  await test_db.db.delete(users);
});

// Plays the model: synonyms share a canonical name.
const canonical: Record<string, string> = {
  "MS Excel": "Microsoft Excel",
  Excel: "Microsoft Excel",
  "Microsoft Excel": "Microsoft Excel",
  Java: "Java",
  JavaScript: "JavaScript",
};

interface Input {
  index: number;
  term: string;
  candidates: { id: number; name: string }[];
}

const llm = () =>
  createFakeLlm((request) => ({
    results: (JSON.parse(request.prompt) as Input[]).map(({ index, term, candidates }) => {
      const base = {
        index,
        candidate: null,
        name: null,
        category: "other",
        volatility: "stable",
        choices: [],
      };
      if (term === "management") {
        return { ...base, decision: "ambiguous", choices: ["People Management", "Time Management"] };
      }
      if (term === "asdf") return { ...base, decision: "invalid" };
      const name = canonical[term] ?? term;
      const match = candidates.find((c) => c.name === name);
      return match
        ? { ...base, decision: "same", candidate: match.id }
        : { ...base, decision: "new", name };
    }),
  }));

const deps = () => ({ db: test_db.db, llm: llm(), embeddings: createFakeEmbeddings() });

describe("slugify", () => {
  test("keeps different things different", () => {
    expect(["C", "C++", "C#", ".NET", "NET"].map(slugify)).toEqual([
      "c",
      "c-plus-plus",
      "c-sharp",
      "dot-net",
      "net",
    ]);
    expect(slugify("  Profit & Loss ")).toBe("profit-and-loss");
  });
});

describe("resolveTerms", () => {
  test("gives synonyms one entry and remembers them", async () => {
    const d = deps();
    const [first] = await resolveTerms(d, "skill", ["MS Excel"]);
    const [second] = await resolveTerms(d, "skill", ["Excel"]);
    expect(first).toMatchObject({ status: "matched", name: "Microsoft Excel", created: true });
    expect(second).toMatchObject({ status: "matched", name: "Microsoft Excel", created: false });
    expect(second).toHaveProperty("id", (first as { id: string }).id);

    // Both spellings, in any case, are now answered by the database alone.
    const calls = d.llm.calls.length;
    const again = await resolveTerms(d, "skill", ["excel", "ms excel", "MICROSOFT EXCEL"]);
    expect(again.map((r) => r.status)).toEqual(["matched", "matched", "matched"]);
    expect(d.llm.calls).toHaveLength(calls);
    expect(await d.db.select().from(skills)).toHaveLength(1);
  });

  test("creates one entry when new synonyms arrive together, and keeps others apart", async () => {
    const d = deps();
    const results = await resolveTerms(d, "skill", ["MS Excel", "Excel", "Java", "JavaScript"]);
    const ids = results.map((r) => (r.status === "matched" ? r.id : r.status));
    expect(ids[0]).toBe(ids[1]);
    expect(new Set(ids).size).toBe(3);
    expect(await d.db.select().from(skills)).toHaveLength(3);
  });

  test("offers choices or refuses without creating anything", async () => {
    const d = deps();
    const results = await resolveTerms(d, "skill", ["management", "asdf", "   "]);
    expect(results).toMatchObject([
      { status: "ambiguous", choices: ["People Management", "Time Management"] },
      { status: "rejected", reason: "not_a_match" },
      { status: "rejected", reason: "not_a_match" },
    ]);
    expect(await d.db.select().from(skills)).toHaveLength(0);
  });

  test("follows merged entries and refuses hidden ones", async () => {
    const d = deps();
    const [kept, merged] = await resolveTerms(d, "skill", ["Java", "JavaScript"]);
    const keptId = (kept as { id: string }).id;
    await d.db
      .update(skills)
      .set({ status: "merged", mergedInto: keptId })
      .where(eq(skills.id, (merged as { id: string }).id));

    await expect(resolveTerms(d, "skill", ["JavaScript"])).resolves.toMatchObject([
      { status: "matched", id: keptId },
    ]);

    await d.db.update(skills).set({ status: "hidden" }).where(eq(skills.id, keptId));
    await expect(resolveTerms(d, "skill", ["Java"])).resolves.toMatchObject([
      { status: "rejected" },
    ]);
  });

  test("limits new entries typed by one user in a day, but not matches", async () => {
    const d = deps();
    const [user] = await d.db.insert(users).values({ email: "a@example.com" }).returning();
    const terms = Array.from({ length: NEW_ENTRIES_PER_DAY + 1 }, (_, n) => `Skill number ${n}`);

    const results = await resolveTerms(d, "skill", terms, { createdBy: user!.id });

    expect(results.filter((r) => r.status === "matched")).toHaveLength(NEW_ENTRIES_PER_DAY);
    expect(results.at(-1)).toMatchObject({ status: "rejected", reason: "daily_limit" });
    // Roles count towards the same limit.
    await expect(
      resolveTerms(d, "role", ["Store Manager"], { createdBy: user!.id }),
    ).resolves.toMatchObject([{ reason: "daily_limit" }]);
    await expect(
      resolveTerms(d, "skill", [terms[0]!], { createdBy: user!.id }),
    ).resolves.toMatchObject([{ status: "matched" }]);
  });

  test("keeps skills and roles separate", async () => {
    const d = deps();
    await resolveTerms(d, "skill", ["Java"]);
    const [role] = await resolveTerms(d, "role", ["Java"]);
    expect(role).toMatchObject({ status: "matched", created: true });
    expect(await d.db.select().from(roles)).toHaveLength(1);
  });
});
