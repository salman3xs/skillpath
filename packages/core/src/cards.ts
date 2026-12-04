/**
 * The cards under a lesson: how to talk about the topic at work and how to ask an AI tool for
 * help with it. Which kinds appear, and how many, depends on the skill.
 */
import type { LessonCard } from "@skillpath/db";
import { z } from "zod";

export const CARD_KINDS = ["term", "message", "question", "ai"] as const;

/** The most of each kind a lesson keeps. */
const LIMIT: Record<LessonCard["kind"], number> = { term: 5, message: 1, question: 2, ai: 1 };

/** Office filler that is not worth teaching. */
const BANNED = [
  "synergy",
  "circle back",
  "low-hanging fruit",
  "move the needle",
  "touch base",
  "paradigm shift",
  "think outside the box",
];

export const draftedCard = z.object({
  kind: z.enum(CARD_KINDS),
  front: z.string().min(1).max(200),
  meaning: z.string().min(1).max(400),
  example: z.string().max(600).default(""),
  weak: z.string().max(400).default(""),
  verify: z.array(z.string().max(300)).default([]),
});

export const cardInstructions = [
  "- cards: 3 to 8 cards that help the learner use this topic at work. Choose the kinds and the number that suit this skill; a hands-on skill may need only a few, a skill full of technical words more.",
  '  kind "term" (0 to 5): front is a word or abbreviation colleagues really use for this topic; meaning is one plain sentence that does not use the term; example is something a colleague might say, containing the term exactly as written in front.',
  '  kind "message" (0 or 1): front is a short work situation; weak is a vague message someone might send; example is a clearer version; meaning says why it is clearer.',
  '  kind "question" (0 to 2): front is a question to ask a colleague when unsure; meaning says what the answer will tell you.',
  '  kind "ai" (exactly 1): front is something an AI tool can help with for this topic; example is a prompt to type, giving the role, the context, the task and the wanted format, with [square brackets] for private details and no real names. The prompt must end by asking the AI to list its assumptions, say what it is not sure of, and say where each fact can be checked. meaning says what could go wrong if the answer is used unchecked. verify is 3 or 4 short steps to check the answer without trusting the AI: the real source or person to compare with for this topic, something to try on a small or made-up case, and a sign that the answer is wrong. Asking the AI whether it is right is not a check. Do not give web addresses.',
  "  Use words people at work in many countries really use. Never general buzzwords. Do not invent abbreviations. If unsure a term is used, leave it out: fewer correct cards are better.",
].join("\n");

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const mentions = (text: string, term: string) => ` ${squash(text)}`.includes(` ${squash(term)}`);

/** Drops cards that break a rule that can be checked without a model. */
export function usableCards(cards: z.infer<typeof draftedCard>[]): LessonCard[] {
  const seen = new Set<string>();
  const count = new Map<string, number>();
  const kept: LessonCard[] = [];
  for (const card of cards) {
    const front = card.front.trim();
    const example = card.example.trim();
    const weak = card.weak.trim();
    const meaning = card.meaning.trim();
    const verify = card.verify.map((step) => step.trim()).filter(Boolean).slice(0, 4);
    const key = `${card.kind}:${squash(front)}`;
    if (!squash(front) || seen.has(key)) continue;
    if (BANNED.some((word) => mentions(`${front} ${example}`, word))) continue;
    // The sentence must show the term in use, and the meaning must not lean on it.
    if (card.kind === "term" && (!mentions(example, front) || mentions(meaning, front))) continue;
    if (card.kind === "message" && (!example || !weak || squash(example) === squash(weak))) continue;
    // A prompt without a way to check its answer teaches the wrong habit.
    if (card.kind === "ai" && (example.length < 40 || verify.length < 2)) continue;
    const used = count.get(card.kind) ?? 0;
    if (used >= LIMIT[card.kind]) continue;
    seen.add(key);
    count.set(card.kind, used + 1);
    kept.push({
      kind: card.kind,
      front,
      meaning,
      ...(example ? { example } : {}),
      ...(card.kind === "message" ? { weak } : {}),
      ...(card.kind === "ai" ? { verify } : {}),
    });
  }
  return kept;
}
