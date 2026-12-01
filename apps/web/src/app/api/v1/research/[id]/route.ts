import { getResearch } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

export const GET = userRoute<{ id: string }>(async ({ params }) =>
  getResearch(getDb(), params.id),
);
