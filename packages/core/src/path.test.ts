// The whole skill path against a real database, with research results written directly.
import { checkView, targetView, today as todayShape } from "@skillpath/api-contract";
import {
  pathItems,
  quizQuestions,
  researchRuns,
  resumes,
  roles,
  roleSkills,
  roleSkillSnapshots,
  skills,
  subtopics,
  userPathSkills,
  users,
  userSkills,
  userSubtopicProgress,
  userTargets,
} from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareMarket, decideCheck, getCheck, startCheck } from "./check";
import type { JobQueue } from "./jobs";
import { addPastedJd } from "./pasted";
import {
  confirmTarget,
  createTarget,
  editPath,
  getTargetView,
  removeTarget,
  suggestRoles,
} from "./path";
import { createFakeLlm } from "@skillpath/llm/fake";
import { getLesson, submitQuiz } from "./lesson";
import { getSettings, registerToken, sendDueReminders, updateSettings } from "./notifications";
import { completeItem, getToday, recordQuizRound } from "./progress";

let database: Awaited<ReturnType<typeof createTestDb>>;
let clock = new Date("2026-01-05T06:00:00Z");
const sent: { name: string; data: unknown }[] = [];
const queue: JobQueue = {
  send: async (name, data) => (sent.push({ name, data }), "job"),
  find: async () => null,
};
const deps = () => ({
  db: database.db,
  usage: { canRun: async () => true },
  queue,
  now: () => clock,
});
const day = (days: number) => (clock = new Date(clock.getTime() + days * 86_400_000));

let userId: string;
let roleId: string;
const skillIds: Record<string, string> = {};

/** Finishes the waiting role research with these weights, as the worker would. */
async function researched(weights: Record<string, number>) {
  const { db } = database;
  const [run] = await db
    .update(researchRuns)
    .set({ status: "done", jdsRelevant: 20 })
    .where(and(eq(researchRuns.roleId, roleId), eq(researchRuns.status, "queued")))
    .returning();
  await db.delete(roleSkills).where(eq(roleSkills.roleId, roleId));
  const rows = Object.entries(weights).map(([name, weight], position) => ({
    roleId,
    skillId: skillIds[name]!,
    weight,
    position,
    jdCount: Math.round(weight * 20),
    requiredLevel: "intermediate" as const,
    evidence: "jd" as const,
    reason: `About ${name}`,
  }));
  await db.insert(roleSkills).values(rows);
  await db.insert(roleSkillSnapshots).values(
    rows.map((r) => ({
      researchRunId: run!.id,
      roleId,
      skillId: r.skillId,
      weight: r.weight,
      requiredLevel: r.requiredLevel,
    })),
  );
  await db.update(roles).set({ status: "active", lastResearchedAt: clock });
  return run!.id;
}

beforeAll(async () => {
  database = await createTestDb();
  const { db } = database;
  const [user] = await db.insert(users).values({ email: "p@example.com" }).returning();
  userId = user!.id;
  const [role] = await db
    .insert(roles)
    .values({ slug: "accountant", name: "Accountant" })
    .returning();
  roleId = role!.id;

  for (const name of ["Excel", "Tally", "GST", "Audit", "Analytics"]) {
    const [skill] = await db
      .insert(skills)
      .values({ slug: name.toLowerCase(), name, status: "active", lastResearchedAt: clock })
      .returning();
    skillIds[name] = skill!.id;
    await db.insert(subtopics).values(
      (["beginner", "intermediate"] as const).map((level, i) => ({
        skillId: skill!.id,
        slug: `${name}-${i}`.toLowerCase(),
        name: `${name} ${i + 1}`,
        description: "d",
        level,
        orderIndex: i,
        evidence: "jd" as const,
      })),
    );
  }
  // The user already knows Excel well and has some GST.
  await db.insert(userSkills).values([
    { userId, skillId: skillIds.Excel!, level: "advanced", source: "resume" },
    { userId, skillId: skillIds.GST!, level: "beginner", source: "resume" },
  ]);
});
afterAll(() => database.close());

