import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicRole } from "@/lib/public-roles";
import { absolute, withArticle } from "@/lib/site";
import { Bar } from "@/lib/ui";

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
    <div className="wrap wrap--read flex flex-col gap-12 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Breadcrumb" className="muted flex flex-wrap items-center gap-2">
        <Link href="/" className="inline-flex min-h-11 items-center">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/roles" className="inline-flex min-h-11 items-center">
          Roles
        </Link>
        <span aria-hidden="true">/</span>
        <span>{role.name}</span>
      </nav>

      <header className="enter flex flex-col gap-4">
        <h1>
          Skills needed to become {withArticle(role.name)}
        </h1>
        <p className="lead">
          {role.fromPosts
            ? `Drawn from ${role.posts} recent job posts. The bar shows how many of them asked for each skill.`
            : "There were too few job posts for this role, so an AI model drafted this list. Treat it as a starting point."}
        </p>
        {role.updatedAt && (
          <p className="muted">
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

      <ol className="stem">
        {role.skills.map((skill, i) => (
          <li key={skill.name} className="flex flex-col gap-2">
            <span className="node" aria-hidden="true">
              {i + 1}
            </span>
            <h2 className="subtitle">{skill.name}</h2>
            <p className="muted">Level: {skill.level}</p>
            {skill.share !== null && (
              <>
                <Bar value={Math.round(skill.share * 100)} max={100} />
                <p className="muted">Asked in {Math.round(skill.share * 100)}% of the job posts</p>
              </>
            )}
            {skill.reason && <p>{skill.reason}</p>}
          </li>
        ))}
      </ol>

      <section className="card flex flex-col items-start gap-4 !bg-(--color-accent)">
        <h2 className="title">Learn these in five minutes a day</h2>
        <p>Upload your resume and we skip what you already know.</p>
        <Link href="/app" className="btn">
          Get started
        </Link>
      </section>

      <section aria-labelledby="faq">
        <h2 id="faq" className="title mb-4">
          Questions
        </h2>
        {faqs.map((f) => (
          <details key={f.q} className="faq">
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
