import type { Metadata } from "next";
import Link from "next/link";
import { listPublicRoles } from "@/lib/public-roles";
import { absolute } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Skills needed for each job role",
  description:
    "See which skills current job posts ask for in roles such as accounting, HR, sales and operations, and start learning them five minutes a day.",
  alternates: { canonical: "/roles" },
};

export default async function RolesPage() {
  const roles = await listPublicRoles();
  const structured = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Job roles and the skills they need",
    itemListElement: roles.map((role, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: role.name,
      url: absolute(`/roles/${role.slug}`),
    })),
  };

  return (
    <div className="wrap flex flex-col gap-12 py-16 md:min-h-[70svh]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <header className="enter flex flex-col gap-4">
        <h1>Skills needed for each job role</h1>
        <p className="lead">
          Each page lists the skills that come up most in recent job posts for the role, so you
          know what to learn first.
        </p>
      </header>

      {roles.length === 0 ? (
        <p className="note">
          Role pages appear here once the first roles have been researched from job posts.{" "}
          <Link href="/app">Start with your own role</Link>.
        </p>
      ) : (
        <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {roles.map((role) => (
            <li key={role.slug}>
              <Link href={`/roles/${role.slug}`} className="card card--lift">
                <span className="subtitle block font-semibold">{role.name}</span>
                <span className="muted block">{role.skills} key skills</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
