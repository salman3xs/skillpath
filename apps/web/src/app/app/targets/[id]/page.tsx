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
import { button, ErrorNote, field, quietButton } from "@/lib/ui";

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

  const small = "rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-40";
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
      <h1 className="text-2xl font-semibold">{view.role}</h1>
      <ErrorNote message={error} />
      {typeof note === "string" && (
        <p role="status" className="text-sm text-green-800">
          {note.slice(0, 200)}
        </p>
      )}

      {view.state === "researching" && (
        <>
          <AutoRefresh />
          <p role="status" className="rounded-lg bg-slate-100 p-4">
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
            <ol className="space-y-2">
              {kept.map((skill, i) => (
                <li key={skill.skillId} className="rounded-lg border border-slate-200 p-3">
                  <p className="flex justify-between gap-2 font-medium">
                    <span>
                      {i + 1}. {skill.name}
                    </span>
                    {statusLabel[skill.status] && (
                      <span className="text-sm font-normal text-green-800">
                        {statusLabel[skill.status]}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-600">{why(skill, view)}</p>
                  <p className="text-xs text-slate-500">
                    {skill.requiredLevel && `Needs ${skill.requiredLevel}. `}
                    {skill.userLevel && `You: ${skill.userLevel}. `}
                    {skill.topics > 0 && `${skill.topics} topics.`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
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
                </li>
              ))}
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
