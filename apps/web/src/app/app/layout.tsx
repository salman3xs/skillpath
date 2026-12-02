import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth, signOut } from "@/lib/auth";

async function leave() {
  "use server";
  await signOut({ redirectTo: "/" });
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/signin");

  return (
    <>
      <nav className="flex items-center gap-4 border-b border-slate-200 pb-3 text-sm">
        <Link href="/app" className="font-semibold">
          Today
        </Link>
        <Link href="/app/roles">Roles</Link>
        <Link href="/app/skills">My skills</Link>
        <Link href="/app/settings">Reminders</Link>
        <form action={leave} className="ml-auto">
          <button type="submit" className="text-slate-600 underline">
            Sign out
          </button>
        </form>
      </nav>
      {children}
    </>
  );
}
