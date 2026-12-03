import { listRejected, listReports, withdrawLesson } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { quietButton } from "@/lib/ui";

async function withdraw(form: FormData) {
  "use server";
  await requireAdmin();
  await withdrawLesson(getDb(), String(form.get("id")));
  revalidatePath("/admin/lessons");
  redirect("/admin/lessons");
}

export default async function AdminLessons() {
  await requireAdmin();
  const db = getDb();
  const [reports, rejected] = await Promise.all([listReports(db), listRejected(db)]);

  return (
    <>
      <h1 className="title">Lessons</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">Lessons that failed the check</h2>
        {rejected.length === 0 && <p className="muted">None.</p>}
        <ul className="divide-y divide-(--color-edge) text-sm">
          {rejected.map((r) => (
            <li key={r.id} className="py-2">
              <p className="font-semibold">{r.title}</p>
              <ul>
                {r.checks?.issues.map((i) => (
                  <li key={i.where + i.problem}>
                    {i.where}: {i.problem}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Reported mistakes</h2>
        {reports.length === 0 && <p className="muted">No reports.</p>}
        <ul className="divide-y divide-(--color-edge) text-sm">
          {reports.map((r) => (
            <li key={r.contentId + r.email} className="py-2">
              <a href={`/share/${r.contentId}`}>{r.title}</a>
              <p>{r.report}</p>
              <p className="muted">{r.email}</p>
              {r.status === "live" ? (
                <form action={withdraw}>
                  <input type="hidden" name="id" value={r.contentId} />
                  <button className={quietButton}>Withdraw and rewrite</button>
                </form>
              ) : (
                <p className="muted">Withdrawn</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
