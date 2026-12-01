import { listJobSources, listResearchRuns, listTaxonomy, saveJobSource } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { AdminError, hideEntry, type Kind, mergeEntries } from "@skillpath/research";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { button, ErrorNote, field, quietButton } from "@/lib/ui";

async function requireAdmin() {
  const user = await requireUser();
  if (!(await isAdmin(user.id))) notFound();
}

async function tidy(form: FormData) {
  "use server";
  await requireAdmin();
  const kind = String(form.get("kind")) as Kind;
  const id = String(form.get("id"));
  try {
    if (form.get("action") === "hide") await hideEntry(getDb(), kind, id);
    else await mergeEntries(getDb(), kind, id, String(form.get("intoId")));
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    redirect(`/admin?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/admin");
  redirect("/admin");
}

async function toggleSource(form: FormData) {
  "use server";
  await requireAdmin();
  await saveJobSource(
    getDb(),
    plugins.jdSources.map((s) => s.id),
    {
      adapter: String(form.get("adapter")),
      companySlug: String(form.get("companySlug")),
      companyName: String(form.get("companyName")),
      active: form.get("active") === "true",
    },
  );
  revalidatePath("/admin");
  redirect("/admin");
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const { error } = await searchParams;
  const db = getDb();
  const [skillList, roleList, runs, sources] = await Promise.all([
    listTaxonomy(db, "skill"),
    listTaxonomy(db, "role"),
    listResearchRuns(db, 20),
    listJobSources(db),
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold">Admin</h1>
      <ErrorNote message={error} />
      {(
        [
          ["role", "Roles", roleList],
          ["skill", "Skills", skillList],
        ] as const
      ).map(([kind, title, entries]) => (
        <section key={kind} className="space-y-2">
          <h2 className="font-semibold">
            {title} (newest {entries.length})
          </h2>
          <ul className="divide-y divide-slate-200 text-sm">
            {entries.map((entry) => (
              <li key={entry.id} className="space-y-1 py-2">
                <p>
                  {entry.name} <span className="text-slate-500">· {entry.status}</span>
                </p>
                {entry.status !== "hidden" && (
                  <form action={tidy} className="flex gap-2">
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="id" value={entry.id} />
                    <select name="intoId" aria-label="Merge into" className={`${field} flex-1`}>
                      {entries
                        .filter((o) => o.id !== entry.id && o.status !== "hidden")
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                    </select>
                    <button name="action" value="merge" className={quietButton}>
                      Merge into
                    </button>
                    <button name="action" value="hide" className={quietButton}>
                      Hide
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="space-y-2">
        <h2 className="font-semibold">Recent research</h2>
        <ul className="space-y-1 text-sm">
          {runs.map((run) => (
            <li key={run.id}>
              {run.query} · {run.status} · {run.jdsRelevant} posts
              {run.error && <span className="text-red-700"> · {run.error}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Companies collected from</h2>
        <ul className="divide-y divide-slate-200 text-sm">
          {sources.map((source) => (
            <li key={source.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {source.companyName} · {source.postings} posts
                {!source.active && " · paused"}
              </span>
              <form action={toggleSource}>
                <input type="hidden" name="adapter" value={source.adapter} />
                <input type="hidden" name="companySlug" value={source.companySlug} />
                <input type="hidden" name="companyName" value={source.companyName} />
                <input type="hidden" name="active" value={String(!source.active)} />
                <button className={quietButton}>{source.active ? "Pause" : "Resume"}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={toggleSource} className="space-y-2">
          <input type="hidden" name="active" value="true" />
          <select name="adapter" aria-label="Source" className={field}>
            {plugins.jdSources.map((s) => (
              <option key={s.id}>{s.id}</option>
            ))}
          </select>
          <input name="companySlug" required placeholder="Board name in the address" className={field} />
          <input name="companyName" required placeholder="Company name" className={field} />
          <button className={button}>Add company</button>
        </form>
      </section>
    </>
  );
}
