import { completeItem } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

/** Marks today's topic learned, or a review done. Sessions take this over in M6. */
export const POST = userRoute<{ id: string }>(async ({ user, params }) => {
  await completeItem(await startDeps(), user.id, params.id);
});
