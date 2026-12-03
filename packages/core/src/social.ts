/** What an admin can post about: a live lesson, or one of its quiz questions. */
import { contentItems, type Database, quizQuestions, skills, subtopics } from "@skillpath/db";
import { and, asc, eq } from "drizzle-orm";

/** A stable number for a text, so that a day keeps its choice. */
const hash = (text: string) =>
  [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export interface SocialChoice {
  /** The day, as YYYY-MM-DD. */
  date: string;
  /** Moves on to another choice for the same day. */
  pick?: number;
  /** A particular lesson, instead of one chosen for the day. */
  contentId?: string;
}

/**
 * Chooses a lesson at random for the day. The same day and `pick` give the same answer, so
 * that the preview and the downloaded image match. Returns null while there are no lessons.
 */
export async function getSocialPost(db: Database, { date, pick = 0, contentId }: SocialChoice) {
  const lessons = await db
    .select({
      id: contentItems.id,
      title: contentItems.title,
      takeaway: contentItems.takeaway,
      level: contentItems.level,
      subtopicId: contentItems.subtopicId,
      skill: skills.name,
    })
    .from(contentItems)
    .innerJoin(subtopics, eq(subtopics.id, contentItems.subtopicId))
    .innerJoin(skills, eq(skills.id, subtopics.skillId))
    .where(eq(contentItems.status, "live"))
    .orderBy(asc(contentItems.id));
  const seed = hash(date);
  const lesson = contentId
    ? lessons.find((l) => l.id === contentId)
    : lessons[(seed + pick) % lessons.length];
  if (!lesson) return null;

  const questions = await db
    .select({
      question: quizQuestions.question,
      options: quizQuestions.options,
      correctIndex: quizQuestions.correctIndex,
    })
    .from(quizQuestions)
    .where(
      and(
        eq(quizQuestions.subtopicId, lesson.subtopicId),
        eq(quizQuestions.level, lesson.level),
        eq(quizQuestions.status, "live"),
      ),
    )
    .orderBy(asc(quizQuestions.id));
  const question = questions[(seed + pick) % questions.length] ?? null;
  // Which of the two to show when the admin has not chosen.
  const suggested: "lesson" | "quiz" = question && hash(`${date}/${pick}`) % 2 ? "quiz" : "lesson";
  return { ...lesson, question, suggested };
}

export type SocialPost = NonNullable<Awaited<ReturnType<typeof getSocialPost>>>;
