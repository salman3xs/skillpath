import { listTaxonomy } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { AdminError, hideEntry, type Kind, mergeEntries } from "@skillpath/research";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { ErrorNote, field, quietButton } from "@/lib/ui";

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
    redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/admin/catalogue");
  redirect("/admin/catalogue");
}

export default async function AdminCatalogue({ searchParams }: PageProps<"/admin/catalogue">) {
  await requireAdmin();
  const { error } = await searchParams;
  const db = getDb();
  const [skillList, roleList] = await Promise.all([
    listTaxonomy(db, "skill"),
    listTaxonomy(db, "role"),
  ]);

  return (
    <>
      <h1 className="title">Roles and skills</h1>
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
          <ul className="divide-y divide-(--color-edge) text-sm">
            {entries.map((entry) => (
              <li key={entry.id} className="space-y-1 py-2">
                <p>
                  {entry.name} <span className="muted">· {entry.status}</span>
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
    </>
  );
}
