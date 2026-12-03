import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/admin";
import { AdminLinks } from "@/lib/nav";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <>
      <nav aria-label="Admin" className="bar">
        <div className="mx-auto flex w-full max-w-[960px] flex-wrap items-center gap-1 px-3 py-2">
          <AdminLinks />
        </div>
      </nav>
      <main className="shell !max-w-[960px]">{children}</main>
    </>
  );
}
