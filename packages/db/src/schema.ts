import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const EMBEDDING_DIMENSIONS = 1536;

const id = () => uuid("id").primaryKey().defaultRandom();
const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => timestamptz("created_at").notNull().defaultNow();
const embedding = (name: string) => vector(name, { dimensions: EMBEDDING_DIMENSIONS });
const textArray = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);
const uuidArray = (name: string) => uuid(name).array().notNull().default(sql`'{}'::uuid[]`);

/** One card under a lesson. What `front`, `meaning` and `example` hold depends on the kind. */
export interface LessonCard {
  kind: "term" | "message" | "question" | "ai";
  front: string;
  meaning: string;
  example?: string;
  /** For an AI card: how to tell whether the answer is right. */
  verify?: string[];
  /** For a message card: the vague version. */
  weak?: string;
}

/** The parts of a lesson beyond its text, written with it and shared by every learner. */
export interface LessonExtras {
  scenario: { situation: string; choices: { text: string; outcome: string; best: boolean }[] };
  task: string;
  cards: LessonCard[];
  interview: { question: string; answer: string };
  simpler: string;
  example: string;
}

export interface LessonChecks {
  issues: { where: string; problem: string; severity: "serious" | "minor" }[];
  /** Quiz questions removed because a second reader did not agree with the key. */
  droppedQuestions: number;
  droppedCards?: number;
  rewritten: boolean;
}

// Enums

export const userRole = pgEnum("user_role", ["user", "admin"]);
export const userPlan = pgEnum("user_plan", ["free", "pro"]);
export const skillLevel = pgEnum("skill_level", ["beginner", "intermediate", "advanced"]);
export const volatility = pgEnum("volatility", ["stable", "moderate", "fast"]);
export const skillStatus = pgEnum("skill_status", [
  "stub",
  "researching",
  "active",
  "failed",
  "merged",
  "hidden",
]);
export const roleStatus = pgEnum("role_status", [
  "researching",
  "active",
  "failed",
  "merged",
  "hidden",
]);
export const subtopicStatus = pgEnum("subtopic_status", ["active", "retired"]);
export const evidenceKind = pgEnum("evidence_kind", ["jd", "model"]);
export const researchStatus = pgEnum("research_status", ["queued", "running", "done", "failed"]);
export const resumeStatus = pgEnum("resume_status", ["pending", "parsed", "failed"]);
export const userSkillSource = pgEnum("user_skill_source", ["resume", "quiz", "self"]);
export const pathSkillOrigin = pgEnum("path_skill_origin", ["recommended", "user"]);
export const pathSkillStatus = pgEnum("path_skill_status", [
  "queued",
  "learning",
  "done",
  "known",
  "removed",
]);
export const pathItemKind = pgEnum("path_item_kind", ["new", "review"]);
export const pathItemStatus = pgEnum("path_item_status", [
  "planned",
  "served",
  "completed",
  "skipped",
]);
export const contentStatus = pgEnum("content_status", ["draft", "live", "retired"]);
export const sessionEventKind = pgEnum("session_event_kind", [
  "view",
  "like",
  "dislike",
  "skip",
  "answer",
]);

