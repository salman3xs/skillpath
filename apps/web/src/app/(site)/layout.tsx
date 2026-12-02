import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/lib/brand";
import { siteName } from "@/lib/site";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-white/60 bg-white/75 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 text-sm sm:px-6">
          <Logo />
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link
              href="/how-it-works"
              className="hidden rounded-full px-3 py-1.5 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 sm:block"
            >
              How it works
            </Link>
            <Link
              href="/roles"
              className="rounded-full px-3 py-1.5 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
            >
              Roles
            </Link>
            <Link
              href="/app"
              className="rounded-full bg-brand-600 px-4 py-1.5 font-medium text-white shadow-sm transition hover:bg-brand-700 active:scale-95"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200/70 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <p>
            <strong className="text-slate-700">{siteName}</strong> · Five minutes a day towards the
            role you want.
          </p>
          <nav aria-label="Footer" className="flex gap-4 sm:ml-auto">
            <Link href="/how-it-works" className="hover:text-brand-700">
              How it works
            </Link>
            <Link href="/roles" className="hover:text-brand-700">
              Roles
            </Link>
            <Link href="/privacy" className="hover:text-brand-700">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
