import {
  addUserSkill,
  confirmSkills,
  getJobQueue,
  getUserSkills,
  lookupAndWait,
  rejectionMessage,
  resumeState,
  saveSkills,
  UserError,
} from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { LEVELS, type Level } from "@skillpath/research";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { requireUser } from "@/lib/session";
import { button, ErrorNote, field, quietButton } from "@/lib/ui";

const page = (query: Record<string, string>) => `/app/skills?${new URLSearchParams(query)}`;

async function save(form: FormData) {
  "use server";
  const user = await requireUser();
  const db = getDb();
  const kept = form.getAll("keep").map((id) => ({
    skillId: String(id),
    level: (LEVELS.find((l) => l === form.get(`level:${id}`)) ?? "intermediate") as Level,
  }));
  const choice = form.get("choice");
  const typed = String(choice ?? form.get("term") ?? "").trim();
  const adding = form.get("action") !== "confirm";
  let next: string;
  try {
    if (!adding) {
      await confirmSkills({ db }, user.id, kept);
      next = "/app/roles";
    } else {
      // Keep the changes on screen before adding to them.
      await saveSkills({ db }, user.id, kept);
      if (!typed) throw new UserError("invalid_request", "Type a skill to add.");
      const result = await lookupAndWait(
        { db, queue: await getJobQueue() },
        user.id,
        "skill",
        typed,
      );
      if (result.status === "matched") {
        await addUserSkill(db, user.id, result.id);
        next = page({ added: result.name });
      } else if (result.status === "ambiguous") {
        next = page({ term: typed, choices: result.choices.join("|") });
      } else {
        next = page({ error: rejectionMessage("skill", result) });
      }
    }
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next = page({ error: error.message });
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

export default async function SkillsPage({ searchParams }: PageProps<"/app/skills">) {
  const user = await requireUser();
  const { error, added, term, choices, read } = await searchParams;
  const db = getDb();
  const state = await resumeState(db, user.id);
  if (!state.parsed) {
    redirect(
      state.latest?.status === "pending" ? `/app/resume/${state.latest.id}` : "/app/resume",
    );
  }
  const held = await getUserSkills(db, user.id);
  const options = typeof choices === "string" ? choices.split("|").slice(0, 5) : [];

  return (
    <>
      <h1 className="text-2xl font-semibold">Your skills</h1>
      <p className="text-slate-600">
        {read || !state.confirmed
          ? "This is what we found in your resume. Untick anything wrong, set your level, add what is missing, then confirm."
          : "Change a level, untick a skill or add one, then confirm."}
      </p>
      <ErrorNote message={error} />
      {typeof added === "string" && (
        <p role="status" className="text-sm text-green-800">
          Added {added}.
        </p>
      )}
      {/* Remounted after each change so the controls show what was saved. */}
      <form
        key={held.map((s) => s.skillId + s.level).join()}
        action={save}
        className="space-y-5"
      >
        <ul className="divide-y divide-slate-200">
          {held.map((skill) => (
            <li key={skill.skillId} className="flex items-center gap-3 py-2">
              <label className="flex flex-1 items-center gap-2">
                <input type="checkbox" name="keep" value={skill.skillId} defaultChecked />
                {skill.name}
              </label>
              <select
                name={`level:${skill.skillId}`}
                aria-label={`Level for ${skill.name}`}
                defaultValue={skill.level}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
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
                  <SubmitButton key={option} name="choice" value={option} className={quietButton}>
                    {option}
                  </SubmitButton>
                ))}
              </div>
            </div>
          )}
        </div>
        <SubmitButton name="action" value="confirm" pending="Saving…" className={button}>
          Confirm my skills
        </SubmitButton>
      </form>
      <Link href="/app/resume" className="text-center text-sm underline">
        Upload a newer resume
      </Link>
    </>
  );
}