// Users and sign-in. Property names on these four tables follow the Auth.js Drizzle adapter.

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  emailVerified: timestamptz("email_verified"),
  name: text("name"),
  image: text("image"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  country: text("country").notNull().default("IN"),
  role: userRole("role").notNull().default("user"),
  plan: userPlan("plan").notNull().default("free"),
  notifyTimes: time("notify_times").array().notNull().default(sql`'{09:00,20:00}'::time[]`),
  dailyMinutes: integer("daily_minutes").notNull().default(5),
  notifyPausedAt: timestamptz("notify_paused_at"),
  ignoredStreak: integer("ignored_streak").notNull().default(0),
  /** Days a week the learner aims to finish something. */
  weeklyGoal: integer("weekly_goal").notNull().default(5),
  createdAt: createdAt(),
});

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const accounts = pgTable(
  "accounts",
  {
    userId: userId(),
    type: text("type").$type<"oauth" | "oidc" | "email" | "webauthn">().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

/** Sign-in sessions. Learning sessions live in `learning_sessions`. */
export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: userId(),
  expires: timestamptz("expires").notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamptz("expires").notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// Mobile sign-in

/** One current sign-in code per email address, with the counters that limit guessing. */
export const loginCodes = pgTable("login_codes", {
  email: text("email").primaryKey(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamptz("expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  sentAt: timestamptz("sent_at").notNull(),
  windowStartedAt: timestamptz("window_started_at").notNull(),
  sendCount: integer("send_count").notNull(),
});

export const apiTokens = pgTable(
  "api_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: userId(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

// Dynamic taxonomy (shared by all users)

export const skills = pgTable("skills", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category"),
  volatility: volatility("volatility").notNull().default("moderate"),
  aliases: textArray("aliases"),
  embedding: embedding("embedding"),
  status: skillStatus("status").notNull().default("stub"),
  mergedInto: uuid("merged_into").references((): AnyPgColumn => skills.id),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  researchVersion: integer("research_version").notNull().default(0),
  lastResearchedAt: timestamptz("last_researched_at"),
  createdAt: createdAt(),
});

const skillId = () =>
  uuid("skill_id")
    .notNull()
    .references(() => skills.id, { onDelete: "cascade" });

export const subtopics = pgTable(
  "subtopics",
  {
    id: id(),
    skillId: skillId(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    level: skillLevel("level").notNull(),
    orderIndex: integer("order_index").notNull(),
    prerequisites: uuidArray("prerequisites"),
    demandShare: real("demand_share").notNull().default(0),
    evidence: evidenceKind("evidence").notNull(),
    ttlDays: integer("ttl_days"),
    status: subtopicStatus("status").notNull().default("active"),
    missedRefreshes: integer("missed_refreshes").notNull().default(0),
    embedding: embedding("embedding"),
  },
  (t) => [unique().on(t.skillId, t.slug)],
);

const subtopicId = () =>
  uuid("subtopic_id")
    .notNull()
    .references(() => subtopics.id, { onDelete: "cascade" });

export const roles = pgTable("roles", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  aliases: textArray("aliases"),
  embedding: embedding("embedding"),
  status: roleStatus("status").notNull().default("researching"),
  mergedInto: uuid("merged_into").references((): AnyPgColumn => roles.id),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  lastResearchedAt: timestamptz("last_researched_at"),
  createdAt: createdAt(),
});

const roleId = () =>
  uuid("role_id")
    .notNull()
    .references(() => roles.id, { onDelete: "cascade" });

/** The current recommendation for a role. */
export const roleSkills = pgTable(
  "role_skills",
  {
    roleId: roleId(),
    skillId: skillId(),
    requiredLevel: skillLevel("required_level").notNull(),
    weight: real("weight").notNull(),
    position: integer("position").notNull(),
    jdCount: integer("jd_count").notNull().default(0),
    evidence: evidenceKind("evidence").notNull(),
    /** One line on why the role needs this skill. */
    reason: text("reason"),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.skillId] })],
);

export const researchRuns = pgTable(
  "research_runs",
  {
    id: id(),
    skillId: uuid("skill_id").references(() => skills.id, { onDelete: "cascade" }),
    roleId: uuid("role_id").references(() => roles.id, { onDelete: "cascade" }),
    status: researchStatus("status").notNull().default("queued"),
    query: text("query").notNull(),
    country: text("country").notNull(),
    jdsFound: integer("jds_found").notNull().default(0),
    jdsRelevant: integer("jds_relevant").notNull().default(0),
    /** What a running research is doing, for the progress screen. */
    stage: text("stage"),
    error: text("error"),
    createdAt: createdAt(),
    startedAt: timestamptz("started_at"),
    finishedAt: timestamptz("finished_at"),
  },
  (t) => [check("research_runs_one_target", sql`num_nonnulls(${t.skillId}, ${t.roleId}) = 1`)],
);

/** History of role recommendations, used for the quarterly comparison. */
export const roleSkillSnapshots = pgTable(
  "role_skill_snapshots",
  {
    researchRunId: uuid("research_run_id")
      .notNull()
      .references(() => researchRuns.id, { onDelete: "cascade" }),
    roleId: roleId(),
    skillId: skillId(),
    weight: real("weight").notNull(),
    requiredLevel: skillLevel("required_level").notNull(),
  },
  (t) => [primaryKey({ columns: [t.researchRunId, t.skillId] })],
);

// Job descriptions

export const jobSources = pgTable(
  "job_sources",
  {
    id: id(),
    adapter: text("adapter").notNull(),
    companySlug: text("company_slug").notNull(),
    companyName: text("company_name").notNull(),
    country: text("country"),
    active: boolean("active").notNull().default(true),
    lastCrawledAt: timestamptz("last_crawled_at"),
    failureCount: integer("failure_count").notNull().default(0),
  },
  (t) => [unique().on(t.adapter, t.companySlug)],
);

export const jdRaw = pgTable(
  "jd_raw",
  {
    id: id(),
    jobSourceId: uuid("job_source_id").references(() => jobSources.id, { onDelete: "set null" }),
    source: text("source").notNull(),
    externalId: text("external_id"),
    title: text("title").notNull(),
    titleEmbedding: embedding("title_embedding"),
    company: text("company"),
    location: text("location"),
    country: text("country"),
    text: text("text").notNull(),
    url: text("url"),
    postedAt: timestamptz("posted_at"),
    fetchedAt: timestamptz("fetched_at").notNull().defaultNow(),
    lastSeenAt: timestamptz("last_seen_at").notNull().defaultNow(),
    hash: text("hash").notNull().unique(),
    /** Set once the skills this posting asks for are in jd_skills. */
    skillsExtractedAt: timestamptz("skills_extracted_at"),
  },
  (t) => [index().on(t.country, t.postedAt)],
);

const jdId = () =>
  uuid("jd_id")
    .notNull()
    .references(() => jdRaw.id, { onDelete: "cascade" });

export const jdSkills = pgTable(
  "jd_skills",
  {
    jdId: jdId(),
    skillId: skillId(),
    required: boolean("required").notNull(),
    level: skillLevel("level"),
    rawTerm: text("raw_term").notNull(),
    confidence: real("confidence"),
  },
  (t) => [primaryKey({ columns: [t.jdId, t.skillId] }), index().on(t.skillId)],
);

export const subtopicEvidence = pgTable(
  "subtopic_evidence",
  {
    subtopicId: subtopicId(),
    jdId: jdId(),
    snippet: text("snippet"),
  },
  (t) => [primaryKey({ columns: [t.subtopicId, t.jdId] })],
);

// Resumes and skill path

export const resumes = pgTable("resumes", {
  id: id(),
  userId: userId(),
  /** The uploaded file, base64. Held only until it has been read. */
  fileData: text("file_data"),
  fileType: text("file_type").$type<"pdf" | "docx">(),
  /** Why the file could not be read, in words for the user. */
  error: text("error"),
  /** When the user confirmed the skills taken from it. */
  confirmedAt: timestamptz("confirmed_at"),
  rawText: text("raw_text"),
  keepTextConsent: boolean("keep_text_consent").notNull().default(false),
  parsedJson: jsonb("parsed_json"),
  status: resumeStatus("status").notNull().default("pending"),
  createdAt: createdAt(),
});

export const userSkills = pgTable(
  "user_skills",
  {
    userId: userId(),
    skillId: skillId(),
    level: skillLevel("level").notNull(),
    source: userSkillSource("source").notNull(),
    confidence: real("confidence"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skillId] })],
);

