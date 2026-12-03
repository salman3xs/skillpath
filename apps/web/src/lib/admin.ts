import { notFound } from "next/navigation";
import { isAdmin } from "./api";
import { requireUser } from "./session";

/** Every admin page and action calls this. Others get "not found", as if there were no page. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!(await isAdmin(user.id))) notFound();
  return user;
}
