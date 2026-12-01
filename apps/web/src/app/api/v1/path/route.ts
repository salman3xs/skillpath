import { getToday } from "@skillpath/core";
import { userRoute } from "@/lib/api";
import { startDeps } from "@/lib/deps";

export const GET = userRoute(async ({ user }) => getToday(await startDeps(), user.id));