export const userTargets = pgTable(
  "user_targets",
  {
    id: id(),
    userId: userId(),
    roleId: roleId(),
    isActive: boolean("is_active").notNull().default(true),
    confirmedAt: timestamptz("confirmed_at"),
    nextCheckAt: timestamptz("next_check_at"),
    /** The role research the path is based on; later checks are compared with it. */
    researchRunId: uuid("research_run_id").references(() => researchRuns.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.userId, t.roleId), index().on(t.nextCheckAt)],
);

const targetId = () =>
  uuid("target_id")
    .notNull()
    .references(() => userTargets.id, { onDelete: "cascade" });

export const userPathSkills = pgTable(
  "user_path_skills",
  {
    id: id(),
    targetId: targetId(),
    skillId: skillId(),
    position: integer("position").notNull(),
    origin: pathSkillOrigin("origin").notNull(),
    status: pathSkillStatus("status").notNull().default("queued"),
  },
  (t) => [unique().on(t.targetId, t.skillId)],
);

export const pathChecks = pgTable("path_checks", {
  id: id(),
  targetId: targetId(),
  promptedAt: timestamptz("prompted_at"),
  checkedAt: timestamptz("checked_at"),
  researchRunId: uuid("research_run_id").references(() => researchRuns.id, {
    onDelete: "set null",
  }),
  changes: jsonb("changes"),
  decisions: jsonb("decisions"),
});

export const pathItems = pgTable(
  "path_items",
  {
    id: id(),
    userId: userId(),
    targetId: targetId(),
    subtopicId: subtopicId(),
    level: skillLevel("level").notNull(),
    kind: pathItemKind("kind").notNull().default("new"),
    plannedDate: date("planned_date").notNull(),
    reason: text("reason"),
    status: pathItemStatus("status").notNull().default("planned"),
    completedAt: timestamptz("completed_at"),
    /** The learner's answer to "did you try it?" about the lesson's task. */
    tried: boolean("tried"),
    ownWords: text("own_words"),
    ownWordsFeedback: text("own_words_feedback"),
    /** An example written for the learner's own job. */
    jobTitle: text("job_title"),
    jobExample: text("job_example"),
    /** Model calls made for this learner on this item, and when the last one was. */
    coachCalls: integer("coach_calls").notNull().default(0),
    coachedAt: timestamptz("coached_at"),
  },
  (t) => [index().on(t.userId, t.plannedDate), index().on(t.status, t.plannedDate)],
);

