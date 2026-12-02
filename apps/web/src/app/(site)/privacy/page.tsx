import type { Metadata } from "next";
import { card } from "@/lib/ui";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What SkillPath stores about you, what it sends to its AI model, and how you can remove it.",
  alternates: { canonical: "/privacy" },
};

const sections: { title: string; points: string[] }[] = [
  {
    title: "What we store",
    points: [
      "Your email address, to sign you in.",
      "The skills found in your resume, with the levels you confirmed, and the roles you chose.",
      "Your progress: which topics you learned, your quiz results and when each is due for review.",
      "Your reminder time, time zone and, if you turn reminders on, a device token from Firebase Cloud Messaging.",
    ],
  },
  {
    title: "Your resume file",
    points: [
      "The file is held only until it has been read, then its contents are removed. Only the skills and suggested roles that were found are kept.",
      "Before the text is sent to the AI model, phone numbers, email addresses and addresses are removed. This is done by pattern matching and can miss unusual formats.",
    ],
  },
  {
    title: "AI model",
    points: [
      "Resume text, role names and skill names are sent to Google's Gemini service to read the resume and write lessons. What Google does with that data depends on the plan the operator of this site uses.",
    ],
  },
  {
    title: "Job posts",
    points: [
      "The skills for each role come from public job posts. These contain no personal data about you.",
    ],
  },
  {
    title: "Removing your data",
    points: [
      "You can remove a role or skills at any time inside the app. To delete your account and everything linked to it, ask the operator of this site.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <header className="animate-rise space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">Privacy</h1>
        <p className="text-lg text-slate-600">
          A short, plain summary of how your information is handled.
        </p>
      </header>
      <div className="stagger space-y-5">
        {sections.map((section) => (
          <section key={section.title} className={`${card} space-y-2`}>
            <h2 className="text-xl font-semibold text-brand-700">{section.title}</h2>
            <ul className="list-disc space-y-1 pl-6 text-slate-700 marker:text-brand-500">
              {section.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
