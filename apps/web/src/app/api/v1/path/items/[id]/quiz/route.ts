import { quizBody } from "@skillpath/api-contract";
import { submitQuiz } from "@skillpath/core";
import { requireBody, userRoute } from "@/lib/api";
import { lessonDeps } from "@/lib/deps";

/** Marks the quiz and finishes the topic. */
export const POST = userRoute<{ id: string }>(async ({ request, user, params }) => {
  const { answers } = await requireBody(request, quizBody);
  return submitQuiz(await lessonDeps(), user.id, params.id, answers);
});