// Shared content library: keyed by (subtopic, level), never by user

export const contentItems = pgTable(
  "content_items",
  {
    id: id(),
    subtopicId: subtopicId(),
    level: skillLevel("level").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    takeaway: text("takeaway").notNull(),
    extras: jsonb("extras").$type<LessonExtras>(),
    /** What the automatic check found. A lesson that failed it stays a draft. */
    checks: jsonb("checks").$type<LessonChecks>(),
    sources: jsonb("sources").$type<{ url: string; title: string }[]>(),
    variantNo: integer("variant_no").notNull(),
    generatedBy: text("generated_by").notNull(),
    promptVersion: text("prompt_version").notNull(),
    generatedAt: timestamptz("generated_at").notNull().defaultNow(),
    expiresAt: timestamptz("expires_at").notNull(),
    status: contentStatus("status").notNull().default("draft"),
    qualityScore: real("quality_score").notNull().default(0.5),
    viewCount: integer("view_count").notNull().default(0),
  },
  (t) => [unique().on(t.subtopicId, t.level, t.variantNo)],
);

/** A learner's rating of a lesson and any mistake they reported. */
export const lessonFeedback = pgTable(
  "lesson_feedback",
  {
    userId: userId(),
    contentItemId: uuid("content_item_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "cascade" }),
    helpful: boolean("helpful"),
    report: text("report"),
    reportedAt: timestamptz("reported_at"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.contentItemId] })],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: id(),
    subtopicId: subtopicId(),
    level: skillLevel("level").notNull(),
    question: text("question").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    correctIndex: integer("correct_index").notNull(),
    explanation: text("explanation").notNull(),
    promptVersion: text("prompt_version").notNull(),
    generatedAt: timestamptz("generated_at").notNull().defaultNow(),
    expiresAt: timestamptz("expires_at").notNull(),
    status: contentStatus("status").notNull().default("draft"),
    timesAnswered: integer("times_answered").notNull().default(0),
    timesCorrect: integer("times_correct").notNull().default(0),
  },
  (t) => [
    index().on(t.subtopicId, t.level, t.status),
    check("quiz_questions_correct_index", sql`${t.correctIndex} between 0 and 3`),
  ],
);

// Learning sessions and engagement

export const learningSessions = pgTable(
  "learning_sessions",
  {
    id: id(),
    userId: userId(),
    date: date("date").notNull(),
    slot: smallint("slot").notNull(),
    pathItemIds: uuidArray("path_item_ids"),
    contentItemIds: uuidArray("content_item_ids"),
    questionIds: uuidArray("question_ids"),
    notifiedAt: timestamptz("notified_at"),
    startedAt: timestamptz("started_at"),
    completedAt: timestamptz("completed_at"),
  },
  (t) => [
    unique().on(t.userId, t.date, t.slot),
    check("learning_sessions_slot", sql`${t.slot} in (1, 2)`),
  ],
);

export const sessionEvents = pgTable(
  "session_events",
  {
    id: id(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => learningSessions.id, { onDelete: "cascade" }),
    contentItemId: uuid("content_item_id").references(() => contentItems.id, {
      onDelete: "set null",
    }),
    quizQuestionId: uuid("quiz_question_id").references(() => quizQuestions.id, {
      onDelete: "set null",
    }),
    event: sessionEventKind("event").notNull(),
    payload: jsonb("payload"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.sessionId)],
);

export const userSubtopicProgress = pgTable(
  "user_subtopic_progress",
  {
    userId: userId(),
    subtopicId: subtopicId(),
    mastery: real("mastery").notNull().default(0),
    timesSeen: integer("times_seen").notNull().default(0),
    reviewStage: integer("review_stage").notNull().default(0),
    lastSeenAt: timestamptz("last_seen_at"),
    nextReviewAt: timestamptz("next_review_at"),
    /** Set when the subtopic's own session is completed. Reviews count from here. */
    learnedAt: timestamptz("learned_at"),
    quizRounds: integer("quiz_rounds").notNull().default(0),
    /** A failed quiz showed that a topic below the user's level is not known after all. */
    needsLearning: boolean("needs_learning").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.subtopicId] }),
    check("user_subtopic_progress_mastery", sql`${t.mastery} between 0 and 1`),
  ],
);

/** Firebase Cloud Messaging tokens: one per browser or phone a user has allowed. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: id(),
  userId: userId(),
  token: text("token").notNull().unique(),
  platform: text("platform", { enum: ["web", "android"] }).notNull(),
  failureCount: integer("failure_count").notNull().default(0),
  createdAt: createdAt(),
});
