import { listJobSources, listResearchRuns, saveJobSource } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { button, field, quietButton } from "@/lib/ui";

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
  revalidatePath("/admin/sources");
  redirect("/admin/sources");
}

export default async function AdminSources() {
  await requireAdmin();
  const db = getDb();
  const [runs, sources] = await Promise.all([listResearchRuns(db, 20), listJobSources(db)]);

  return (
    <>
      <h1 className="title">Job data</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">Recent research</h2>
        <ul className="space-y-1 text-sm">
          {runs.map((run) => (
            <li key={run.id}>
              {run.query} · {run.status} · {run.jdsRelevant} posts
              {run.error && <span className="text-(--color-error)"> · {run.error}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Companies collected from</h2>
        <ul className="divide-y divide-(--color-edge) text-sm">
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
          <input
            name="companySlug"
            required
            placeholder="Board name in the address"
            className={field}
          />
          <input name="companyName" required placeholder="Company name" className={field} />
          <button className={button}>Add company</button>
        </form>
      </section>
    </>
  );
}
