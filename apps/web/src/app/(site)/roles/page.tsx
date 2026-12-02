import type { Metadata } from "next";
import Link from "next/link";
import { listPublicRoles } from "@/lib/public-roles";
import { absolute } from "@/lib/site";
import { card } from "@/lib/ui";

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
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <header className="animate-rise space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">Skills needed for each job role</h1>
        <p className="max-w-2xl text-lg text-slate-600">
          Each page lists the skills that come up most in recent job posts for the role, so you
          know what to learn first.
        </p>
      </header>

      {roles.length === 0 ? (
        <p className={card}>
          Role pages appear here once the first roles have been researched from job posts.{" "}
          <Link href="/app" className="font-medium text-brand-700 underline">
            Start with your own role
          </Link>
          .
        </p>
      ) : (
        <ul className="stagger grid gap-4 sm:grid-cols-2">
          {roles.map((role) => (
            <li key={role.slug}>
              <Link
                href={`/roles/${role.slug}`}
                className={`${card} block space-y-1 transition duration-200 hover:-translate-y-1 hover:shadow-md`}
              >
                <span className="text-lg font-semibold text-brand-700">{role.name}</span>
                <span className="block text-sm text-slate-500">{role.skills} key skills</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
