import { redirect } from "next/navigation";
import type { ReactNode } from "react";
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

  return (
    <Shell>
      <nav className="sticky top-3 z-10 flex flex-wrap items-center gap-1 rounded-full border border-white/70 bg-white/80 p-1.5 text-sm shadow-sm backdrop-blur">
        <NavLinks />
        <form action={leave} className="ml-auto">
          <button
            type="submit"
            className="rounded-full px-3 py-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            Sign out
          </button>
        </form>
      </nav>
      {children}
    </Shell>
  );
}
