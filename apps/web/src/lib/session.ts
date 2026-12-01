import { redirect } from "next/navigation";
import { auth } from "./auth";

/** The signed-in user of a page or server action. Others are sent to sign in. */
export async function requireUser() {
  const user = (await auth())?.user;
  if (!user?.id || !user.email) redirect("/signin");
  return { id: user.id, email: user.email };
}
