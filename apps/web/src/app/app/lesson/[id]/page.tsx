import { getLesson, submitQuiz, UserError } from "@skillpath/core";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { lessonDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { button, ErrorNote } from "@/lib/ui";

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
        <Link href="/app" className="underline">
          Back to today
        </Link>
      </>
    );
  }
  const [right, total] = String(score ?? "").split("-");

  return (
    <>
      <p className="text-sm text-slate-500">
        {lesson.kind === "review" ? "Review" : "New today"} · {lesson.skill} · {lesson.level}
      </p>
      <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      <ErrorNote message={typeof error === "string" ? error : undefined} />

      <div className="space-y-3 leading-relaxed text-slate-800">
        <Body text={lesson.body} />
      </div>
      <p className="rounded-lg bg-slate-100 p-4">
        <strong>Remember:</strong> {lesson.takeaway}
      </p>

      {lesson.done && right && total && (
        <p role="status" className="rounded-lg bg-green-50 p-4 text-green-900">
          You got {right} of {total} right. {right === total ? "Well done." : "Read the answers below."}
        </p>
      )}

      <form action={finish} className="space-y-6">
        <input type="hidden" name="item" value={lesson.itemId} />
        <h2 className="text-lg font-semibold">{lesson.done ? "The answers" : "Quick quiz"}</h2>
        {lesson.questions.map((q, n) => (
          <fieldset key={q.id} className="space-y-2">
            <legend className="font-medium">
              {n + 1}. {q.question}
            </legend>
            {q.options.map((option, i) => (
              <label
                key={option}
                className={`flex gap-2 rounded-lg border p-3 ${
                  lesson.done && i === q.correctIndex
                    ? "border-green-600 bg-green-50"
                    : "border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name={`q_${q.id}`}
                  value={i}
                  required
                  disabled={lesson.done}
                  defaultChecked={lesson.done && i === q.correctIndex}
                />
                <span>{option}</span>
              </label>
            ))}
            {lesson.done && <p className="text-sm text-slate-600">{q.explanation}</p>}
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
