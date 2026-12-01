import { completeItem, getToday, resumeState, startCheck, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoRefresh, SubmitButton } from "@/lib/client";
import { startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { button, ErrorNote, quietButton } from "@/lib/ui";

async function act(form: FormData) {
  "use server";
  const user = await requireUser();
  let next = "/app";
  try {
    const deps = await startDeps();
    const check = form.get("check");
    if (check) {
      next = `/app/checks/${(await startCheck(deps, user.id, String(check))).id}`;
    } else {
      await completeItem(deps, user.id, String(form.get("item")));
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
      <>
        <h1 className="text-2xl font-semibold">Where do you want to go?</h1>
        <p className="text-slate-600">
          {draft
            ? `Check the skills for ${draft.role} and confirm your path.`
            : "Choose the role you are working towards."}
        </p>
        <Link href={draft ? `/app/targets/${draft.id}` : "/app/roles"} className={button}>
          {draft ? "Review my path" : "Choose a role"}
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Today</h1>
      <ErrorNote message={error} />

      {confirmed
        .filter((t) => t.checkDue)
        .map((t) => (
          <form
            key={t.id}
            action={act}
            className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4"
          >
            <p>Check whether the skills for {t.role} have changed?</p>
            <input type="hidden" name="check" value={t.id} />
            <SubmitButton pending="Starting…" className={quietButton}>
              Check now
            </SubmitButton>
          </form>
        ))}

      {today.due.map((item) => (
        <article key={item.id} className="space-y-2 rounded-xl border border-slate-300 p-4">
          <p className="text-sm text-slate-500">
            {item.kind === "review" ? "Review" : "New today"} · {item.skill} · {item.level}
          </p>
          <h2 className="text-xl font-semibold">{item.topic}</h2>
          <p className="text-slate-700">{item.description}</p>
          <form action={act}>
            <input type="hidden" name="item" value={item.id} />
            <SubmitButton pending="Saving…" className={button}>
              {item.kind === "review" ? "I have reviewed this" : "I have learned this"}
            </SubmitButton>
          </form>
        </article>
      ))}
      {today.due.length > 0 && (
        <p className="text-sm text-slate-500">
          Short lessons and quizzes for each topic arrive in a later milestone.
        </p>
      )}

      {today.preparing.length > 0 && !today.researchLimited && (
        <>
          <AutoRefresh seconds={4} />
          <p role="status" className="rounded-lg bg-slate-100 p-4">
            Preparing your topics for {today.preparing.join(", ")}… This takes a minute or two.
          </p>
        </>
      )}
      {today.preparing.length > 0 && today.researchLimited && (
        <p role="status" className="rounded-lg bg-slate-100 p-4">
          Today&apos;s research limit is reached. Topics for {today.preparing.join(", ")} will be
          prepared tomorrow.
        </p>
      )}
      {today.due.length === 0 && today.preparing.length === 0 && (
        <p className="rounded-lg bg-green-50 p-4 text-green-900">
          {today.learnedToday
            ? "Done for today. Your next topic comes tomorrow."
            : "Nothing is waiting today."}
        </p>
      )}

      {today.upcoming.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Up next</h2>
          <ul className="divide-y divide-slate-200 text-sm">
            {today.upcoming.map((item) => (
              <li key={item.id} className="flex gap-3 py-2">
                <span className="w-24 shrink-0 text-slate-500">{dayName(item.date)}</span>
                <span>
                  {item.topic}
                  <span className="text-slate-500">
                    {" "}
                    · {item.kind === "review" ? "review" : item.skill}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Your paths</h2>
        {today.progress.map((p) => (
          <Link key={p.targetId} href={`/app/targets/${p.targetId}`} className="block space-y-1">
            <span className="flex justify-between text-sm">
              <span className="underline">{p.role}</span>
              <span className="text-slate-500">
                {p.learned} of {p.total} topics
              </span>
            </span>
            <progress value={p.learned} max={Math.max(p.total, 1)} className="w-full" />
          </Link>
        ))}
      </section>
    </>
  );
}
