import { describe, expect, test } from "vitest";
import { draftedCard, usableCards } from "./cards";

const card = (value: object) => draftedCard.parse({ meaning: "A plain meaning.", ...value });

describe("lesson cards", () => {
  test("a term needs a sentence that uses it and a meaning that does not", () => {
    const kept = usableCards([
      card({ kind: "term", front: "LOP", example: "Mark those days as LOP." }),
      card({ kind: "term", front: "Escalate", example: "I will pass it up." }),
      card({ kind: "term", front: "Probation", meaning: "Your probation.", example: "On probation." }),
      card({ kind: "term", front: "lop", example: "A second lop card." }),
    ]);
    expect(kept.map((c) => c.front)).toEqual(["LOP"]);
  });

  test("drops buzzwords, unchanged messages and extra AI cards", () => {
    const prompt = "Act as a payroll clerk. Explain [topic] to a new joiner in five lines.";
    const kept = usableCards([
      card({ kind: "term", front: "Synergy", example: "We need synergy." }),
      card({ kind: "message", front: "Late report", weak: "Send it.", example: "Send it." }),
      card({ kind: "ai", front: "No checks", example: prompt }),
      card({ kind: "ai", front: "Explain a payslip", example: prompt, verify: ["a", "b"] }),
      card({ kind: "ai", front: "Another", example: prompt, verify: ["a", "b"] }),
    ]);
    expect(kept.map((c) => c.front)).toEqual(["Explain a payslip"]);
  });
});
