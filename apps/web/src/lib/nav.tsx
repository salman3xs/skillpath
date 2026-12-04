"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/app", label: "Today" },
  { href: "/app/roles", label: "Roles" },
  { href: "/app/skills", label: "My skills" },
  { href: "/app/settings", label: "Reminders" },
];

function Links({ items, path }: { items: typeof links; path: string }) {
  return items.map(({ href, label }) => {
    // Today heads its section, so only its own address marks it.
    const active = href === "/app" ? path === href : path.startsWith(href);
    return (
      <Link key={href} href={href} aria-current={active ? "page" : undefined} className="bar-link">
        {label}
      </Link>
    );
  });
}

/** The top links, with the current page marked. */
export function NavLinks({ extra = [] }: { extra?: typeof links }) {
  const path = usePathname();
  return <Links items={[...links, ...extra]} path={path} />;
}
