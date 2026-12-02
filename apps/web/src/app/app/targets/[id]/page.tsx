import {
  addPastedJd,
  confirmTarget,
  editPath,
  getTargetView,
  lookupAndWait,
  rejectionMessage,
  removeTarget,
  retryRoleResearch,
  startCheck,
  type TargetView,
  UserError,
} from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { AutoRefresh, SubmitButton } from "@/lib/client";
import { startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { Bar, button, card, Chip, ErrorNote, field, quietButton, Tick } from "@/lib/ui";

async function act(form: FormData) {
  "use server";
  const user = await requireUser();
  const id = String(form.get("target"));
  const [action, skillId = ""] = String(
    form.get("choice") ? "add" : (form.get("action") ?? "add"),
  ).split(":");
  const here = (query: Record<string, string> = {}) =>
    `/app/targets/${encodeURIComponent(id)}?${new URLSearchParams(query)}`;
  let next = here();
  try {
    const deps = await startDeps();
    if (action === "up" || action === "down") {
      await editPath(deps, user.id, id, {
        type: "move",
        skillId,
        by: action === "up" ? -1 : 1,
      });
    } else if (action === "queued" || action === "known" || action === "removed") {
      await editPath(deps, user.id, id, { type: "status", skillId, status: action });
    } else if (action === "confirm") {
      await confirmTarget(deps, user.id, id);
      next = "/app";
    } else if (action === "retry") {
      await retryRoleResearch(deps, user.id, id);
    } else if (action === "check") {
      next = `/app/checks/${(await startCheck(deps, user.id, id)).id}`;
    } else if (action === "forget") {
      await removeTarget(deps, user.id, id);
      next = "/app/roles";
    } else if (action === "paste") {
      await addPastedJd(deps, user.id, id, { title: "", text: String(form.get("jd") ?? "") });
      next = here({ note: "Thank you. A list needs at least 5 matching job descriptions." });
    } else {
      const typed = String(form.get("choice") ?? form.get("term") ?? "").trim();
      const result = await lookupAndWait(deps, user.id, "skill", typed);
      if (result.status === "matched") {
        await editPath(deps, user.id, id, { type: "add", skillId: result.id });
        next = here({ note: `Added ${result.name}.` });
      } else if (result.status === "ambiguous") {
        next = here({ term: typed, choices: result.choices.join("|") });
      } else {
        next = here({ error: rejectionMessage("skill", result) });
      }
    }
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next = here({ error: error.message });
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

type PathSkill = TargetView["skills"][number];

function why(skill: PathSkill, view: TargetView) {
  if (skill.origin === "user") return "Added by you.";
  const asked =
    skill.share === null
      ? view.evidence === "model"
        ? "Estimated by AI."
        : "No longer in recent job posts."
      : `Asked in ${Math.round(skill.share * 100)}% of recent job posts.`;
  return `${asked} ${skill.reason ?? ""}`;
}

const statusLabel = {
  queued: null,
  learning: "Learning",
  done: "Done",
  known: "You know this",
  removed: "Removed",
} as const;

export default async function TargetPage({ params, searchParams }: PageProps<"/app/targets/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { error, note, term, choices } = await searchParams;
  const view = await getTargetView(getDb(), user.id, id).catch((e) => {
    if (e instanceof UserError) notFound();
    throw e;
  });
  const options = typeof choices === "string" ? choices.split("|").slice(0, 5) : [];
  const kept = view.skills.filter((s) => s.status !== "removed");
  const removed = view.skills.filter((s) => s.status === "removed");

  const small =
    "rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs transition hover:border-brand-500 hover:text-brand-700 active:scale-95 disabled:opacity-40";
  const control = (action: string, label: string, text: string, disabled = false) => (
    <SubmitButton
      name="action"
      value={action}
      aria-label={label}
      disabled={disabled}
      className={small}
    >
      {text}
    </SubmitButton>
  );

  return (
    <>
      <header className="animate-rise rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-violet-500 p-6 text-white shadow-lg shadow-brand-600/30">
        <p className="text-xs uppercase tracking-wide text-brand-100">Your path to</p>
        <h1 className="text-2xl font-semibold">{view.role}</h1>
      </header>
      <ErrorNote message={error} />
      {typeof note === "string" && (
        <p role="status" className="text-sm text-green-800">
          {note.slice(0, 200)}
        </p>
      )}

      {view.state === "researching" && (
        <>
          <AutoRefresh />
          <p role="status" className={`${card} animate-pulse`}>
            {view.stage}…
            <br />
            <span className="text-sm text-slate-600">
              We are reading current job posts. This usually takes under a minute.
            </span>
          </p>
        </>
      )}

      {view.state === "failed" && (
        <form action={act} className="space-y-3">
          <input type="hidden" name="target" value={view.id} />
          <ErrorNote message={view.error ?? undefined} />
          <SubmitButton name="action" value="retry" pending="Starting…" className={button}>
            Try again
          </SubmitButton>
        </form>
      )}

      {view.state === "ready" && (
        <>
          <p className="text-slate-600">
            {view.evidence === "jd"
              ? `Recommended from ${view.relevantPosts} recent job posts.`
              : "We found too few job posts for this role, so AI drafted this list. Treat it as a starting point."}{" "}
            {view.confirmed
              ? "Changes apply to your plan at once."
              : "Put the skills in your order, remove what you do not want, then confirm."}
          </p>

          <form action={act} className="space-y-4">
            <input type="hidden" name="target" value={view.id} />
            {/* Pressing Enter in the add box must add, not move a skill. */}
            <button type="submit" name="action" value="add" className="sr-only" tabIndex={-1}>
              Add
            </button>
            <ol className="stagger relative space-y-4 pl-9 before:absolute before:bottom-4 before:left-[15px] before:top-3 before:w-0.5 before:rounded-full before:bg-gradient-to-b before:from-brand-500 before:via-brand-200 before:to-slate-200 before:content-['']">
              {kept.map((skill, i) => {
                const tone =
                  skill.status === "done"
                    ? "bg-leaf-500 text-white"
                    : skill.status === "learning"
                      ? "animate-glow bg-brand-600 text-white"
                      : skill.status === "known"
                        ? "bg-slate-400 text-white"
                        : "border-2 border-brand-500 bg-white text-brand-700";
                return (
                  <li key={skill.skillId} className="relative">
                    <span
                      className={`absolute -left-9 top-3 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold shadow-sm ${tone}`}
                      aria-hidden="true"
                    >
                      {skill.status === "done" || skill.status === "known" ? (
                        <Tick className="h-4 w-4" />
                      ) : (
                        i + 1
                      )}
                    </span>
                    <div className={`${card} space-y-2 p-4`}>
                      <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span>
                          {i + 1}. {skill.name}
                        </span>
                        {statusLabel[skill.status] && (
                          <Chip tone={skill.status === "learning" ? "brand" : "leaf"}>
                            {statusLabel[skill.status]}
                          </Chip>
                        )}
                      </p>
                      {skill.share !== null && (
                        <div className="space-y-1">
                          <Bar value={Math.round(skill.share * 100)} max={100} />
                          <p className="text-xs text-slate-500">
                            Asked in {Math.round(skill.share * 100)}% of recent job posts
                          </p>
                        </div>
                      )}
                      <p className="text-sm text-slate-600">{why(skill, view)}</p>
                      <p className="flex flex-wrap gap-1.5 text-xs">
                        {skill.requiredLevel && <Chip tone="sun">Needs {skill.requiredLevel}</Chip>}
                        {skill.userLevel && <Chip tone="leaf">You: {skill.userLevel}</Chip>}
                        {skill.topics > 0 && (
                          <Chip>
                            {skill.subtopics.filter((t) => t.learned).length}/{skill.topics} topics
                          </Chip>
                        )}
                      </p>
                      {skill.subtopics.length > 0 && (
                        <details className="group text-sm">
                          <summary className="cursor-pointer select-none text-brand-700 transition hover:text-brand-600">
                            See the {skill.subtopics.length} topics
                          </summary>
                          <ul className="mt-2 space-y-1.5 border-l-2 border-brand-100 pl-4">
                            {skill.subtopics.map((topic) => (
                              <li key={topic.name} className="relative flex items-center gap-2">
                                <span className="absolute -left-4 h-0.5 w-3 bg-brand-100" />
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${topic.learned ? "bg-leaf-500 text-white" : "border border-slate-300"}`}
                                >
                                  {topic.learned && <Tick className="h-3 w-3" />}
                                </span>
                                <span className={topic.learned ? "text-slate-500" : ""}>
                                  {topic.name}
                                </span>
                                <span className="ml-auto text-xs text-slate-400">{topic.level}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {control(`up:${skill.skillId}`, `Move ${skill.name} up`, "↑", i === 0)}
                        {control(
                          `down:${skill.skillId}`,
                          `Move ${skill.name} down`,
                          "↓",
                          i === kept.length - 1,
                        )}
                        {skill.status === "known"
                          ? control(`queued:${skill.skillId}`, `Learn ${skill.name}`, "Learn it")
                          : control(
                              `known:${skill.skillId}`,
                              `I know ${skill.name}`,
                              "I know this",
                            )}
                        {control(`removed:${skill.skillId}`, `Remove ${skill.name}`, "Remove")}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {removed.length > 0 && (
              <details className="text-sm">
                <summary>Removed ({removed.length})</summary>
                <ul className="mt-2 space-y-2">
                  {removed.map((skill) => (
                    <li key={skill.skillId} className="flex justify-between gap-2">
                      {skill.name}
                      {control(`queued:${skill.skillId}`, `Restore ${skill.name}`, "Restore")}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="space-y-2">
              <label htmlFor="term" className="text-sm font-medium">
                Add a skill
              </label>
              <div className="flex gap-2">
                <input id="term" name="term" maxLength={120} className={field} />
                <SubmitButton name="action" value="add" pending="Looking…" className={quietButton}>
                  Add
                </SubmitButton>
              </div>
              {options.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm">What do you mean by &ldquo;{String(term)}&rdquo;?</p>
                  <div className="flex flex-wrap gap-2">
                    {options.map((option) => (
                      <SubmitButton
                        key={option}
                        name="choice"
                        value={option}
                        className={quietButton}
                      >
                        {option}
                      </SubmitButton>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {view.confirmed ? (
              <SubmitButton name="action" value="check" pending="Starting…" className={button}>
                Check the current market
              </SubmitButton>
            ) : (
              <SubmitButton name="action" value="confirm" pending="Saving…" className={button}>
                Confirm my path
              </SubmitButton>
            )}
          </form>

          {view.evidence === "model" && (
            <form action={act} className="space-y-2">
              <input type="hidden" name="target" value={view.id} />
              <label htmlFor="jd" className="text-sm font-medium">
                Have a job description for this role? Paste it
              </label>
              <textarea id="jd" name="jd" rows={6} maxLength={20000} required className={field} />
              <p className="text-xs text-slate-500">
                Contact details are removed. The text is then used for everyone targeting this
                role.
              </p>
              <SubmitButton name="action" value="paste" pending="Adding…" className={quietButton}>
                Add job description
              </SubmitButton>
            </form>
          )}
        </>
      )}

      <form action={act}>
        <input type="hidden" name="target" value={view.id} />
        <SubmitButton name="action" value="forget" className="text-sm text-slate-600 underline">
          Stop targeting this role
        </SubmitButton>
      </form>
    </>
  );
}
