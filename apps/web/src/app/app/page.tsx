import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";

async function leave() {
  "use server";
  await signOut({ redirectTo: "/" });
}

export default async function AppPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin");

  return (
    <>
      <h1 className="text-2xl font-semibold">You are signed in</h1>
      <p className="text-slate-600">{session.user.email}</p>
      <p className="text-slate-600">Resume upload arrives in a later milestone.</p>
      <form action={leave}>
        <button type="submit" className="rounded-lg border border-slate-300 px-4 py-3">
          Sign out
        </button>
      </form>
    </>
  );
}
