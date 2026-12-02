/** Shapes of the resume, role and skill path endpoints. */
import { z } from "zod";

export const level = z.enum(["beginner", "intermediate", "advanced"]);
export const pathStatus = z.enum(["queued", "learning", "done", "known", "removed"]);

// Requests

export const resolveBody = z.object({
  kind: z.enum(["skill", "role"]),
  text: z.string().trim().min(1).max(120),
});

export const skillList = z.object({
  skills: z.array(z.object({ skillId: z.uuid(), level })).max(60),
});

export const targetBody = z.object({ roleId: z.uuid() });

export const pathList = z.object({
  skills: z
    .array(z.object({ skillId: z.uuid(), status: z.enum(["queued", "known", "removed"]) }))
    .max(40),
});

export const decisionsBody = z.object({ accept: z.array(z.uuid()).max(60) });

export const jdBody = z.object({
  targetId: z.uuid(),
  title: z.string().trim().max(120).default(""),
  text: z.string().min(1).max(20_000),
});

// Responses

export const resumeStatus = z.object({
  id: z.string(),
  status: z.enum(["pending", "parsed", "failed"]),
  error: z.string().nullish(),
});

export const userSkill = z.object({ skillId: z.string(), name: z.string(), level });

export const mySkills = z.object({
  resume: z.object({ id: z.string(), status: resumeStatus.shape.status }).nullable(),
  confirmed: z.boolean(),
  skills: z.array(userSkill),
});

export const resolution = z.discriminatedUnion("status", [
  z.object({ status: z.literal("matched"), id: z.string(), name: z.string() }),
  z.object({ status: z.literal("ambiguous"), choices: z.array(z.string()) }),
  z.object({ status: z.literal("rejected"), reason: z.enum(["not_a_match", "daily_limit"]) }),
]);

export const lookup = z.discriminatedUnion("status", [
  z.object({ status: z.literal("done"), result: resolution }),
  z.object({ status: z.literal("pending"), id: z.string() }),
  z.object({ status: z.literal("failed") }),
]);

export const targetSummary = z.object({
  id: z.string(),
  role: z.string(),
  confirmedAt: z.string().nullable(),
});

export const targetView = z.object({
  id: z.string(),
  role: z.string(),
  state: z.enum(["researching", "failed", "ready"]),
  stage: z.string().nullable(),
  error: z.string().nullable(),
  confirmed: z.boolean(),
  evidence: z.enum(["jd", "model"]),
  relevantPosts: z.number(),
  skills: z.array(
    z.object({
      skillId: z.string(),
      name: z.string(),
      status: pathStatus,
      origin: z.enum(["recommended", "user"]),
      share: z.number().nullable(),
      reason: z.string().nullable(),
      requiredLevel: level.nullable(),
      userLevel: level.nullable(),
      topics: z.number(),
      subtopics: z.array(z.object({ name: z.string(), level, learned: z.boolean() })),
    }),
  ),
});

export const todayItem = z.object({
  id: z.string(),
  date: z.string(),
  kind: z.enum(["new", "review"]),
  level,
  topic: z.string(),
  description: z.string(),
  skill: z.string(),
  role: z.string(),
});

export const today = z.object({
  date: z.string(),
  due: z.array(todayItem),
  upcoming: z.array(todayItem),
  learnedToday: z.boolean(),
  /** Days in a row with something finished. */
  streak: z.number(),
  preparing: z.array(z.string()),
  researchLimited: z.boolean(),
  progress: z.array(
    z.object({ targetId: z.string(), role: z.string(), learned: z.number(), total: z.number() }),
  ),
  targets: z.array(
    z.object({
      id: z.string(),
      role: z.string(),
      confirmed: z.boolean(),
      checkDue: z.boolean(),
    }),
  ),
});

export const checkView = z.object({
  id: z.string(),
  targetId: z.string(),
  decided: z.boolean(),
  state: z.enum(["researching", "failed", "ready"]),
  stage: z.string().nullable(),
  changes: z.array(
    z.object({
      type: z.enum(["new", "rising", "dropped"]),
      skillId: z.string(),
      name: z.string(),
      weight: z.number().optional(),
      from: z.number().optional(),
    }),
  ),
});

export type Level = z.infer<typeof level>;
export type PathStatus = z.infer<typeof pathStatus>;
export type MySkills = z.infer<typeof mySkills>;
export type Resolution = z.infer<typeof resolution>;
export type TargetSummary = z.infer<typeof targetSummary>;
export type TargetView = z.infer<typeof targetView>;
export type Today = z.infer<typeof today>;
export type TodayItem = z.infer<typeof todayItem>;
export type CheckView = z.infer<typeof checkView>;
export type ResumeStatus = z.infer<typeof resumeStatus>;

export const lessonQuestion = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  /** Only once the lesson is done. */
  correctIndex: z.number().optional(),
  explanation: z.string().optional(),
});

export const lesson = z.object({
  itemId: z.string(),
  kind: z.enum(["new", "review"]),
  done: z.boolean(),
  skill: z.string(),
  topic: z.string(),
  level,
  title: z.string(),
  body: z.string(),
  takeaway: z.string(),
  questions: z.array(lessonQuestion),
});

/** Question id to the chosen option, 0 to 3. */
export const quizBody = z.object({ answers: z.record(z.string(), z.int().min(0).max(3)) });

export const quizResult = z.object({
  correct: z.number(),
  total: z.number(),
  results: z.array(
    z.object({
      questionId: z.string(),
      correct: z.boolean(),
      correctIndex: z.number(),
      explanation: z.string(),
    }),
  ),
});

export type Lesson = z.infer<typeof lesson>;
export type QuizResult = z.infer<typeof quizResult>;

export const settings = z.object({
  notifyTime: z.string(),
  timezone: z.string(),
  paused: z.boolean(),
  devices: z.number(),
});
export const settingsBody = z.object({
  notifyTime: z.string().optional(),
  timezone: z.string().max(64).optional(),
  paused: z.boolean().optional(),
});
export const tokenBody = z.object({
  token: z.string().min(10).max(4096),
  platform: z.enum(["web", "android"]),
});
export type Settings = z.infer<typeof settings>;