let targetId: string;
const statuses = async () =>
  (await getTargetView(database.db, userId, targetId, clock)).skills.map((s) => `${s.name}:${s.status}`);
const today = () => getToday(deps(), userId);
const topics = (items: { topic: string }[]) => items.map((i) => i.topic);

describe("choosing a role", () => {
  test("needs a confirmed resume", async () => {
    await expect(createTarget(deps(), userId, roleId)).rejects.toThrow("confirm your skills");
    await database.db.insert(resumes).values({
      userId,
      status: "parsed",
      confirmedAt: clock,
      parsedJson: { suggestedRoles: ["Finance Manager"] },
    });
  });

  test("starts research, then recommends a path with known skills marked", async () => {
    const created = await createTarget(deps(), userId, roleId);
    targetId = created.id;
    expect(created.research).toBe("pending");
    expect(sent.at(-1)!.name).toBe("research");
    expect((await getTargetView(database.db, userId, targetId, clock)).state).toBe("researching");

    await researched({ Excel: 0.9, Tally: 0.7, GST: 0.5, Audit: 0.3 });

    const view = await getTargetView(database.db, userId, targetId, clock);
    expect(view.state).toBe("ready");
    expect(view.skills[0]).toMatchObject({ name: "Excel", status: "known", share: 0.9 });
    expect(await statuses()).toEqual([
      "Excel:known",
      "Tally:queued",
      "GST:queued",
      "Audit:queued",
    ]);
    // Nothing is planned until the user confirms.
    expect(await database.db.select().from(pathItems)).toHaveLength(0);
  });
});

