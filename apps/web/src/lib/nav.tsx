"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/app", label: "Today" },
  { href: "/app/roles", label: "Roles" },
  { href: "/app/skills", label: "My skills" },
  { href: "/app/settings", label: "Reminders" },
];

/** The top links, with the current page marked. */
export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {links.map(({ href, label }) => {
        const active = href === "/app" ? path === "/app" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="bar-link"
          >
            {label}
          </Link>
        );
      })}
    </>
  );
}
