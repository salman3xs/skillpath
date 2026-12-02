import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicRole } from "@/lib/public-roles";
import { absolute, withArticle } from "@/lib/site";
import { Bar, button, card, Chip } from "@/lib/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/roles/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const role = await getPublicRole(slug);
  if (!role) return { title: "Role not found", robots: { index: false } };
  const top = role.skills
    .slice(0, 3)
    .map((s) => s.name)
    .join(", ");
  return {
    title: `Skills needed to become ${withArticle(role.name)}`,
    description: `The ${role.skills.length} skills employers ask for most in ${role.name} job posts, starting with ${top}. Learn them five minutes a day.`,
    alternates: { canonical: `/roles/${role.slug}` },
    // A list drafted by the model, without job posts behind it, is not worth indexing.
    robots: role.fromPosts ? undefined : { index: false, follow: true },
    openGraph: { title: `Skills needed to become ${withArticle(role.name)}`, type: "article" },
  };
}

const levelTone = { beginner: "leaf", intermediate: "sun", advanced: "brand" } as const;

export default async function RolePage({ params }: PageProps<"/roles/[slug]">) {
  const { slug } = await params;
  const role = await getPublicRole(slug);
  if (!role) notFound();

  const faqs = [
    {
      q: `What skills do you need to become ${withArticle(role.name)}?`,
      a: `${role.fromPosts ? `In ${role.posts} recent job posts` : "In our draft list"}, the skills that come up most are ${role.skills
        .slice(0, 5)
        .map((s) => s.name)
        .join(", ")}.`,
    },
    {
      q: `Where does this list come from?`,
      a: role.fromPosts
        ? `It is drawn from ${role.posts} recent public job posts for ${role.name}. A skill's bar shows the share of those posts that asked for it.`
        : `There were too few job posts, so an AI model drafted it. Treat it as a starting point.`,
    },
    {
      q: `How can I learn these skills?`,
      a: `Upload your resume on SkillPath and it marks the skills you already have. You then get one short lesson a day on the rest, about five minutes each.`,
    },
  ];

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Skills needed to become ${withArticle(role.name)}`,
      itemListElement: role.skills.map((s, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: s.name,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: absolute("/") },
        { "@type": "ListItem", position: 2, name: "Roles", item: absolute("/roles") },
        { "@type": "ListItem", position: 3, name: role.name, item: absolute(`/roles/${role.slug}`) },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <Link href="/" className="hover:text-brand-700">
          Home
        </Link>{" "}
        /{" "}
        <Link href="/roles" className="hover:text-brand-700">
          Roles
        </Link>{" "}
        / <span className="text-slate-700">{role.name}</span>
      </nav>

      <header className="animate-rise space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">
          Skills needed to become {withArticle(role.name)}
        </h1>
        <p className="text-lg text-slate-600">
          {role.fromPosts
            ? `Drawn from ${role.posts} recent job posts. The bar shows how many of them asked for each skill.`
            : "There were too few job posts for this role, so an AI model drafted this list. Treat it as a starting point."}
        </p>
        {role.updatedAt && (
          <p className="text-sm text-slate-500">
            Updated{" "}
            <time dateTime={role.updatedAt.toISOString()}>
              {role.updatedAt.toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </time>
          </p>
        )}
      </header>

      <ol className="stagger space-y-3">
        {role.skills.map((skill, i) => (
          <li key={skill.name} className={`${card} space-y-2 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">
                <span className="mr-2 text-brand-500">{i + 1}.</span>
                {skill.name}
              </h2>
              <Chip tone={levelTone[skill.level]}>{skill.level}</Chip>
            </div>
            {skill.share !== null && (
              <div className="space-y-1">
                <Bar value={Math.round(skill.share * 100)} max={100} />
                <p className="text-xs text-slate-500">
                  Asked in {Math.round(skill.share * 100)}% of the job posts
                </p>
              </div>
            )}
            {skill.reason && <p className="text-sm text-slate-600">{skill.reason}</p>}
          </li>
        ))}
      </ol>

      <section className="rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-violet-500 p-8 text-center text-white shadow-xl shadow-brand-600/25">
        <h2 className="text-2xl font-bold">Learn these in five minutes a day</h2>
        <p className="mx-auto mt-2 max-w-md text-brand-100">
          Upload your resume and we skip what you already know.
        </p>
        <Link href="/app" className={`${button} mx-auto mt-5 max-w-xs bg-none bg-white !text-brand-700`}>
          Get started
        </Link>
      </section>

      <section className="space-y-3" aria-labelledby="faq">
        <h2 id="faq" className="text-2xl font-bold">
          Questions
        </h2>
        {faqs.map((f) => (
          <details key={f.q} className={`${card} group p-4`}>
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-3">
                {f.q}
                <span className="text-brand-500 transition group-open:rotate-45">＋</span>
              </span>
            </summary>
            <p className="mt-3 text-slate-600">{f.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