describe("editing and learning", () => {
  test("the queue follows the user's own order", async () => {
    await editPath(deps(), userId, targetId, {
      type: "move",
      skillId: skillIds.GST!,
      by: -1,
    });
    await editPath(deps(), userId, targetId, {
      type: "status",
      skillId: skillIds.Audit!,
      status: "removed",
    });
    await editPath(deps(), userId, targetId, { type: "add", skillId: skillIds.Analytics! });
    expect(await statuses()).toEqual([
      "Excel:known",
      "GST:queued",
      "Tally:queued",
      "Analytics:queued",
      "Audit:removed",
    ]);
    await confirmTarget(deps(), userId, targetId);

    const now = await today();
    expect(topics(now.due)).toEqual(["GST 1"]);
    expect(topics(now.upcoming)).toEqual(["GST 2", "Tally 1", "Tally 2", "Analytics 1"]);
  });

  test("allows one new topic a day and keeps item ids across reloads", async () => {
    const first = await today();
    expect((await today()).due[0]!.id).toBe(first.due[0]!.id);
    await expect(completeItem(deps(), userId, first.upcoming[0]!.id)).rejects.toThrow("later day");

    // The lesson is written once, and the answers stay hidden until the quiz is done.
    const written = {
      title: "GST basics",
      body: "Goods and services tax is collected at each step of a sale. ".repeat(6),
      takeaway: "Tax is charged at every step.",
      scenario: {
        situation: "A customer asks about tax.",
        choices: [
          { text: "Explain it", outcome: "Good.", best: true },
          { text: "Guess", outcome: "Bad.", best: false },
          { text: "Ignore", outcome: "Worse.", best: false },
        ],
      },
      task: "Find a bill and read its tax line.",
      cards: [
        {
          kind: "term",
          front: "GSTIN",
          meaning: "The registration number of a business.",
          example: "Please send your GSTIN.",
        },
      ],
      interview: { question: "What is GST?", answer: "A tax on supply." },
      simpler: "Tax at each sale.",
      example: "A bakery.",
      questions: Array.from({ length: 6 }, (_, n) => ({
        question: `Question ${n + 1}?`,
        options: ["Right", "Wrong A", "Wrong B", "Wrong C"],
        correctIndex: 0,
        explanation: "Because.",
      })),
    };
    // The checker agrees with the key except on the last question.
    const llm = createFakeLlm(({ prompt }) => {
      if (prompt.startsWith("Answer each question")) {
        const asked: { index: number; options: string[] }[] = JSON.parse(prompt.split("\n").at(-1)!);
        return {
          answers: asked.map((q) => ({
            index: q.index,
            answer: q.options.indexOf("Right"),
            clear: q.index < 5,
          })),
          matches: [{ meaning: 0, term: "GSTIN" }],
        };
      }
      return prompt.startsWith("Topic:") ? { issues: [] } : written;
    });
    const lessonDeps = { ...deps(), llm };
    const lesson = await getLesson(lessonDeps, userId, first.due[0]!.id);
    await getLesson(lessonDeps, userId, first.due[0]!.id);
    // Written once: one call to write and two to check.
    expect(llm.calls).toHaveLength(3);
    expect(lesson.done).toBe(false);
    expect(lesson.questions).toHaveLength(4);
    expect(lesson.questions[0]).not.toHaveProperty("correctIndex");
    await expect(submitQuiz(lessonDeps, userId, first.due[0]!.id, {})).rejects.toThrow("Answer every");

    const rows = await database.db.select().from(quizQuestions);
    const pick = (right: boolean) =>
      Object.fromEntries(
        lesson.questions.map((q) => {
          const answer = rows.find((r) => r.id === q.id)!.correctIndex;
          return [q.id, right ? answer : (answer + 1) % 4];
        }),
      );
    const result = await submitQuiz(lessonDeps, userId, first.due[0]!.id, pick(false));
    expect(result.correct).toBe(0);
    const [mastery] = await database.db.select().from(userSubtopicProgress);
    expect(mastery!.mastery).toBe(0);
    const finished = await getLesson(lessonDeps, userId, first.due[0]!.id);
    expect(finished.done).toBe(true);
    expect(finished.questions.map((q) => q.id)).toEqual(lesson.questions.map((q) => q.id));
    expect(finished.questions[0]).toHaveProperty("explanation");
    await expect(submitQuiz(lessonDeps, userId, first.due[0]!.id, pick(true))).rejects.toThrow(
      "already finished",
    );

    const after = await today();
    expect(after.learnedToday).toBe(true);
    expect(after.due).toEqual([]);
    expect(after.upcoming[0]!.topic).toBe("GST 2");
    await expect(completeItem(deps(), userId, first.due[0]!.id)).rejects.toThrow("no longer");
    expect(await statuses()).toContain("GST:learning");
  });

  test("brings back reviews after 1, 7, 21 and 60 days", async () => {
    const learned = new Date(clock);
    const dates: number[] = [];
    for (let stage = 0; stage < 4; stage++) {
      const [progress] = await database.db.select().from(userSubtopicProgress);
      dates.push(
        Math.round((progress!.nextReviewAt!.getTime() - learned.getTime()) / 86_400_000),
      );
      clock = new Date(progress!.nextReviewAt!);
      const review = (await today()).due.find((i) => i.kind === "review")!;
      expect(review.topic).toBe("GST 1");
      await completeItem(deps(), userId, review.id);
    }
    expect(dates).toEqual([1, 7, 21, 60]);
    const [done] = await database.db.select().from(userSubtopicProgress);
    expect(done!.nextReviewAt).toBeNull();
    clock = new Date(learned);
  });

  test("a failed quiz puts an assumed-known topic back", async () => {
    // The user holds Tally at intermediate, so its beginner topic is skipped.
    await database.db
      .insert(userSkills)
      .values({ userId, skillId: skillIds.Tally!, level: "intermediate", source: "self" });
    day(1);
    const before = await today();
    expect(topics([...before.due, ...before.upcoming])).not.toContain("Tally 1");

    const [tally1] = await database.db.select().from(subtopics).where(eq(subtopics.name, "Tally 1"));
    await recordQuizRound(deps(), userId, tally1!.id, [false, false, true]);

    const after = await today();
    const planned = [...after.due, ...after.upcoming].filter((i) => i.kind === "new");
    expect(topics(planned).slice(0, 3)).toEqual(["GST 2", "Tally 1", "Tally 2"]);
  });

  test("a weak topic is reviewed the next day", async () => {
    const [gst1] = await database.db.select().from(subtopics).where(eq(subtopics.name, "GST 1"));
    await recordQuizRound(deps(), userId, gst1!.id, [false]);
    await recordQuizRound(deps(), userId, gst1!.id, [true]);
    const [progress] = await database.db
      .select()
      .from(userSubtopicProgress)
      .where(eq(userSubtopicProgress.subtopicId, gst1!.id));
    expect(progress).toMatchObject({ mastery: 0.15, quizRounds: 3 });
    expect(progress!.nextReviewAt!.getTime()).toBe(clock.getTime() + 86_400_000);
  });
});

