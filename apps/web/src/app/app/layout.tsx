import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { isAdmin } from "@/lib/api";
import { auth, signOut } from "@/lib/auth";
import { NavLinks } from "@/lib/nav";
import { Shell } from "@/lib/ui";

async function leave() {
  "use server";
  await signOut({ redirectTo: "/" });
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/signin");
  const admin = session.user.id ? await isAdmin(session.user.id) : false;

  return (
    <>
      <nav aria-label="App" className="bar">
        <div className="mx-auto flex w-full max-w-[640px] flex-wrap items-center px-1 py-2 min-[420px]:gap-1">
          <NavLinks admin={admin} />
          <form action={leave} className="ml-auto">
            <button type="submit" className="link-button px-1 text-sm">
              Sign out
            </button>
          </form>
        </div>
      </nav>
      <Shell>{children}</Shell>
    </>
  );
}
