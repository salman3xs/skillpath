import { cardGroups } from "@skillpath/api-contract";
import {
  exampleForJob,
  explainBack,
  getLesson,
  markTried,
  rateLesson,
  submitQuiz,
  UserError,
} from "@skillpath/core";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { Deck, type Step } from "@/lib/deck";
import { isAdmin } from "@/lib/api";
import { lessonDeps } from "@/lib/deps";
import { CopyText, Listen, Share } from "@/lib/lesson-client";
import { requireUser } from "@/lib/session";
import { absolute } from "@/lib/site";
import { button, card, ErrorNote, field, quietButton, Tick } from "@/lib/ui";

/** Runs one of the lesson's forms, then comes back to the step it was on. */
async function act(form: FormData) {
  "use server";
  const user = await requireUser();
  const itemId = String(form.get("item"));
  const [action, value] = String(form.get("action")).split(":");
  let query = "";
  let anchor = "";
  try {
    const deps = await lessonDeps();
    if (action === "finish") {
      const answers: Record<string, number> = {};
      for (const [key, answer] of form.entries()) {
        if (key.startsWith("q_")) answers[key.slice(2)] = Number(answer);
      }
      const result = await submitQuiz(deps, user.id, itemId, answers);
      query = `?score=${result.correct}-${result.total}`;
    } else if (action === "job") {
      anchor = "#job";
      await exampleForJob(deps, user.id, itemId, String(form.get("job") ?? ""));
    } else if (action === "words") {
      anchor = "#words";
      await explainBack(deps, user.id, itemId, String(form.get("words") ?? ""));
    } else if (action === "tried") {
      anchor = "#task";
      await markTried(deps, user.id, itemId, value === "yes");
    } else if (action === "rate") {
      anchor = "#rate";
      await rateLesson(deps, user.id, itemId, { helpful: value === "yes" });
    } else if (action === "report") {
      anchor = "#rate";
      await rateLesson(deps, user.id, itemId, {
        report: String(form.get("report") ?? ""),
      });
    }
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    query = `?error=${encodeURIComponent(error.message)}`;
    anchor = "";
  }
  revalidatePath("/app", "layout");
  redirect(`/app/lesson/${encodeURIComponent(itemId)}${query}${anchor}`);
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

/** Something that opens in place. */
function Reveal({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="faq">
      <summary>{title}</summary>
      <div className="flex flex-col gap-3 pb-5">{children}</div>
    </details>
  );
}

export default async function LessonPage({ params, searchParams }: PageProps<"/app/lesson/[id]">) {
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
        <Link href="/app">Back to today</Link>
      </>
    );
  }
  const [right, total] = String(score ?? "").split("-");
  const admin = await isAdmin(user.id);
  const hidden = <input type="hidden" name="item" value={lesson.itemId} />;
  const shareUrl = absolute(`${lesson.sharePath}${lesson.done ? "?done=1" : ""}`);
  const shareText = lesson.done
    ? `I just learned "${lesson.title}" (${lesson.skill}) on SkillPath.`
    : `A short lesson on ${lesson.skill}: ${lesson.title}`;

  const steps: Step[] = [];
  const { warmup } = lesson;
  if (warmup) {
    steps.push({
      id: "warmup",
      title: "Warm up",
      content: (
        <>
          <section className={`${card} card--review flex flex-col gap-3`}>
            <h2 className="subtitle">Warm up first</h2>
            <p>
              From &ldquo;{warmup.topic}&rdquo;: {warmup.question}
            </p>
            <ul className="m-0 list-disc pl-6">
              {warmup.options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ul>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                Show the answer
              </summary>
              <p>
                <strong>{warmup.options[warmup.correctIndex]}.</strong> {warmup.explanation}
              </p>
            </details>
          </section>
        </>
      ),
    });
  }
  steps.push({
    id: "lesson",
    title: "Read",
    content: (
      <>
        <Listen text={`${lesson.title}.\n${lesson.body}\n${lesson.takeaway}`} />
        <article className="enter flex flex-col gap-4 text-[1.125rem] leading-relaxed">
          <Body text={lesson.body} />
        </article>
      </>
    ),
  });
  steps.push({
    id: "explain",
    title: "Understand it",
    content: (
      <>
        <section aria-label="Explain it differently" id="job" className="scroll-mt-24">
          <Reveal title="Say it more simply">
            <p>{lesson.simpler}</p>
          </Reveal>
          <Reveal title="Give me another example">
            <p>{lesson.example}</p>
          </Reveal>
          <details className="faq" open={Boolean(lesson.jobExample)}>
            <summary>Use my job</summary>
            <div className="flex flex-col gap-3 pb-5">
              {lesson.jobExample && (
                <p className="note">
                  <strong>For a {lesson.jobExample.job}:</strong> {lesson.jobExample.text}
                </p>
              )}
              <form action={act} className="flex flex-col items-start gap-3">
                {hidden}
                <input
                  name="job"
                  aria-label="Your job"
                  required
                  maxLength={80}
                  placeholder="For example, shop supervisor"
                  className={field}
                />
                <SubmitButton name="action" value="job" pending="Writing…" className={quietButton}>
                  Show an example for my job
                </SubmitButton>
              </form>
            </div>
          </details>
        </section>
        <p className={`${card} !bg-(--color-accent)`}>
          <strong>Remember:</strong> {lesson.takeaway}
        </p>
      </>
    ),
  });
  for (const [kind, heading] of cardGroups) {
    const cards = lesson.cards.filter((c) => c.kind === kind);
    if (cards.length === 0) continue;
    steps.push({
      id: kind,
      title: heading,
      content: (
        <section className="flex flex-col gap-3">
          <h2 className="subtitle">{heading}</h2>
          <div>
            {cards.map((c) => (
              <Reveal key={c.front} title={c.front}>
                {c.weak && <p className="muted">Vague: &ldquo;{c.weak}&rdquo;</p>}
                {kind === "message" && <p>Clearer: &ldquo;{c.example}&rdquo;</p>}
                <p>{c.meaning}</p>
                {kind === "term" && <p className="muted">&ldquo;{c.example}&rdquo;</p>}
                {kind === "ai" && c.example && (
                  <>
                    <p className="note whitespace-pre-wrap">{c.example}</p>
                    <CopyText text={c.example} />
                    <p className="font-semibold">How to check the answer is correct</p>
                    <ol className="m-0 list-decimal pl-6">
                      {c.verify?.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <p className="muted">
                      Never paste names or private company information into an AI tool.
                    </p>
                  </>
                )}
              </Reveal>
            ))}
          </div>
        </section>
      ),
    });
  }
  steps.push({
    id: "scenario",
    title: "What would you do?",
    content: (
      <>
        <section className="flex flex-col gap-3">
          <h2 className="subtitle">What would you do?</h2>
          <p>{lesson.scenario.situation}</p>
          {lesson.scenario.choices.map((c) => (
            <details key={c.text} className="group">
              <summary className="choice list-none">{c.text}</summary>
              <p className={`note mt-3 ${c.best ? "note--good" : ""}`}>
                <strong>{c.best ? "A good choice." : "There is a better way."}</strong> {c.outcome}
              </p>
            </details>
          ))}
        </section>
      </>
    ),
  });
  steps.push({
    id: "quiz",
    title: "Quiz",
    content: (
      <>
        {lesson.done && right && total && (
          <p role="status" className="note note--good enter flex items-center gap-3">
            <Tick className="h-6 w-6 shrink-0" />
            <span>
              You got {right} of {total} right.{" "}
              {right === total ? "Well done." : "Read the answers below."}
            </span>
          </p>
        )}

        <form action={act} className="flex flex-col gap-10">
          {hidden}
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
          {!lesson.done && (
            <SubmitButton name="action" value="finish" pending="Checking…" className={button}>
              Finish
            </SubmitButton>
          )}
        </form>
      </>
    ),
  });
  if (lesson.done) {
    steps.push({
      id: "task",
      title: "Try it at work",
      content: (
        <>
          <section id="task" className={`${card} flex scroll-mt-24 flex-col gap-3`}>
            <h2 className="subtitle">Try it at work</h2>
            <p>{lesson.task}</p>
            {lesson.tried === null ? (
              <form action={act} className="flex flex-wrap items-center gap-3 pb-1">
                {hidden}
                <SubmitButton name="action" value="tried:yes" className={quietButton}>
                  I tried it
                </SubmitButton>
                <p className="muted">Not yet? We will ask again tomorrow.</p>
              </form>
            ) : (
              <p className="note note--good">
                {lesson.tried ? "You tried it." : "Noted. It is still worth a go."}
              </p>
            )}
          </section>
        </>
      ),
    });
  }
  if (lesson.done) {
    steps.push({
      id: "words",
      title: "In your own words",
      content: (
        <>
          <section id="words" className="flex scroll-mt-24 flex-col gap-3">
            <h2 className="subtitle">Say it in your own words</h2>
            <p className="muted">Explain this to a new colleague in two sentences.</p>
            {lesson.ownWords && (
              <p className="note">
                <strong>Feedback:</strong> {lesson.ownWords.feedback}
              </p>
            )}
            <form action={act} className="flex flex-col items-start gap-3">
              {hidden}
              <textarea
                name="words"
                aria-label="Your explanation"
                rows={4}
                required
                maxLength={1000}
                defaultValue={lesson.ownWords?.text}
                className={field}
              />
              <SubmitButton name="action" value="words" pending="Reading…" className={quietButton}>
                Get feedback
              </SubmitButton>
            </form>
          </section>
        </>
      ),
    });
  }
  if (lesson.done) {
    steps.push({
      id: "interview",
      title: "Interview question",
      content: (
        <>
          <section>
            <Reveal title="Interview question">
              <p>
                <strong>{lesson.interview.question}</strong>
              </p>
              <p>{lesson.interview.answer}</p>
            </Reveal>
          </section>
        </>
      ),
    });
  }
  steps.push({
    id: "finish",
    title: "Wrap up",
    content: (
      <>
        <Share
          url={shareUrl}
          text={shareText}
          label={lesson.done ? "Share what you learned" : "Share this lesson"}
        />

        <section id="rate" className="flex scroll-mt-24 flex-col gap-3">
          <p className="muted">
            Written and checked by AI, not by a person. Confirm anything important with an official
            source.
          </p>
          <form action={act} className="flex flex-wrap items-center gap-3 pb-1">
            {hidden}
            <p className="font-semibold">Was this lesson helpful?</p>
            {(["yes", "no"] as const).map((value) => (
              <SubmitButton
                key={value}
                name="action"
                value={`rate:${value}`}
                aria-pressed={lesson.helpful === (value === "yes")}
                className={`${quietButton} aria-pressed:!bg-(--color-accent)`}
              >
                {value === "yes" ? "Yes" : "No"}
              </SubmitButton>
            ))}
          </form>
          {lesson.reported ? (
            <p className="note">Your report is saved. An admin can read it.</p>
          ) : (
            <details>
              <summary className="link-button flex cursor-pointer items-center">
                Report a mistake
              </summary>
              <form action={act} className="mt-3 flex flex-col items-start gap-3">
                {hidden}
                <textarea
                  name="report"
                  aria-label="What is wrong"
                  rows={3}
                  required
                  maxLength={1000}
                  className={field}
                />
                <SubmitButton
                  name="action"
                  value="report"
                  pending="Sending…"
                  className={quietButton}
                >
                  Send report
                </SubmitButton>
              </form>
            </details>
          )}
        </section>

        <Link href="/app" className={lesson.done ? button : "self-center"}>
          Back to today
        </Link>
      </>
    ),
  });

  return (
    <>
      <header className="enter flex flex-col gap-2">
        <h1 className="title">{lesson.title}</h1>
        <p className="muted">
          {lesson.kind === "review" ? "Review" : "New today"} in {lesson.skill}, {lesson.level}{" "}
          level
        </p>
        {lesson.why && <p className="font-semibold">{lesson.why}</p>}
        {admin && (
          <Link
            href={`/admin/share?id=${lesson.sharePath.split("/").pop()}`}
            className="btn btn--small self-start"
          >
            Make a social post
          </Link>
        )}
      </header>
      <ErrorNote message={typeof error === "string" ? error : undefined} />

      <Deck key={lesson.itemId} name={`lesson-step:${lesson.itemId}`} steps={steps} />
    </>
  );
}
