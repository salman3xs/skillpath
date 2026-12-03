import { getLesson, getToday, markTried, resumeState, startCheck, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoRefresh, SubmitButton } from "@/lib/client";
import { lessonDeps, startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { Bar, button, card, ErrorNote, quietButton, Ring, Tick } from "@/lib/ui";

async function act(form: FormData) {
  "use server";
  const user = await requireUser();
  let next: string;
  try {
    const deps = await startDeps();
    const check = form.get("check");
    const tried = form.get("tried");
    if (tried) {
      const [itemId = "", answer] = String(tried).split(":");
      await markTried(deps, user.id, itemId, answer === "yes");
      next = "/app";
    } else if (check) {
      next = `/app/checks/${(await startCheck(deps, user.id, String(check))).id}`;
    } else {
      // Writes the lesson if this is the first time anyone opens the topic.
      const item = String(form.get("item"));
      await getLesson(await lessonDeps(), user.id, item);
      next = `/app/lesson/${item}`;
    }
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next = `/app?error=${encodeURIComponent(error.message)}`;
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export default async function TodayPage({ searchParams }: PageProps<"/app">) {
  const user = await requireUser();
  const { error } = await searchParams;
  const state = await resumeState(getDb(), user.id);

  // The resume comes first; nothing else opens until its skills are confirmed.
  if (!state.confirmed) {
    if (state.parsed) redirect("/app/skills");
    redirect(
      state.latest?.status === "pending" ? `/app/resume/${state.latest.id}` : "/app/resume",
    );
  }
  const today = await getToday(await startDeps(), user.id);
  const confirmed = today.targets.filter((t) => t.confirmed);

  if (confirmed.length === 0) {
    const draft = today.targets[0];
    return (
      <section className={`${card} enter flex flex-col gap-4`}>
        <h1 className="title">Where do you want to go?</h1>
        <p>
          {draft
            ? `Check the skills for ${draft.role} and confirm your path.`
            : "Choose the role you are working towards."}
        </p>
        <Link href={draft ? `/app/targets/${draft.id}` : "/app/roles"} className={button}>
          {draft ? "Review my path" : "Choose a role"}
        </Link>
      </section>
    );
  }

  const learned = today.progress.reduce((n, p) => n + p.learned, 0);
  const total = today.progress.reduce((n, p) => n + p.total, 0);

  return (
    <>
      <header className="enter flex items-center justify-between gap-4">
        <div className="flex flex-col items-start gap-2">
          <h1 className="title">Today</h1>
          <p>
            {today.learnedToday
              ? "You did your five minutes. Nice work."
              : today.due.length > 0
                ? "Five minutes is all it takes."
                : "Your path is up to date."}
          </p>
          {today.streak > 0 && (
            <p className="font-semibold">
              <mark>
                {today.streak} day{today.streak === 1 ? "" : "s"} in a row. Keep it going.
              </mark>
            </p>
          )}
        </div>
        <div className="relative shrink-0">
          <Ring value={learned} max={total} label={`${learned} of ${total} topics learned`} />
          <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold">
            {learned}/{total}
          </span>
        </div>
      </header>
      <ErrorNote message={error} />

      {today.followUp && (
        <form action={act} className="note flex flex-col items-start gap-3 !p-5">
          <h2 className="subtitle">Did you try it?</h2>
          <p>{today.followUp.task}</p>
          <p className="muted">From &ldquo;{today.followUp.topic}&rdquo;</p>
          <div className="flex gap-3 pb-1">
            <SubmitButton name="tried" value={`${today.followUp.itemId}:yes`} className={quietButton}>
              Yes
            </SubmitButton>
            <SubmitButton name="tried" value={`${today.followUp.itemId}:no`} className={quietButton}>
              Not yet
            </SubmitButton>
          </div>
        </form>
      )}

      {confirmed
        .filter((t) => t.checkDue)
        .map((t) => (
          <form key={t.id} action={act} className="note flex flex-col items-start gap-3">
            <p>Check whether the skills for {t.role} have changed?</p>
            <input type="hidden" name="check" value={t.id} />
            <SubmitButton pending="Starting…" className={quietButton}>
              Check now
            </SubmitButton>
          </form>
        ))}

      {today.due.map((item) => (
        <article
          key={item.id}
          className={`${card} ${item.kind === "review" ? "card--review" : ""} enter flex flex-col gap-3`}
        >
          <h2 className="subtitle">{item.topic}</h2>
          <p className="muted">
            {item.kind === "review" ? "Review" : "New today"} in {item.skill}, {item.level} level,
            about 5 minutes
          </p>
          <p>{item.description}</p>
          <form action={act} className="pb-1">
            <input type="hidden" name="item" value={item.id} />
            <SubmitButton pending="Preparing your lesson… (a few minutes the first time)" className={button}>
              {item.kind === "review" ? "Start review" : "Start lesson"}
            </SubmitButton>
          </form>
        </article>
      ))}

      {today.preparing.length > 0 && !today.researchLimited && (
        <>
          <AutoRefresh seconds={4} />
          <p role="status" className="note flex items-center gap-3">
            <span className="spinner" />
            <span>
              Preparing your topics for {today.preparing.join(", ")}… This takes a minute or two.
            </span>
          </p>
        </>
      )}
      {today.preparing.length > 0 && today.researchLimited && (
        <p role="status" className="note">
          Today&apos;s research limit is reached. Topics for {today.preparing.join(", ")} will be
          prepared tomorrow.
        </p>
      )}
      {today.due.length === 0 && today.preparing.length === 0 && (
        <p className="note note--good enter flex items-center gap-3">
          <Tick className="h-6 w-6 shrink-0" />
          {today.learnedToday
            ? "Done for today. Your next topic comes tomorrow."
            : "Nothing is waiting today."}
        </p>
      )}

      {today.upcoming.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="subtitle">Up next</h2>
          <ol className="stem !gap-4">
            {today.upcoming.map((item) => (
              <li key={item.id}>
                <span className="node !top-1" aria-hidden="true" />
                <p>{item.topic}</p>
                <p className="muted">
                  {dayName(item.date)}, {item.kind === "review" ? "review" : item.skill}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={`${card} flex flex-col gap-3`}>
        <h2 className="subtitle">Your week</h2>
        <p>
          {today.week.days} of {today.week.goal} days in the last seven.
          {today.week.days >= today.week.goal ? " Weekly goal reached." : ""}
        </p>
        <Bar value={today.week.days} max={today.week.goal} />
        {today.week.topics.length > 0 && (
          <ul className="m-0 list-disc pl-6">
            {today.week.topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        )}
        <p className="muted">One missed day in seven does not break your streak.</p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="subtitle">Your paths</h2>
        {today.progress.map((p) => (
          <Link
            key={p.targetId}
            href={`/app/targets/${p.targetId}`}
            className="card card--lift !flex flex-col gap-3"
          >
            <span className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{p.role}</span>
              <span className="muted">
                {p.learned} of {p.total} topics
              </span>
            </span>
            <Bar value={p.learned} max={Math.max(p.total, 1)} />
          </Link>
        ))}
      </section>
    </>
  );
}