describe("daily reminders", () => {
  test("go out once a day, at the chosen time, to devices that still work", async () => {
    const saved = clock;
    const base = new Date(saved);
    // 09:00 in the default zone (Asia/Kolkata) is 03:30 UTC.
    const at = (hour: number, minute: number, plusDays = 1) =>
      new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + plusDays, hour, minute));
    const sentTo: { token: string; title: string }[] = [];
    const notifier = {
      send: async (token: string, message: { title: string }) => {
        if (token === "dead") return "invalid" as const;
        sentTo.push({ token, title: message.title });
        return "sent" as const;
      },
    };
    const run = (when: Date) =>
      sendDueReminders({ db: database.db, notifier, queue, usage: deps().usage, now: () => when } as never);

    await registerToken(database.db, userId, "good", "web");
    await registerToken(database.db, userId, "dead", "android");
    expect((await getSettings(database.db, userId)).devices).toBe(2);

    expect(await run(at(3, 0))).toBe(0);
    expect(await run(at(4, 0))).toBe(1);
    expect(sentTo.map((s) => s.token)).toEqual(["good"]);
    // The dead device is forgotten, and the same day is not reminded twice.
    expect((await getSettings(database.db, userId)).devices).toBe(1);
    expect(await run(at(5, 0))).toBe(0);

    await updateSettings(database.db, userId, { notifyTime: "08:00" });
    expect(await run(at(4, 0, 2))).toBe(1);
    await updateSettings(database.db, userId, { paused: true });
    expect(await run(at(4, 0, 3))).toBe(0);
    await expect(updateSettings(database.db, userId, { notifyTime: "25:00" })).rejects.toThrow("such as");
    await expect(updateSettings(database.db, userId, { timezone: "Mars/Base" })).rejects.toThrow("recognised");
    await updateSettings(database.db, userId, { paused: false, notifyTime: "09:00" });
    clock = saved;
  });
});

