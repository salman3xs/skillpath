import { getLesson } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { lessonDeps } from "@/lib/deps";

/** The lesson and quiz for a topic. The first reader of a topic waits while it is written. */
export const GET = userRoute<{ id: string }>(async ({ user, params }) =>
  getLesson(await lessonDeps(), user.id, params.id),
);
