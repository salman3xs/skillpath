import { getResume, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AutoRefresh } from "@/lib/client";
import { requireUser } from "@/lib/session";
import { button, ErrorNote } from "@/lib/ui";

export default async function ResumeProgressPage({ params }: PageProps<"/app/resume/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const resume = await getResume(getDb(), user.id, id).catch((error) => {
    if (error instanceof UserError) notFound();
    throw error;
  });

  if (resume.status === "parsed") redirect("/app/skills?read=1");
  if (resume.status === "failed") {
    return (
      <>
        <h1 className="text-2xl font-semibold">We could not read that file</h1>
        <ErrorNote message={resume.error ?? "Upload another file."} />
        <Link href="/app/resume" className={button}>
          Upload another file
        </Link>
      </>
    );
  }
  return (
    <>
      <AutoRefresh />
      <h1 className="text-2xl font-semibold">Reading your resume…</h1>
      <p role="status" className="text-slate-600">
        This usually takes under a minute. You can stay on this page.
      </p>
    </>
  );
}
