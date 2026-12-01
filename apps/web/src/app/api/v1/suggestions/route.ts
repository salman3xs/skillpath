import { suggestRoles } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

export const GET = userRoute(async ({ user }) => ({
  roles: await suggestRoles(getDb(), user.id),
}));