describe("the quarterly check", () => {
  test("compares weights by the rules", () => {
    expect(
      compareMarket(
        [
          { skillId: "up", weight: 0.2 },
          { skillId: "slightly", weight: 0.2 },
          { skillId: "gone", weight: 0.5 },
          { skillId: "left-out", weight: 0.4 },
        ],
        [
          { skillId: "up", weight: 0.35 },
          { skillId: "slightly", weight: 0.3 },
          { skillId: "left-out", weight: 0.9 },
          { skillId: "fresh", weight: 0.6 },
        ],
        [
          { skillId: "up", status: "queued" },
          { skillId: "slightly", status: "queued" },
          { skillId: "gone", status: "learning" },
          { skillId: "left-out", status: "removed" },
        ],
      ),
    ).toEqual([
      { type: "new", skillId: "fresh", weight: 0.6 },
      { type: "rising", skillId: "up", weight: 0.35, from: 0.2 },
      { type: "dropped", skillId: "gone", from: 0.5 },
    ]);
  });

  test("is offered after 90 days and applies only what is accepted from new research", async () => {
    day(95);
    expect((await today()).targets[0]!.checkDue).toBe(true);

    // The market has moved: GST has gone, Audit is rising and Analytics is newly asked for.
    await database.db.delete(userPathSkills).where(
      and(
        eq(userPathSkills.targetId, targetId),
        eq(userPathSkills.skillId, skillIds.Analytics!),
      ),
    );
    // Research does not expire by itself; it is asked for again by clearing its date.
    await database.db.update(roles).set({ lastResearchedAt: null });
    const check = await startCheck(deps(), userId, targetId);
    expect((await getCheck(deps(), userId, check.id)).state).toBe("researching");
    await researched({ Excel: 0.9, Tally: 0.9, Analytics: 0.8, Audit: 0.6 });

    const view = await getCheck(deps(), userId, check.id);
    expect(view.changes.map((c) => `${c.type}:${c.name}`).sort()).toEqual([
      "dropped:GST",
      "new:Analytics",
      "rising:Tally",
    ]);
    const before = await statuses();

    // Looking changes nothing.
    expect(await statuses()).toEqual(before);

    await decideCheck(deps(), userId, check.id, [skillIds.Analytics!]);

    const after = await statuses();
    expect(after).toContain("Analytics:queued");
    expect(after).toContain("GST:learning"); // dropping it was ignored
    expect(after.filter((s) => !s.startsWith("Analytics"))).toEqual(before);
    const [target] = await database.db.select().from(userTargets);
    expect(target!.nextCheckAt!.getTime()).toBe(clock.getTime() + 90 * 86_400_000);
    // Progress is kept.
    expect((await database.db.select().from(userSubtopicProgress)).length).toBeGreaterThan(0);
    await expect(decideCheck(deps(), userId, check.id, [])).rejects.toThrow("already answered");
  });

  test("says when nothing changed", async () => {
    const check = await startCheck(deps(), userId, targetId);
    await expect(getCheck(deps(), userId, check.id)).resolves.toMatchObject({
      state: "ready",
      decided: true,
      changes: [],
    });
  });
});

describe("other rules", () => {
  test("answers have the shapes the app expects", async () => {
    const wire = (value: unknown) => JSON.parse(JSON.stringify(value));
    expect(() => targetView.parse(wire({}))).toThrow();
    targetView.parse(wire(await getTargetView(database.db, userId, targetId, clock)));
    todayShape.parse(wire(await today()));
    const check = await startCheck(deps(), userId, targetId);
    checkView.parse(wire(await getCheck(deps(), userId, check.id)));
  });


  test("keeps one user's path away from another", async () => {
    const [other] = await database.db
      .insert(users)
      .values({ email: "other@example.com" })
      .returning();
    await expect(getTargetView(database.db, other!.id, targetId)).rejects.toThrow("not on your");
    await expect(confirmTarget(deps(), other!.id, targetId)).rejects.toThrow();
  });

  test("offers a retry when research never finishes", async () => {
    const [stuck] = await database.db
      .insert(roles)
      .values({ slug: "auditor", name: "Auditor" })
      .returning();
    const { id } = await createTarget(deps(), userId, stuck!.id);
    const at = (minutes: number) => new Date(clock.getTime() + minutes * 60_000);
    expect((await getTargetView(database.db, userId, id, at(5))).state).toBe("researching");
    expect((await getTargetView(database.db, userId, id, at(31))).state).toBe("failed");
    await removeTarget(deps(), userId, id);
  });

  test("suggests roles the resume points to", async () => {
    await expect(suggestRoles(database.db, userId)).resolves.toEqual(["Finance Manager"]);
  });

  test("adds a pasted job description with contacts removed", async () => {
    const text = `Accountant needed. Send your resume to hr@firm.in or 98765 43210. ${"Close the books. ".repeat(20)}`;
    await addPastedJd(deps(), userId, targetId, { title: "Accountant", text });
    const { jdRaw } = await import("@skillpath/db");
    const [saved] = await database.db.select().from(jdRaw);
    expect(saved).toMatchObject({ source: "paste", country: "IN", jobSourceId: null });
    expect(saved!.text).not.toMatch(/hr@firm|43210/);
    await expect(
      addPastedJd(deps(), userId, targetId, { title: "x", text: "short" }),
    ).rejects.toThrow("whole job description");
  });

  test("removing a role stops planning for it", async () => {
    await removeTarget(deps(), userId, targetId);
    expect((await today()).upcoming).toEqual([]);
  });
});
