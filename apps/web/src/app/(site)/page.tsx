import type { Metadata } from "next";
import Link from "next/link";
import { absolute, siteDescription, siteName, siteTagline } from "@/lib/site";
import { listPublicRoles } from "@/lib/public-roles";
import { Tick } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${siteName}: ${siteTagline}` },
  description: siteDescription,
  alternates: { canonical: "/" },
};

const steps = [
  {
    title: "Upload your resume",
    text: "We read it to see the skills you already have. You check the list and fix anything we got wrong.",
  },
  {
    title: "Choose the role you want",
    text: "Type a job title or pick a suggestion. Sales, HR, accounting, operations, teaching and more.",
  },
  {
    title: "See what employers ask for",
    text: "We read current job posts for that role and list the skills that come up most. You can reorder, remove or add your own.",
  },
  {
    title: "Learn one topic a day",
    text: "A short lesson and a quick quiz, about five minutes. Topics you already know are skipped, and we bring them back for review later.",
  },
];

const features = [
  ["Built from real job posts", "Your skill list comes from current postings, not a fixed syllabus. When the market changes, your path can too."],
  ["Starts from your resume", "You do not begin at zero. Skills you already have are marked, so you spend time on the gaps."],
  ["One small step a day", "A single new topic keeps it light enough to fit around work and family."],
  ["Remembered, not just read", "Short quizzes and spaced reviews after 1, 7, 21 and 60 days help it stick."],
  ["You stay in control", "Reorder skills, mark what you know, add your own, or drop what does not fit."],
  ["A check every three months", "We look again at the job posts and tell you what is newly in demand."],
] as const;

const faqs = [
  {
    q: "Who is SkillPath for?",
    a: "Anyone who works or wants to change roles. It is designed for people outside technology, such as sales, HR, accounting, operations, marketing and administration, but any role can be added.",
  },
  {
    q: "Where does the skill list come from?",
    a: "From recent public job postings for the role you choose. When there are too few postings, the list is drafted by an AI model and clearly labelled as a starting point.",
  },
  {
    q: "Do I have to upload a resume?",
    a: "Yes. The resume tells us what you already know, so your path skips it and starts where you are. You can edit the skills we find before anything else happens.",
  },
  {
    q: "How long does a lesson take?",
    a: "About five minutes: a short lesson and a four-question quiz. You get one new topic a day, plus reviews of earlier topics when they are due.",
  },
  {
    q: "Are the lessons checked by a person?",
    a: "No. Lessons are written by an AI model and checked by a second AI pass, which catches some mistakes but not all. Treat them as a quick introduction and check anything important against an official source.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. It works in the browser on any phone, and there is an Android app. You can turn on a daily reminder at a time you choose.",
  },
];

/** One lesson as the app shows it, built from card stock. A sample, not live data. */
function Preview() {
  return (
    <figure className="m-0 w-full max-w-md justify-self-center">
      <div className="card rotate-1 !p-6">
        <p className="muted">Excel, beginner</p>
        <p className="subtitle mt-1 font-semibold">Sorting and filtering a list</p>
        <p className="mt-2">Put a long list in order and show only the rows you need.</p>
        <div className="mt-5 flex flex-col gap-3">
          {["Sort by a column", "Filter by a value", "Do both together"].map((option, i) => (
            <p
              key={option}
              className={`choice ${i === 1 ? "choice--right" : ""} !cursor-default items-center justify-between`}
            >
              {option}
              {i === 1 && <Tick />}
            </p>
          ))}
        </div>
        <p className="mt-5 flex flex-wrap justify-between gap-2 font-semibold">
          <span>3 of 4 right</span>
          <mark>6 days in a row</mark>
        </p>
      </div>
      <figcaption className="muted mt-4 text-center">A sample lesson</figcaption>
    </figure>
  );
}

export default async function LandingPage() {
  const roles = (await listPublicRoles()).slice(0, 12);

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: siteName,
      url: absolute("/"),
      description: siteDescription,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: siteName,
      url: absolute("/"),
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
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />

      <section className="wrap grid items-center gap-12 py-12 md:min-h-[calc(100svh-68px)] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="enter flex min-w-0 flex-col gap-6">
          <h1 className="!text-(length:--text-display-s)">Learn the skills your next job actually asks for</h1>
          <p className="lead">
            Upload your resume, pick the role you want, and get one short lesson a day on the
            skills that current job posts ask for. Five minutes. No jargon.
          </p>
          <div className="flex flex-wrap gap-4 pb-2">
            <Link href="/app" className="btn btn--primary">
              Get started
            </Link>
            <Link href="/how-it-works" className="btn">
              See how it works
            </Link>
          </div>
          <p className="muted">For people in every kind of job.</p>
        </div>
        <Preview />
      </section>

      <section className="torn" aria-labelledby="how">
        <div className="wrap grid gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <h2 id="how">From resume to daily habit in four steps</h2>
          <ol className="stem !gap-10">
            {steps.map((step, i) => (
              <li key={step.title}>
                <span className={`node ${i === steps.length - 1 ? "node--now" : "node--done"}`} aria-hidden="true">
                  <Tick className="h-4 w-4" />
                </span>
                <h3>{step.title}</h3>
                <p className="mt-2">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap py-24" aria-labelledby="why">
        <h2 id="why">Made to fit around a busy life</h2>
        <dl className="mt-12 grid gap-x-16 md:grid-cols-2">
          {features.map(([title, text]) => (
            <div key={title} className="border-t border-(--color-edge) py-6">
              <dt>
                <h3 className="subtitle">{title}</h3>
              </dt>
              <dd className="mt-2 ml-0">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {roles.length > 0 && (
        <section className="torn torn--pear" aria-labelledby="roles">
          <div className="wrap flex flex-col gap-8">
            <h2 id="roles">See what these roles ask for</h2>
            <p className="lead">Each list below comes from recent job posts for the role.</p>
            <div className="flex flex-wrap gap-4">
              {roles.map((role) => (
                <Link key={role.slug} href={`/roles/${role.slug}`} className="btn">
                  {role.name}
                </Link>
              ))}
            </div>
            <p>
              <Link href="/roles" className="bar-link !px-0 !text-base underline">
                All roles
              </Link>
            </p>
          </div>
        </section>
      )}

      <section className="wrap wrap--read py-24" aria-labelledby="faq">
        <h2 id="faq" className="mb-8">
          Questions
        </h2>
        {faqs.map((f) => (
          <details key={f.q} className="faq">
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>

      <section className="torn">
        <div className="wrap flex flex-col items-start gap-6">
          <h2>Start with your resume today</h2>
          <p className="lead">Your first lesson is ready in a few minutes.</p>
          <Link href="/app" className="btn btn--primary">
            Get started
          </Link>
        </div>
      </section>
    </>
  );
}
