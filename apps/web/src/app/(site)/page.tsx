import type { Metadata } from "next";
import Link from "next/link";
import { absolute, siteDescription, siteName, siteTagline } from "@/lib/site";
import { listPublicRoles } from "@/lib/public-roles";
import { card, Chip, Tick } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${siteName}: ${siteTagline}` },
  description: siteDescription,
  alternates: { canonical: "/" },
};

const steps = [
  {
    icon: "📄",
    title: "Upload your resume",
    text: "We read it to see the skills you already have. You check the list and fix anything we got wrong.",
  },
  {
    icon: "🎯",
    title: "Choose the role you want",
    text: "Type a job title or pick a suggestion. Sales, HR, accounting, operations, teaching and more.",
  },
  {
    icon: "🔍",
    title: "See what employers ask for",
    text: "We read current job posts for that role and list the skills that come up most. You can reorder, remove or add your own.",
  },
  {
    icon: "🌱",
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
    a: "Lessons are written by an AI model and are not individually fact-checked. Treat them as a quick introduction and check anything important against an official source.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. It works in the browser on any phone, and there is an Android app. You can turn on a daily reminder at a time you choose.",
  },
];

function Preview() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-brand-200 via-violet-100 to-leaf-50 opacity-80 blur-2xl" />
      <div className="animate-sway rounded-3xl border border-white bg-white p-5 shadow-2xl shadow-brand-600/20">
        <div className="mb-3 flex items-center justify-between text-xs">
          <Chip tone="brand">New today</Chip>
          <span className="inline-flex items-center gap-1 rounded-full bg-sun-50 px-2.5 py-0.5 font-medium text-amber-700">
            <span className="animate-flame inline-block">🔥</span> 6 days
          </span>
        </div>
        <p className="text-xs text-slate-500">Excel · beginner</p>
        <p className="text-lg font-semibold">Sorting and filtering a list</p>
        <p className="mt-1 text-sm text-slate-600">
          Put a long list in order and show only the rows you need.
        </p>
        <div className="mt-4 space-y-2">
          {["Sort by a column", "Filter by a value", "Do both together"].map((option, i) => (
            <p
              key={option}
              className={`rounded-xl border px-3 py-2 text-sm ${i === 1 ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}
            >
              {option}
            </p>
          ))}
        </div>
        <p className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200">
          <span className="grow-bar block h-full w-2/3 rounded-full bg-gradient-to-r from-brand-500 to-violet-400" />
        </p>
      </div>
      <p className="animate-pop absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-sm shadow-lg [animation-delay:0.5s]">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-leaf-500 text-white">
          <Tick className="h-4 w-4" />
        </span>
        3 of 4 right
      </p>
    </div>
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

      <section className="mx-auto grid max-w-6xl items-center gap-12 overflow-x-clip px-4 py-14 sm:px-6 md:grid-cols-2 md:py-20">
        <div className="stagger space-y-6">
          <Chip tone="brand">For people in every kind of job</Chip>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Learn the skills your next job{" "}
            <span className="bg-gradient-to-r from-brand-600 to-violet-500 bg-clip-text text-transparent">
              actually asks for
            </span>
          </h1>
          <p className="max-w-lg text-lg text-slate-600">
            Upload your resume, pick the role you want, and get one short lesson a day on the
            skills that current job posts ask for. Five minutes. No jargon.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/app"
              className="rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-6 py-3 font-medium text-white shadow-lg shadow-brand-600/30 transition hover:-translate-y-0.5 active:scale-95"
            >
              Get started
            </Link>
            <Link
              href="/how-it-works"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-medium text-slate-700 transition hover:border-brand-500 hover:text-brand-700"
            >
              See how it works
            </Link>
          </div>
        </div>
        <Preview />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="how">
        <h2 id="how" className="text-center text-3xl font-bold">
          From resume to daily habit in four steps
        </h2>
        <ol className="stagger mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <li key={step.title} className={`${card} relative space-y-2`}>
              <span className="absolute right-4 top-3 text-4xl font-bold text-brand-100">
                {i + 1}
              </span>
              <span className="text-3xl" aria-hidden="true">
                {step.icon}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-slate-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="why">
        <h2 id="why" className="text-center text-3xl font-bold">
          Made to fit around a busy life
        </h2>
        <div className="stagger mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([title, text]) => (
            <div key={title} className={`${card} space-y-2 transition hover:-translate-y-1 hover:shadow-md`}>
              <h3 className="font-semibold text-brand-700">{title}</h3>
              <p className="text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {roles.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="roles">
          <h2 id="roles" className="text-center text-3xl font-bold">
            See what these roles ask for
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
            Each list below comes from recent job posts for the role.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {roles.map((role) => (
              <Link
                key={role.slug}
                href={`/roles/${role.slug}`}
                className="rounded-full border border-brand-200 bg-white px-4 py-2 text-sm font-medium text-brand-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-brand-50"
              >
                {role.name}
              </Link>
            ))}
          </div>
          <p className="mt-6 text-center">
            <Link href="/roles" className="text-sm font-medium text-brand-700 underline">
              All roles
            </Link>
          </p>
        </section>
      )}

      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6" aria-labelledby="faq">
        <h2 id="faq" className="text-center text-3xl font-bold">
          Questions
        </h2>
        <div className="mt-8 space-y-3">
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
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-violet-500 px-6 py-12 text-center text-white shadow-xl shadow-brand-600/30">
          <h2 className="text-3xl font-bold">Start with your resume today</h2>
          <p className="mx-auto mt-3 max-w-md text-brand-100">
            Your first lesson is ready in a few minutes.
          </p>
          <Link
            href="/app"
            className="mt-6 inline-block rounded-xl bg-white px-6 py-3 font-medium text-brand-700 shadow-lg transition hover:-translate-y-0.5 active:scale-95"
          >
            Get started
          </Link>
        </div>
      </section>
    </>
  );
}
