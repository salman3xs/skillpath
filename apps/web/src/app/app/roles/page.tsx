import {
  createTarget,
  listTargets,
  lookupAndWait,
  rejectionMessage,
  requireConfirmedResume,
  suggestRoles,
  UserError,
} from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { button, ErrorNote, field, quietButton } from "@/lib/ui";

const page = (query: Record<string, string>) => `/app/roles?${new URLSearchParams(query)}`;

async function choose(form: FormData) {
  "use server";
  const user = await requireUser();
  const typed = String(form.get("choice") ?? form.get("role") ?? "").trim();
  let next: string;
  try {
    await requireConfirmedResume(getDb(), user.id);
    const deps = await startDeps();
    const result = await lookupAndWait(deps, user.id, "role", typed);
    if (result.status === "matched") {
      next = `/app/targets/${(await createTarget(deps, user.id, result.id)).id}`;
    } else if (result.status === "ambiguous") {
      next = page({ term: typed, choices: result.choices.join("|") });
    } else {
      next = page({ error: rejectionMessage("role", result) });
    }
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next = page({ error: error.message });
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

export default async function RolesPage({ searchParams }: PageProps<"/app/roles">) {
  const user = await requireUser();
  const { error, term, choices } = await searchParams;
  const db = getDb();
  const ready = await requireConfirmedResume(db, user.id).then(
    () => true,
    (e) => {
      if (e instanceof UserError) return false;
      throw e;
    },
  );
  if (!ready) redirect("/app");
  const [targets, suggestions] = await Promise.all([
    listTargets(db, user.id),
    suggestRoles(db, user.id),
  ]);
  const options = typeof choices === "string" ? choices.split("|").slice(0, 5) : [];

  return (
    <>
      <h1 className="text-2xl font-semibold">Choose your target role</h1>
      <ErrorNote message={error} />
      {targets.length > 0 && (
        <ul className="space-y-2">
          {targets.map((target) => (
            <li key={target.id}>
              <Link
                href={`/app/targets/${target.id}`}
                className="flex justify-between rounded-lg border border-slate-300 px-4 py-3"
              >
                <span>{target.role}</span>
                <span className="text-sm text-slate-500">
                  {target.confirmedAt ? "Active" : "Not confirmed"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <form action={choose} className="space-y-3">
        <label htmlFor="role" className="text-sm font-medium">
          Which role do you want?
        </label>
        <input
          id="role"
          name="role"
          required
          maxLength={120}
          placeholder="For example, HR Manager"
          className={field}
        />
        <SubmitButton pending="Looking…" className={button}>
          Continue
        </SubmitButton>
      </form>

      {options.length > 0 && (
        <form action={choose} className="space-y-2">
          <p>What do you mean by &ldquo;{String(term)}&rdquo;?</p>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <SubmitButton key={option} name="choice" value={option} className={quietButton}>
                {option}
              </SubmitButton>
            ))}
          </div>
        </form>
      )}

      {suggestions.length > 0 && (
        <form action={choose} className="space-y-2">
          <p className="text-sm font-medium">Suggested from your resume</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((name) => (
              <SubmitButton
                key={name}
                name="choice"
                value={name}
                pending="Looking…"
                className={quietButton}
              >
                {name}
              </SubmitButton>
            ))}
          </div>
        </form>
      )}
    </>
  );
}
