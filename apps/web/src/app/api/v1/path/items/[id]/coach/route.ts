import { coachBody } from "@skillpath/api-contract";
import { exampleForJob, explainBack } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { lessonDeps } from "@/lib/deps";

/** An example for the learner's job, or feedback on their own words. */
export const POST = userRoute<{ id: string }>(async ({ request, user, params }) => {
  const { kind, text } = await requireBody(request, coachBody);
  const run = kind === "job" ? exampleForJob : explainBack;
  await run(await lessonDeps(), user.id, params.id, text);
});
