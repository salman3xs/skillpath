import { createFakeLlm } from "@skillpath/llm/fake";
import { describe, expect, test } from "vitest";
import { checkLesson, type Draft } from "./verify";

const draft: Draft = {
  title: "t",
  body: "b",
  takeaway: "k",
  scenario: { situation: "s", choices: [] },
  task: "t",
  cards: [
    {
      kind: "term",
      front: "LOP",
      meaning: "Unpaid leave.",
      example: "Mark it as LOP.",
      weak: "",
      verify: [],
    },
  ],
  interview: { question: "q", answer: "a" },
  simpler: "s",
  example: "e",
  questions: [0, 1, 2, 3, 2].map((correctIndex, i) => ({
    question: `q${i}`,
    options: ["a", "b", "c", "d"],
    correctIndex,
    explanation: "x",
  })),
};

/** A checker that gives these answers and finds these problems. */
const checker = (answers: number[], severity?: "serious" | "minor") =>
  createFakeLlm(({ prompt }) =>
    prompt.startsWith("Answer each question")
      ? {
          answers: answers.map((answer, index) => ({ index, answer, clear: true })),
          matches: [{ meaning: 0, term: "LOP" }],
        }
      : { issues: severity ? [{ where: "body", problem: "p", severity }] : [] },
  );

describe("lesson check", () => {
  test("drops a question the checker answers differently", async () => {
    const result = await checkLesson(checker([0, 1, 2, 3, 0]), "x", "IN", draft, 4);
    expect(result.passed).toBe(true);
    expect(result.questions).toHaveLength(4);
    expect(result.checks.droppedQuestions).toBe(1);
  });

  test("fails when too few questions hold up", async () => {
    const result = await checkLesson(checker([1, 1, 2, 3, 0]), "x", "IN", draft, 4);
    expect(result.passed).toBe(false);
  });

  test("keeps a term only when its meaning leads back to it", async () => {
    const key = [0, 1, 2, 3, 2];
    expect((await checkLesson(checker(key), "x", "IN", draft, 4)).cards).toHaveLength(1);
    const lost = createFakeLlm(({ prompt }) =>
      prompt.startsWith("Answer each question") ? { answers: [] } : { issues: [] },
    );
    expect((await checkLesson(lost, "x", "IN", draft, 4)).cards).toHaveLength(0);
  });

  test("a serious problem fails it, a minor one does not", async () => {
    const key = [0, 1, 2, 3, 2];
    expect((await checkLesson(checker(key, "serious"), "x", "IN", draft, 4)).passed).toBe(false);
    expect((await checkLesson(checker(key, "minor"), "x", "IN", draft, 4)).passed).toBe(true);
  });
});
