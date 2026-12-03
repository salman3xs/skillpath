import type { Metadata } from "next";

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
      "What you type into a lesson: your own explanation, your job title, whether you tried the task, your rating and any mistake you report. The site's admin can read reports, with your email address.",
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
      "Resume text, role names and skill names are sent to Google's Gemini service to read the resume and write lessons. If you ask for feedback on your own words or an example for your job, that text is sent too. What Google does with that data depends on the plan the operator of this site uses.",
    ],
  },
  {
    title: "Sharing",
    points: [
      "A shared link shows the lesson's title, skill and main point to anyone who has it. It does not name you.",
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
    <div className="wrap wrap--read flex flex-col gap-12 py-16">
      <header className="enter flex flex-col gap-4">
        <h1>Privacy</h1>
        <p className="lead">A short, plain summary of how your information is handled.</p>
      </header>
      <div className="flex flex-col">
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-3 border-t border-(--color-edge) py-8">
            <h2 className="title">{section.title}</h2>
            <ul className="m-0 list-disc pl-6">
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
