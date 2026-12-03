import { getSharedLesson } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/share/[id]">): Promise<Metadata> {
  const { id } = await params;
  const lesson = await getSharedLesson(getDb(), id);
  if (!lesson) return { title: "Lesson not found", robots: { index: false } };
  return {
    title: lesson.title,
    description: lesson.takeaway,
    alternates: { canonical: `/share/${id}` },
    // A shared summary is for the people it is sent to, not for search results.
    robots: { index: false, follow: true },
    openGraph: { title: lesson.title, description: lesson.takeaway, type: "article" },
  };
}

/** What a friend sees when a lesson is shared. It says nothing about who shared it. */
export default async function SharedLessonPage({
  params,
  searchParams,
}: PageProps<"/share/[id]">) {
  const { id } = await params;
  const { done } = await searchParams;
  const lesson = await getSharedLesson(getDb(), id);
  if (!lesson) notFound();

  return (
    <div className="wrap wrap--read flex flex-col gap-8 py-16 md:min-h-[70svh]">
      <header className="enter flex flex-col gap-4">
        <h1>{lesson.title}</h1>
        <p className="lead">
          {done
            ? `Someone you know just finished this five-minute lesson in ${lesson.skill}.`
            : `A five-minute lesson in ${lesson.skill}, ${lesson.level} level.`}
        </p>
      </header>
      <p className="card !bg-(--color-accent)">
        <strong>The main point:</strong> {lesson.takeaway}
      </p>
      <p className="muted">Written and checked by AI, not by a person.</p>
      <p>
        <Link href="/app" className="btn btn--primary">
          Learn it on SkillPath
        </Link>
      </p>
    </div>
  );
}
