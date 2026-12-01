import { type CheckView, decideCheck, getCheck, UserError } from "@skillpath/core";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AutoRefresh, SubmitButton } from "@/lib/client";
import { startDeps } from "@/lib/deps";
import { requireUser } from "@/lib/session";
import { button, ErrorNote } from "@/lib/ui";

async function decide(form: FormData) {
  "use server";
  const user = await requireUser();
  const id = String(form.get("check"));
  let next = "/app";
  try {
    await decideCheck(await startDeps(), user.id, id, form.getAll("accept").map(String));
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    next = `/app/checks/${encodeURIComponent(id)}?error=${encodeURIComponent(error.message)}`;
  }
  revalidatePath("/app", "layout");
  redirect(next);
}

type Change = CheckView["changes"][number] & { name?: string };
const percent = (value: number) => `${Math.round(value * 100)}`;

function describe(change: Change) {
  if (change.type === "new") return "Newly asked for. It will be added to the end of your path.";
  if (change.type === "rising") {
    return `Asked for more (score ${percent(change.from)} → ${percent(change.weight)}). It will move up.`;
  }
  return "No longer among the top skills. It will be removed.";
}

export default async function CheckPage({ params, searchParams }: PageProps<"/app/checks/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { error } = await searchParams;
  const check = await getCheck(await startDeps(), user.id, id).catch((e) => {
    if (e instanceof UserError) notFound();
    throw e;
  });
  const back = `/app/targets/${check.targetId}`;

  return (
    <>
      <h1 className="text-2xl font-semibold">Market check</h1>
      <ErrorNote message={error} />
      {check.state === "researching" && (
        <>
          <AutoRefresh />
          <p role="status" className="rounded-lg bg-slate-100 p-4">
            {check.stage}…
          </p>
        </>
      )}
      {check.state === "failed" && (
        <p>The research did not finish. Go back to your path and start the check again.</p>
      )}
      {check.state === "ready" && check.changes.length === 0 && (
        <p>Nothing has changed. Your path matches the current market.</p>
      )}
      {check.state === "ready" && check.changes.length > 0 && check.decided && (
        <p>You have already answered this check.</p>
      )}
      {check.state === "ready" && check.changes.length > 0 && !check.decided && (
        <form action={decide} className="space-y-4">
          <input type="hidden" name="check" value={check.id} />
          <p className="text-slate-600">
            Recommended skills as per the current market. Tick the changes you want. Your
            progress is kept.
          </p>
          <ul className="space-y-2">
            {(check.changes as Change[]).map((change) => (
              <li key={change.skillId} className="rounded-lg border border-slate-200 p-3">
                <label className="flex items-start gap-3">
                  <input type="checkbox" name="accept" value={change.skillId} className="mt-1" />
                  <span>
                    <span className="font-medium">{change.name}</span>
                    <span className="block text-sm text-slate-600">{describe(change)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <SubmitButton pending="Saving…" className={button}>
            Apply ticked changes
          </SubmitButton>
        </form>
      )}
      <Link href={back} className="text-center text-sm underline">
        Back to my path
      </Link>
    </>
  );
}
