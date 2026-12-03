import { feedbackBody } from "@skillpath/api-contract";
import { rateLesson } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { lessonDeps } from "@/lib/deps";

/** A rating of the lesson, or a mistake in it. */
export const POST = userRoute<{ id: string }>(async ({ request, user, params }) => {
  await rateLesson(await lessonDeps(), user.id, params.id, await requireBody(request, feedbackBody));
});
