import { getJobQueue, getLookup } from "@skillpath/core";
import { userRoute } from "@/lib/api";

export const GET = userRoute<{ id: string }>(async ({ user, params }) =>
  getLookup({ queue: await getJobQueue() }, user.id, params.id),
);
