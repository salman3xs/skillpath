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
          <ul key={i} className="list-disc space-y-1 pl-6 marker:text-brand-500">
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
      <header className="animate-rise space-y-3 rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-violet-500 p-6 text-white shadow-lg shadow-brand-600/30">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white/20 px-2.5 py-0.5">
            {lesson.kind === "review" ? "Review" : "New today"}
          </span>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5">{lesson.skill}</span>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5">{lesson.level}</span>
        </div>
        <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      </header>
      <ErrorNote message={typeof error === "string" ? error : undefined} />

      <article className={`${card} animate-rise space-y-4 text-[1.02rem] leading-relaxed text-slate-800`}>
        <Body text={lesson.body} />
      </article>
      <p className="animate-rise flex gap-3 rounded-2xl border border-sun-500/30 bg-sun-50 p-4">
        <span className="animate-sway text-xl" aria-hidden="true">
          💡
        </span>
        <span>
          <strong>Remember:</strong> {lesson.takeaway}
        </span>
      </p>

      {lesson.done && right && total && (
        <p
          role="status"
          className="animate-pop flex items-center gap-3 rounded-2xl bg-leaf-50 p-4 text-green-900"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-leaf-500 text-white">
            <Tick className="h-6 w-6" />
          </span>
          <span>
            You got {right} of {total} right.{" "}
            {right === total ? "Well done." : "Read the answers below."}
          </span>
        </p>
      )}

      <form action={finish} className="space-y-5">
        <input type="hidden" name="item" value={lesson.itemId} />
        <h2 className="text-lg font-semibold">{lesson.done ? "The answers" : "Quick quiz"}</h2>
        {lesson.questions.map((q, n) => (
          <fieldset key={q.id} className={`${card} space-y-2`}>
            <legend className="px-1 font-medium">
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-sm text-brand-700">
                {n + 1}
              </span>
              {q.question}
            </legend>
            {q.options.map((option, i) => {
              const right = lesson.done && i === q.correctIndex;
              return (
                <label
                  key={option}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition duration-150 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:shadow-sm ${
                    right
                      ? "border-leaf-500 bg-leaf-50"
                      : "border-slate-200 hover:border-brand-200 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name={`q_${q.id}`}
                    value={i}
                    required
                    disabled={lesson.done}
                    defaultChecked={right}
                    className="mt-1 accent-brand-600"
                  />
                  <span>{option}</span>
                </label>
              );
            })}
            {lesson.done && (
              <p data-explanation className="animate-rise rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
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
