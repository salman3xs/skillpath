// Research from fixture job postings, with a scripted model in place of the real one.
import {
  jdRaw,
  jdSkills,
  researchRuns,
  roles,
  roleSkills,
  roleSkillSnapshots,
  skills,
  subtopicEvidence,
  subtopics,
  users,
  userSkills,
} from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { createFakeEmbeddings, createFakeLlm } from "@skillpath/llm/fake";
import type { LlmRequest } from "@skillpath/plugins";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mergeEntries } from "./admin";
import { rankSkills } from "./aggregate";
import { matchRoleJds, MAX_ROLE_JDS } from "./match";
import { resolveTerms } from "./resolve";
import { executeResearch, requestResearch } from "./run";
import { buildGraph } from "./subtopic-graph";
import { redactContacts } from "./text";

const now = new Date("2026-06-01T00:00:00Z");
let database: Awaited<ReturnType<typeof createTestDb>>;

// Which topics the scripted model drafts; changed to simulate a market change.
let topics = ["Cells and sheets", "Formulas", "Lookups", "Pivot tables", "Charts", "Macros"];

const json = (text: string) => JSON.parse(text.slice(text.search(/[[{]/)));

function answer({ system, prompt }: LlmRequest<unknown>): unknown {
  if (system.startsWith("You maintain a shared catalogue")) {
    return {
      results: json(prompt).map(
        (input: { index: number; term: string; candidates: { id: number; name: string }[] }) => {
          const same = input.candidates.find((c) => c.name === input.term);
          return {
            index: input.index,
            decision: same ? "same" : "new",
            candidate: same?.id ?? null,
            name: input.term,
            category: "other",
            volatility: "moderate",
            choices: [],
          };
        },
      ),
    };
  }
  if (system.startsWith("You decide which job titles")) {
    const { target, titles } = json(prompt);
    return {
      same: titles
        .filter((t: { title: string }) => t.title.includes(target))
        .map((t: { number: number }) => t.number),
    };
  }
  if (system.startsWith("You list the skills")) {
    return {
      postings: json(prompt).map((p: { index: number; text: string }) => ({
        index: p.index,
        skills: [...p.text.matchAll(/\[(need|plus): ([^\]]+)\]/g)].map((m) => ({
          term: m[2],
          required: m[1] === "need",
          level: "intermediate",
        })),
      })),
    };
  }
  if (prompt.includes("For each skill, write one sentence")) {
    return {
      reasons: json(prompt).map((s: { index: number; name: string }) => ({
        index: s.index,
        reason: `Uses ${s.name}.`,
      })),
    };
  }
  if (prompt.includes("most important learnable skills")) {
    return {
      skills: ["Lesson Planning", "Classroom Management"].map((name, i) => ({
        name,
        level: "beginner",
        importance: 0.9 - i * 0.1,
        reason: "Daily work.",
      })),
    };
  }
  if (prompt.includes("Break it into")) {
    return {
      subtopics: topics.map((name, i) => ({
        name,
        description: `About ${name}.`,
        level: i < 3 ? "beginner" : "intermediate",
        prerequisites: i ? [topics[i - 1]] : [],
        postings: i < 4 ? [0, 1, 99] : [],
      })),
    };
  }
  if (prompt.includes("teaches the same thing")) {
    return {
      matches: json(prompt).map(
        (s: { index: number; name: string; candidates: { id: number; name: string }[] }) => ({
          index: s.index,
          candidate:
            s.name === "Lookup functions"
              ? s.candidates.find((c) => c.name === "Lookups")!.id
              : null,
        }),
      ),
    };
  }
  throw new Error(`unexpected request: ${system}`);
}

const llm = createFakeLlm(answer);
const embeddings = createFakeEmbeddings();
let allowed = true;
const deps = () => ({
  db: database.db,
  llm,
  embeddings,
  usage: { canRun: async () => allowed },
  now: () => now,
});

async function research(kind: "role" | "skill", id: string) {
  const request = await requestResearch(deps(), { kind, id }, "IN");
  if (request.status !== "pending") throw new Error(request.status);
  return { runId: request.runId, result: await executeResearch(deps(), request.runId) };
}

const posting = (n: number, title: string, skillsText: string, country = "IN") => ({
  source: "test",
  title,
  company: `Company ${n % 3}`,
  country,
  text: `We are hiring. ${skillsText}`,
  hash: `hash-${title}-${n}`,
  lastSeenAt: now,
});

beforeAll(async () => {
  database = await createTestDb();
  await database.db.insert(jdRaw).values([
    // Six accountant postings: all need Excel, half need Tally, two mention GST as a plus.
    ...Array.from({ length: 6 }, (_, n) =>
      posting(
        n,
        n % 2 ? "Senior Accountant" : "Accountant",
        `[need: Microsoft Excel] ${n < 3 ? "[need: Tally]" : ""} ${n < 2 ? "[plus: GST Filing]" : ""}`,
      ),
    ),
    posting(10, "Warehouse Helper", "[need: Lifting]"),
    {
      ...posting(11, "Accountant", "[need: Old Software]"),
      lastSeenAt: new Date("2025-01-01"),
    },
  ]);
});
afterAll(() => database.close());

describe("ranking", () => {
  test("counts optional mentions half and each posting once", () => {
    const mention = (jdId: string, skillId: string, required: boolean) => ({
      jdId,
      skillId,
      required,
      level: null,
    });
    expect(
      rankSkills(
        [
          mention("1", "a", true),
          mention("1", "a", false),
          mention("2", "a", false),
          mention("1", "b", true),
        ],
        4,
      ),
    ).toMatchObject([
      { skillId: "a", weight: 0.375, jdCount: 2 },
      { skillId: "b", weight: 0.25, jdCount: 1 },
    ]);
  });
});

describe("subtopic graph", () => {
  test("drops loops, unknown references and duplicates, and orders prerequisites first", () => {
    const draft = (name: string, prerequisites: string[], postings: number[] = []) => ({
      name,
      description: "d",
      level: "beginner" as const,
      prerequisites,
      postings,
    });
    const graph = buildGraph(
      [
        draft("C", ["B"], [0]),
        draft("B", ["A", "Missing", "B"]),
        draft("A", ["C"], [0, 1, 7]),
        draft("a", [], [1]),
      ],
      ["jd0", "jd1"],
    );
    expect(graph.map((s) => s.name).sort()).toEqual(["A", "B", "C"]);
    const placed = new Set<string>();
    for (const s of graph) {
      expect(s.prerequisites.every((p) => placed.has(p))).toBe(true);
      placed.add(s.slug);
    }
    expect(graph.find((s) => s.slug === "a")).toMatchObject({
      jdIds: ["jd0", "jd1"],
      demandShare: 1,
      evidence: "jd",
    });
    expect(graph.find((s) => s.slug === "b")).toMatchObject({ evidence: "model", demandShare: 0 });
  });
});

describe("role and skill research", () => {
  let roleId: string;
  let excelId: string;

  test("a role's recommendation comes from matching postings, with a snapshot", async () => {
    const [role] = await resolveTerms(deps(), "role", ["Accountant"]);
    roleId = (role as { id: string }).id;

    const { result } = await research("role", roleId);
    expect(result).toBe("done");

    const { db } = database;
    const recommended = await db
      .select({ name: skills.name, row: roleSkills })
      .from(roleSkills)
      .innerJoin(skills, eq(skills.id, roleSkills.skillId))
      .orderBy(roleSkills.position);
    expect(recommended.map((r) => r.name)).toEqual(["Microsoft Excel", "Tally", "GST Filing"]);
    expect(recommended.map((r) => r.row.jdCount)).toEqual([6, 3, 2]);
    expect(recommended[0]!.row).toMatchObject({ weight: 1, evidence: "jd" });
    expect(recommended[0]!.row.reason).toBe("Uses Microsoft Excel.");
    expect(await db.select().from(roleSkillSnapshots)).toHaveLength(3);
    const [run] = await db.select().from(researchRuns);
    expect(run).toMatchObject({ status: "done", jdsFound: 6, jdsRelevant: 6 });
    excelId = recommended[0]!.row.skillId;

    // Fresh research is reused.
    await expect(requestResearch(deps(), { kind: "role", id: roleId }, "IN")).resolves.toEqual({
      status: "fresh",
    });
  });

  test("a posting is read only once", async () => {
    const before = llm.calls.filter((c) => c.system.startsWith("You list the skills")).length;
    await database.db.update(roles).set({ lastResearchedAt: null });
    await research("role", roleId);
    expect(llm.calls.filter((c) => c.system.startsWith("You list the skills"))).toHaveLength(before);
  });

  test("with too few postings the list comes from the model and is marked so", async () => {
    const [role] = await resolveTerms(deps(), "role", ["School Teacher"]);
    const id = (role as { id: string }).id;
    await research("role", id);
    const rows = await database.db.select().from(roleSkills).where(eq(roleSkills.roleId, id));
    expect(rows.map((r) => [r.evidence, r.jdCount])).toEqual([
      ["model", 0],
      ["model", 0],
    ]);
  });

  test("a skill becomes an ordered set of subtopics backed by postings", async () => {
    await research("skill", excelId);
    const rows = await database.db.select().from(subtopics).orderBy(subtopics.orderIndex);
    expect(rows.map((r) => r.name)).toEqual(topics);
    expect(rows[0]!.prerequisites).toEqual([]);
    expect(rows[1]!.prerequisites).toEqual([rows[0]!.id]);
    expect(rows[0]!.demandShare).toBeCloseTo(2 / 6);
    expect(rows[5]!.evidence).toBe("model");
    expect((await database.db.select().from(subtopicEvidence)).length).toBe(8);
    const [skill] = await database.db.select().from(skills).where(eq(skills.id, excelId));
    expect(skill).toMatchObject({ status: "active", researchVersion: 1 });
  });

  test("a refresh keeps ids and retires a topic only after two misses", async () => {
    const { db } = database;
    const before = await db.select().from(subtopics);
    const idOf = (name: string) => before.find((r) => r.name === name)!.id;

    // "Lookups" is reworded, "Macros" disappears and "Dashboards" is new.
    topics = ["Cells and sheets", "Formulas", "Lookup functions", "Pivot tables", "Charts", "Dashboards"];
    const refresh = async () => {
      await db.update(skills).set({ lastResearchedAt: null });
      expect((await research("skill", excelId)).result).toBe("done");
      return db.select().from(subtopics);
    };

    const first = await refresh();
    expect(first).toHaveLength(7);
    expect(first.find((r) => r.id === idOf("Lookups"))!.name).toBe("Lookup functions");
    expect(first.find((r) => r.id === idOf("Formulas"))!.name).toBe("Formulas");
    expect(first.find((r) => r.id === idOf("Macros"))).toMatchObject({
      status: "active",
      missedRefreshes: 1,
    });

    const second = await refresh();
    expect(second).toHaveLength(7);
    expect(second.find((r) => r.id === idOf("Macros"))!.status).toBe("retired");
  });

  test("a failure is recorded, and the daily limit stops new research", async () => {
    const [skill] = await database.db
      .select()
      .from(skills)
      .where(eq(skills.name, "Tally"));
    topics = ["Only one"];
    const { runId, result } = await research("skill", skill!.id);
    expect(result).toBe("failed");
    const [run] = await database.db.select().from(researchRuns).where(eq(researchRuns.id, runId));
    expect(run!.error).toContain("usable subtopics");

    allowed = false;
    await expect(
      requestResearch(deps(), { kind: "skill", id: skill!.id }, "IN"),
    ).resolves.toEqual({ status: "limit" });
    allowed = true;
  });

  test("merging two skills moves their links without duplicating any", async () => {
    const { db } = database;
    const find = async (name: string) =>
      (await db.select().from(skills).where(eq(skills.name, name)))[0]!;
    const excel = await find("Microsoft Excel");
    const tally = await find("Tally");
    const [user] = await db.insert(users).values({ email: "m@example.com" }).returning();
    await db.insert(userSkills).values(
      [excel.id, tally.id].map((skillId) => ({
        userId: user!.id,
        skillId,
        level: "beginner" as const,
        source: "self" as const,
      })),
    );

    await mergeEntries(db, "skill", tally.id, excel.id);

    expect(await db.select().from(userSkills)).toMatchObject([{ skillId: excel.id }]);
    expect(await db.select().from(jdSkills).where(eq(jdSkills.skillId, tally.id))).toHaveLength(0);
    expect(
      await db.select().from(roleSkills).where(eq(roleSkills.skillId, excel.id)),
    ).toHaveLength(1);
    await expect(resolveTerms(deps(), "skill", ["Tally"])).resolves.toMatchObject([
      { status: "matched", id: excel.id },
    ]);
  });
});

describe("widening the search", () => {
  test("keeps the local postings and adds foreign ones after them", async () => {
    await database.db.insert(jdRaw).values([
      posting(20, "Store Auditor", "Audit stores."),
      ...Array.from({ length: 60 }, (_, n) => posting(30 + n, "Store Auditor", "Audit.", "US")),
    ]);
    const { ids } = await matchRoleJds(
      deps(),
      { id: "00000000-0000-0000-0000-000000000000", name: "Store Auditor", aliases: [] },
      "IN",
    );
    const [local] = await database.db.select().from(jdRaw).where(eq(jdRaw.hash, "hash-Store Auditor-20"));
    expect(ids).toHaveLength(MAX_ROLE_JDS);
    expect(ids[0]).toBe(local!.id);
  });
});

describe("removing contact details", () => {
  test("removes emails, links and phone numbers but keeps years", () => {
    const text =
      "Mail priya.k+jobs@mail.co.in or call +91 98765 43210. See linkedin.com/in/priya. Worked 2019 - 2023, sold 1,200 units.";
    expect(redactContacts(text)).toBe(
      "Mail [email] or call [phone]. See [link] Worked 2019 - 2023, sold 1,200 units.",
    );
  });
});
