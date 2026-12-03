"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/app", label: "Today" },
  { href: "/app/roles", label: "Roles" },
  { href: "/app/skills", label: "My skills" },
  { href: "/app/settings", label: "Reminders" },
];

const adminLinks = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/share", label: "Social post" },
  { href: "/admin/lessons", label: "Lessons" },
  { href: "/admin/catalogue", label: "Roles and skills" },
  { href: "/admin/sources", label: "Job data" },
  { href: "/app", label: "Back to app" },
];

function Links({ items, path }: { items: typeof links; path: string }) {
  return items.map(({ href, label }) => {
    // Today and the dashboard head their sections, so only their own address marks them.
    const active = href === "/app" || href === "/admin" ? path === href : path.startsWith(href);
    return (
      <Link key={href} href={href} aria-current={active ? "page" : undefined} className="bar-link">
        {label}
      </Link>
    );
  });
}

/** The top links, with the current page marked. */
export function NavLinks({ admin }: { admin?: boolean }) {
  const path = usePathname();
  return (
    <Links items={admin ? [...links, { href: "/admin", label: "Admin" }] : links} path={path} />
  );
}

export function AdminLinks() {
  return <Links items={adminLinks} path={usePathname()} />;
}
