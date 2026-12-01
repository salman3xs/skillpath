import { describe, expect, test } from "vitest";
import { addDays, planQueue, type PlanInput, type PlanSkill } from "./planner";

const topic = (
  id: string,
  level: "beginner" | "intermediate" | "advanced" = "beginner",
  extra: { demandShare?: number; orderIndex?: number; prerequisites?: string[] } = {},
) => ({ id, level, demandShare: 0, orderIndex: 0, prerequisites: [], ...extra });

const skill = (
  skillId: string,
  subtopics: PlanSkill["subtopics"],
  userLevel: PlanSkill["userLevel"] = null,
): PlanSkill => ({ skillId, name: skillId, userLevel, subtopics });

const plan = (input: Partial<PlanInput>) =>
  planQueue({
    targets: [],
    progress: [],
    reviewable: [],
    today: "2026-03-30",
    learnedToday: false,
    learnedCount: 0,
    ...input,
  });
const order = (result: ReturnType<typeof planQueue>) =>
  result.items.filter((i) => i.kind === "new").map((i) => i.subtopicId);

describe("daily order", () => {
  test("prerequisites, then level, then demand, then drafted order", () => {
    const topics = [
      topic("advanced", "advanced", { demandShare: 1 }),
      topic("later", "beginner", { orderIndex: 2 }),
      topic("wanted", "beginner", { demandShare: 0.9, orderIndex: 3 }),
      topic("earlier", "beginner", { orderIndex: 1 }),
      topic("needs-advanced", "beginner", { demandShare: 1, prerequisites: ["advanced"] }),
    ];
    const result = plan({ targets: [{ targetId: "t", skills: [skill("s", topics)] }] });
    expect(order(result)).toEqual(["wanted", "earlier", "later", "advanced", "needs-advanced"]);
    expect(result.items.map((i) => i.date)).toEqual([
      "2026-03-30",
      "2026-03-31",
      "2026-04-01",
      "2026-04-02",
      "2026-04-03",
    ]);
  });

  test("follows the user's skill order and skips topics below their level", () => {
    const targets = [
      {
        targetId: "t",
        skills: [
          skill("first", [topic("a1"), topic("a2", "intermediate")], "intermediate"),
          skill("second", [topic("b1")]),
        ],
      },
    ];
    expect(order(plan({ targets }))).toEqual(["a2", "b1"]);

    // A failed quiz removes the assumption that a lower topic is known.
    const failed = [{ subtopicId: "a1", learned: false, needsLearning: true, reviewDate: null }];
    expect(order(plan({ targets, progress: failed }))).toEqual(["a1", "a2", "b1"]);
  });

  test("gives one new topic a day, none today once one is learned", () => {
    const targets = [{ targetId: "t", skills: [skill("s", [topic("x"), topic("y")])] }];
    const result = plan({ targets, learnedToday: true });
    expect(result.items.map((i) => i.date)).toEqual(["2026-03-31", "2026-04-01"]);
  });

  test("takes turns between roles and never plans a shared topic twice", () => {
    const shared = skill("shared", [topic("s1")]);
    const targets = [
      { targetId: "one", skills: [shared, skill("a", [topic("a1"), topic("a2")])] },
      { targetId: "two", skills: [shared, skill("b", [topic("b1"), topic("b2")])] },
    ];
    expect(order(plan({ targets }))).toEqual(["s1", "b1", "a1", "b2", "a2"]);
    expect(plan({ targets, learnedCount: 1 }).items[0]!.targetId).toBe("two");
  });

  test("waits for a skill still being researched, unless its research failed", () => {
    const pending = skill("pending", []);
    const targets = [{ targetId: "t", skills: [pending, skill("next", [topic("n1")])] }];
    expect(plan({ targets })).toEqual({
      items: [],
      waiting: [{ targetId: "t", skillId: "pending" }],
    });
    pending.unavailable = true;
    expect(order(plan({ targets }))).toEqual(["n1"]);
  });

  test("lists reviews that are due, overdue ones today", () => {
    const review = (subtopicId: string, reviewDate: string) => ({
      subtopicId,
      learned: true,
      needsLearning: false,
      reviewDate,
    });
    const reviewable = ["old", "soon", "far"].map((subtopicId) => ({
      targetId: "t",
      subtopicId,
      level: "beginner" as const,
    }));
    const result = plan({
      reviewable,
      progress: [
        review("old", "2026-03-01"),
        review("soon", "2026-04-02"),
        review("far", addDays("2026-03-30", 21)),
      ],
    });
    expect(result.items.map((i) => [i.subtopicId, i.date, i.kind])).toEqual([
      ["old", "2026-03-30", "review"],
      ["soon", "2026-04-02", "review"],
    ]);
  });

  test("is the same every time", () => {
    const targets = [
      { targetId: "t", skills: [skill("s", [topic("q"), topic("p"), topic("r")])] },
    ];
    expect(plan({ targets })).toEqual(plan({ targets: structuredClone(targets) }));
    expect(order(plan({ targets }))).toEqual(["p", "q", "r"]);
  });
});
