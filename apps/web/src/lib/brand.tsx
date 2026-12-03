import Link from "next/link";
import { siteName } from "./site";

export function Logo() {
  return (
    <Link
      href="/"
      className="flex min-h-11 items-center gap-2 text-lg font-semibold !text-(--color-ink) no-underline"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-[50%_50%_50%_8px] bg-(--color-accent)">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path d="M5 18c4 0 3-6 7-6s3-6 7-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="19" cy="6" r="2" fill="currentColor" />
        </svg>
      </span>
      {siteName}
    </Link>
  );
}
