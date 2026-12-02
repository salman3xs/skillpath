import { getLesson, getToday, resumeState, startCheck, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoRefresh, SubmitButton } from "@/lib/client";
import { lessonDeps, startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { Bar, button, card, Chip, ErrorNote, quietButton, Ring, Tick } from "@/lib/ui";

async function act(form: FormData) {
  "use server";
  const user = await requireUser();
  let next: string;
  try {
    const deps = await startDeps();
    const check = form.get("check");
    if (check) {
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
      <section className={`${card} animate-rise space-y-4 text-center`}>
        <p className="animate-sway text-5xl" aria-hidden="true">
          🧭
        </p>
        <h1 className="text-2xl font-semibold">Where do you want to go?</h1>
        <p className="text-slate-600">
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
      <header className="animate-rise flex items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-violet-500 p-6 text-white shadow-lg shadow-brand-600/30">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Today</h1>
          <p className="text-sm text-brand-100">
            {today.learnedToday
              ? "You did your five minutes. Nice work."
              : today.due.length > 0
                ? "Five minutes is all it takes."
                : "Your path is up to date."}
          </p>
          {today.streak > 0 && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-medium">
              <span className="animate-flame inline-block" aria-hidden="true">
                🔥
              </span>
              {today.streak} day{today.streak === 1 ? "" : "s"} in a row. Keep it going.
            </p>
          )}
        </div>
        <div className="relative shrink-0">
          <div className="rounded-full bg-white/90 p-1">
            <Ring value={learned} max={total} label={`${learned} of ${total} topics learned`} />
          </div>
          <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-brand-700">
            {learned}/{total}
          </span>
        </div>
      </header>
      <ErrorNote message={error} />

      {confirmed
        .filter((t) => t.checkDue)
        .map((t) => (
          <form
            key={t.id}
            action={act}
            className="animate-rise space-y-2 rounded-2xl border border-amber-300 bg-sun-50 p-4"
          >
            <p>Check whether the skills for {t.role} have changed?</p>
            <input type="hidden" name="check" value={t.id} />
            <SubmitButton pending="Starting…" className={quietButton}>
              Check now
            </SubmitButton>
          </form>
        ))}

      <div className="stagger space-y-4">
        {today.due.map((item) => (
          <article
            key={item.id}
            className={`${card} space-y-3 border-l-4 ${item.kind === "review" ? "border-l-sun-500" : "border-l-brand-500"}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={item.kind === "review" ? "sun" : "brand"}>
                {item.kind === "review" ? "Review" : "New today"}
              </Chip>
              <Chip>{item.skill}</Chip>
              <Chip tone="leaf">{item.level}</Chip>
              <Chip>5 min</Chip>
            </div>
            <h2 className="text-xl font-semibold">{item.topic}</h2>
            <p className="text-slate-600">{item.description}</p>
            <form action={act}>
              <input type="hidden" name="item" value={item.id} />
              <SubmitButton
                pending="Preparing your lesson… (up to a minute)"
                className={`${button} animate-glow`}
              >
                {item.kind === "review" ? "Start review" : "Start lesson"}
              </SubmitButton>
            </form>
          </article>
        ))}
      </div>

      {today.preparing.length > 0 && !today.researchLimited && (
        <>
          <AutoRefresh seconds={4} />
          <p role="status" className={`${card} flex items-center gap-3`}>
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            <span>
              Preparing your topics for {today.preparing.join(", ")}… This takes a minute or two.
            </span>
          </p>
        </>
      )}
      {today.preparing.length > 0 && today.researchLimited && (
        <p role="status" className={card}>
          Today&apos;s research limit is reached. Topics for {today.preparing.join(", ")} will be
          prepared tomorrow.
        </p>
      )}
      {today.due.length === 0 && today.preparing.length === 0 && (
        <p
          className={`${card} animate-pop flex items-center gap-3 border-leaf-500/40 bg-leaf-50 text-green-900`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf-500 text-white">
            <Tick />
          </span>
          {today.learnedToday
            ? "Done for today. Your next topic comes tomorrow."
            : "Nothing is waiting today."}
        </p>
      )}

      {today.upcoming.length > 0 && (
        <section className={`${card} space-y-3`}>
          <h2 className="font-semibold">Up next</h2>
          <ol className="stagger relative space-y-3 border-l-2 border-dashed border-brand-200 pl-5 text-sm">
            {today.upcoming.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-brand-500 bg-white" />
                <span className="text-xs font-medium text-brand-700">{dayName(item.date)}</span>
                <p>
                  {item.topic}
                  <span className="text-slate-500">
                    {" "}
                    · {item.kind === "review" ? "review" : item.skill}
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Your paths</h2>
        <div className="stagger space-y-3">
          {today.progress.map((p) => (
            <Link
              key={p.targetId}
              href={`/app/targets/${p.targetId}`}
              className={`${card} block space-y-2 transition duration-200 hover:-translate-y-0.5 hover:shadow-md`}
            >
              <span className="flex justify-between text-sm">
                <span className="font-medium text-brand-700 underline decoration-brand-200">
                  {p.role}
                </span>
                <span className="text-slate-500">
                  {p.learned} of {p.total} topics
                </span>
              </span>
              <Bar value={p.learned} max={Math.max(p.total, 1)} />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
