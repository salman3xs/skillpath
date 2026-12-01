/** The required first step: a resume is read, and the user confirms the skills it shows. */
import { type Database, resumes, skills, userSkills } from "@skillpath/db";
import { type Level, LEVELS } from "@skillpath/research";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lt, notInArray } from "drizzle-orm";
import { z } from "zod";
import { requireId, UserError } from "./errors";
import type { JobQueue } from "./jobs";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const UPLOADS_PER_DAY = 10;
export const MAX_SKILLS = 60;
const DAY = 86_400_000;

export const resumeSchema = z.object({
  isResume: z.boolean(),
  skills: z.array(
    z.object({
      name: z.string(),
      level: z.enum(LEVELS),
      years: z.number().nullable(),
      evidence: z.string().describe("A few words from the resume that show the skill"),
    }),
  ),
  roles: z.array(z.object({ title: z.string(), years: z.number().nullable() })),
  education: z.array(z.string()),
  suggestedRoles: z
    .array(z.string())
    .describe("Up to 5 job roles this person could aim for next, common job titles"),
});
export type ParsedResume = z.infer<typeof resumeSchema>;

export type ResumeType = "pdf" | "docx";

/** The kind of file, judged by its first bytes and name. */
export function resumeType(bytes: Uint8Array, filename: string): ResumeType | null {
  const head = String.fromCharCode(...bytes.subarray(0, 4));
  if (head === "%PDF") return "pdf";
  if (head.startsWith("PK") && filename.toLowerCase().endsWith(".docx")) return "docx";
  return null;
}

export async function uploadResume(
  deps: { db: Database; queue: JobQueue; now?: () => Date },
  userId: string,
  file: { bytes: Uint8Array; name: string },
  keepText: boolean,
): Promise<{ id: string }> {
  const now = deps.now?.() ?? new Date();
  if (file.bytes.length === 0) throw new UserError("invalid_request", "Choose a file to upload.");
  if (file.bytes.length > MAX_RESUME_BYTES) {
    throw new UserError("invalid_request", "That file is larger than 5 MB. Upload a smaller one.");
  }
  const type = resumeType(file.bytes, file.name);
  if (!type) {
    throw new UserError("invalid_request", "Upload your resume as a PDF or Word (.docx) file.");
  }
  const [today] = await deps.db
    .select({ n: count() })
    .from(resumes)
    .where(and(eq(resumes.userId, userId), gte(resumes.createdAt, new Date(now.getTime() - DAY))));
  if (today!.n >= UPLOADS_PER_DAY) {
    throw new UserError("rate_limited", "You have uploaded many files today. Try again tomorrow.");
  }

  const [row] = await deps.db
    .insert(resumes)
    .values({
      userId,
      fileData: Buffer.from(file.bytes).toString("base64"),
      fileType: type,
      keepTextConsent: keepText,
      createdAt: now,
    })
    .returning({ id: resumes.id });
  await deps.queue.send("resume", { resumeId: row!.id });
  return { id: row!.id };
}

/** Files still waiting after a day will not be read, so they are removed. */
export async function discardAbandonedResumes(db: Database, now = new Date()): Promise<void> {
  await db
    .update(resumes)
    .set({ status: "failed", error: "This upload timed out. Please upload it again.", fileData: null })
    .where(
      and(eq(resumes.status, "pending"), lt(resumes.createdAt, new Date(now.getTime() - DAY))),
    );
}

export async function getResume(db: Database, userId: string, resumeId: string) {
  const [resume] = await db
    .select({ id: resumes.id, status: resumes.status, error: resumes.error })
    .from(resumes)
    .where(and(eq(resumes.id, requireId(resumeId)), eq(resumes.userId, userId)));
  if (!resume) throw new UserError("not_found", "That upload does not exist.");
  return resume;
}

