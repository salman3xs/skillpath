import { getLesson, submitQuiz, UserError } from "@skillpath/core";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { lessonDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { button, card, ErrorNote, Tick } from "@/lib/ui";

async function finish(form: FormData) {
  "use server";
  const user = await requireUser();
  const itemId = String(form.get("item"));
  let next = `/app/lesson/${itemId}`;
  try {
    const answers: Record<string, number> = {};
    for (const [key, value] of form.entries()) {
      if (key.startsWith("q_")) answers[key.slice(2)] = Number(value);
    }
    const result = await submitQuiz(await lessonDeps(), user.id, itemId, answers);
    next += `?score=${result.correct}-${result.total}`;
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next += `?error=${encodeURIComponent(error.message)}`;
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

function Body({ text }: { text: string }) {
  return text
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((block, i) => {
      const lines = block.split("\n");
      if (lines.every((l) => l.trimStart().startsWith("- "))) {
        return (
          <ul key={i} className="list-disc space-y-1 pl-6">
            {lines.map((l) => (
              <li key={l}>{l.trimStart().slice(2)}</li>
            ))}
          </ul>
        );
      }
      return <p key={i}>{block}</p>;
    });
}

export default async function LessonPage({
  params,
  searchParams,
}: PageProps<"/app/lesson/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { error, score } = await searchParams;

  let lesson: Awaited<ReturnType<typeof getLesson>>;
  try {
    lesson = await getLesson(await lessonDeps(), user.id, id);
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    return (
      <>
        <ErrorNote message={e.message} />
        <Link href="/app">
          Back to today
        </Link>
      </>
    );
  }
  const [right, total] = String(score ?? "").split("-");

  return (
    <>
      <header className="enter flex flex-col gap-2">
        <h1 className="title">{lesson.title}</h1>
        <p className="muted">
          {lesson.kind === "review" ? "Review" : "New today"} in {lesson.skill}, {lesson.level}{" "}
          level
        </p>
      </header>
      <ErrorNote message={typeof error === "string" ? error : undefined} />

      <article className="enter flex flex-col gap-4 text-[1.125rem] leading-relaxed">
        <Body text={lesson.body} />
      </article>
      <p className={`${card} !bg-(--color-accent)`}>
        <strong>Remember:</strong> {lesson.takeaway}
      </p>

      {lesson.done && right && total && (
        <p role="status" className="note note--good enter flex items-center gap-3">
          <Tick className="h-6 w-6 shrink-0" />
          <span>
            You got {right} of {total} right.{" "}
            {right === total ? "Well done." : "Read the answers below."}
          </span>
        </p>
      )}

      <form action={finish} className="flex flex-col gap-10">
        <input type="hidden" name="item" value={lesson.itemId} />
        <h2 className="subtitle">{lesson.done ? "The answers" : "Quick quiz"}</h2>
        {lesson.questions.map((q, n) => (
          <fieldset key={q.id} className="m-0 flex flex-col gap-3 border-0 p-0">
            <legend className="mb-3 p-0 font-semibold">
              {n + 1}. {q.question}
            </legend>
            {q.options.map((option, i) => {
              const right = lesson.done && i === q.correctIndex;
              return (
                <label key={option} className={`choice ${right ? "choice--right" : ""}`}>
                  <input
                    type="radio"
                    name={`q_${q.id}`}
                    value={i}
                    required
                    disabled={lesson.done}
                    defaultChecked={right}
                    className="tick"
                  />
                  <span>{option}</span>
                </label>
              );
            })}
            {lesson.done && (
              <p data-explanation className="note text-sm">
                {q.explanation}
              </p>
            )}
          </fieldset>
        ))}
        {lesson.done ? (
          <Link href="/app" className={button}>
            Back to today
          </Link>
        ) : (
          <SubmitButton pending="Checking…" className={button}>
            Finish
          </SubmitButton>
        )}
      </form>
    </>
  );
}
