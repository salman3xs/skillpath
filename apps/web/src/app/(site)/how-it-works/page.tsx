import type { Metadata } from "next";
import Link from "next/link";
import { absolute } from "@/lib/site";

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
    <div className="wrap wrap--read flex flex-col gap-16 py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }}
      />
      <header className="enter flex flex-col gap-4">
        <h1>How SkillPath works</h1>
        <p className="lead">A plain description of what happens between your resume and your daily lesson.</p>
      </header>

      <div className="stem !gap-10">
        {parts.map((part) => (
          <section key={part.title} className="relative flex flex-col gap-3">
            <span className="node node--done !top-0" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-(--color-card)" />
            </span>
            <h2 className="title">{part.title}</h2>
            {part.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </div>

      <section className="note flex flex-col gap-3 !p-6">
        <h2 className="subtitle">What to keep in mind</h2>
        <ul className="m-0 list-disc pl-6">
          <li>Lessons are written by an AI model. A second AI pass checks each one before it is shown, but no person does, so mistakes can slip through.</li>
          <li>Job posts show what employers ask for now, not a guarantee of being hired.</li>
          <li>Skill lists for roles with few public job posts are drafts.</li>
        </ul>
      </section>

      <p>
        <Link href="/app" className="btn btn--primary">
          Get started
        </Link>
      </p>
    </div>
  );
}