export async function getUserSkills(db: Database, userId: string) {
  return db
    .select({
      skillId: userSkills.skillId,
      name: skills.name,
      level: userSkills.level,
      source: userSkills.source,
    })
    .from(userSkills)
    .innerJoin(skills, eq(skills.id, userSkills.skillId))
    .where(eq(userSkills.userId, userId))
    .orderBy(asc(skills.name));
}

export async function addUserSkill(
  db: Database,
  userId: string,
  skillId: string,
  level: Level = "intermediate",
): Promise<void> {
  await db
    .insert(userSkills)
    .values({ userId, skillId: requireId(skillId), level, source: "self" })
    .onConflictDoNothing();
}

/** Where the user stands: whether a resume has been read, and whether its skills are confirmed. */
export async function resumeState(db: Database, userId: string) {
  const own = eq(resumes.userId, userId);
  const [latest] = await db
    .select({ id: resumes.id, status: resumes.status })
    .from(resumes)
    .where(own)
    .orderBy(desc(resumes.createdAt))
    .limit(1);
  const [parsed] = await db
    .select({ id: resumes.id, parsedJson: resumes.parsedJson })
    .from(resumes)
    .where(and(own, eq(resumes.status, "parsed")))
    .orderBy(desc(resumes.createdAt))
    .limit(1);
  const [confirmed] = await db
    .select({ id: resumes.id })
    .from(resumes)
    .where(and(own, isNotNull(resumes.confirmedAt)))
    .limit(1);
  return {
    latest: latest ?? null,
    parsed: (parsed?.parsedJson as ParsedResume | undefined) ?? null,
    confirmed: Boolean(confirmed),
  };
}

export async function requireConfirmedResume(db: Database, userId: string): Promise<void> {
  if (!(await resumeState(db, userId)).confirmed) {
    throw new UserError(
      "not_ready",
      "Upload your resume and confirm your skills before choosing a role.",
    );
  }
}

/** Saves the list the user checked, and confirms it. */
export async function confirmSkills(
  deps: { db: Database; now?: () => Date },
  userId: string,
  list: { skillId: string; level: Level }[],
): Promise<void> {
  if (list.length === 0) {
    throw new UserError("invalid_request", "Keep or add at least one skill.");
  }
  await saveSkills(deps, userId, list, true);
}

/** Replaces the user's skills with this list. What is left out is removed. */
export async function saveSkills(
  deps: { db: Database; now?: () => Date },
  userId: string,
  list: { skillId: string; level: Level }[],
  confirm = false,
): Promise<void> {
  const { db } = deps;
  if (!(await resumeState(db, userId)).parsed) {
    throw new UserError("not_ready", "Upload your resume first.");
  }
  if (list.length > MAX_SKILLS) {
    throw new UserError("invalid_request", `Keep at most ${MAX_SKILLS} skills.`);
  }
  const ids = list.map((s) => requireId(s.skillId));
  const known = await db.select({ id: skills.id }).from(skills).where(inArray(skills.id, ids));
  if (known.length !== new Set(ids).size) {
    throw new UserError("invalid_request", "One of those skills does not exist.");
  }

  await db.transaction(async (tx) => {
    const held = await tx.select().from(userSkills).where(eq(userSkills.userId, userId));
    await tx
      .delete(userSkills)
      .where(
        and(
          eq(userSkills.userId, userId),
          ids.length ? notInArray(userSkills.skillId, ids) : undefined,
        ),
      );
    for (const { skillId, level } of list) {
      const before = held.find((s) => s.skillId === skillId);
      // A level the user changed is theirs; a newer resume will not lower it.
      const source = before && before.level === level ? before.source : ("self" as const);
      await tx
        .insert(userSkills)
        .values({ userId, skillId, level, source })
        .onConflictDoUpdate({
          target: [userSkills.userId, userSkills.skillId],
          set: { level, source },
        });
    }
    if (confirm) {
      await tx
        .update(resumes)
        .set({ confirmedAt: deps.now?.() ?? new Date() })
        .where(and(eq(resumes.userId, userId), eq(resumes.status, "parsed")));
    }
  });
}
