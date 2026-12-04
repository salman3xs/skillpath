import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/lib/brand";
import { siteLinks } from "@/lib/extensions";
import { siteName } from "@/lib/site";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bar">
        <div className="wrap flex items-center gap-2 py-2">
          <Logo />
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link href="/how-it-works" className="bar-link max-sm:!hidden">
              How it works
            </Link>
            <Link href="/roles" className="bar-link">
              Roles
            </Link>
            {siteLinks.map(({ href, label }) => (
              <Link key={href} href={href} className="bar-link">
                {label}
              </Link>
            ))}
            <Link href="/app" className="btn btn--primary btn--small">
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="torn torn--hill !py-10">
        <div className="wrap flex flex-col gap-4 sm:flex-row sm:items-center">
          <p>
            <strong>{siteName}</strong>. Five minutes a day towards the role you want.
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-2 sm:ml-auto">
            <Link href="/how-it-works" className="bar-link">
              How it works
            </Link>
            <Link href="/roles" className="bar-link">
              Roles
            </Link>
            <Link href="/prompts" className="bar-link">
              AI prompts
            </Link>
            {siteLinks.map(({ href, label }) => (
              <Link key={href} href={href} className="bar-link">
                {label}
              </Link>
            ))}
            <Link href="/privacy" className="bar-link">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
