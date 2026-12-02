import type { Metadata } from "next";
import Link from "next/link";
import { absolute } from "@/lib/site";
import { button, card } from "@/lib/ui";

export const metadata: Metadata = {
  title: "How SkillPath works",
  description:
    "How SkillPath turns your resume and a target role into a daily five-minute lesson, using skills taken from current job posts.",
  alternates: { canonical: "/how-it-works" },
};

const parts = [
  {
    title: "1. Your resume shows where you start",
    body: [
      "You upload a PDF or Word file. We read it to find the skills you already have and how strong each one is.",
      "Before anything else happens you see the list and can change levels, remove skills or add your own. Contact details such as your phone number and address are removed from the text before it is sent to the AI model.",
    ],
  },
  {
    title: "2. You choose a target role",
    body: [
      "Type a job title in your own words, or pick one we suggest from your resume. If we are unsure what you mean, we ask.",
    ],
  },
  {
    title: "3. We read current job posts",
    body: [
      "For that role we collect recent public job posts and count which skills they ask for. The skills that appear in the most posts come first.",
      "If there are too few posts for a role, an AI model drafts the list instead, and we say so on the page.",
    ],
  },
  {
    title: "4. You shape the path",
    body: [
      "Reorder the skills, mark the ones you already know, remove what does not fit, or add your own. Each skill is broken into small topics, from beginner upwards.",
    ],
  },
  {
    title: "5. One topic a day",
    body: [
      "Every day you get one new topic: a short lesson and a four-question quiz, about five minutes. Your answers update how well we think you know it.",
      "Earlier topics come back for a quick review after 1, 7, 21 and 60 days. A topic you do badly on comes back sooner.",
    ],
  },
  {
    title: "6. A check every three months",
    body: [
      "Job requirements change. Every three months we look at fresh job posts again and show what is newly in demand. You decide which changes to accept.",
    ],
  },
];

export default function HowItWorksPage() {
  const structured = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to build a daily skill path with SkillPath",
    step: parts.map((p, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: p.title.replace(/^\d+\.\s*/, ""),
      text: p.body.join(" "),
      url: absolute("/how-it-works"),
    })),
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <header className="animate-rise space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">How SkillPath works</h1>
        <p className="text-lg text-slate-600">
          A plain description of what happens between your resume and your daily lesson.
        </p>
      </header>

      <div className="stagger space-y-5">
        {parts.map((part) => (
          <section key={part.title} className={`${card} space-y-2`}>
            <h2 className="text-xl font-semibold text-brand-700">{part.title}</h2>
            {part.body.map((paragraph) => (
              <p key={paragraph} className="text-slate-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      <section className={`${card} space-y-2`}>
        <h2 className="text-xl font-semibold">What to keep in mind</h2>
        <ul className="list-disc space-y-1 pl-6 text-slate-700 marker:text-brand-500">
          <li>Lessons are written by an AI model and are not individually fact-checked.</li>
          <li>Job posts show what employers ask for now, not a guarantee of being hired.</li>
          <li>Skill lists for roles with few public job posts are drafts.</li>
        </ul>
      </section>

      <Link href="/app" className={button}>
        Get started
      </Link>
    </div>
  );
}
