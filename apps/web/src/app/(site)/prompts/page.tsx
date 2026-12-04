import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { CopyText } from "@/lib/lesson-client";

export const metadata: Metadata = {
  title: "A daily lesson in Claude or Gemini",
  description:
    "A free Claude skill and Gemini prompt that send you one short work skill lesson with a quiz, on a schedule you choose.",
  alternates: { canonical: "/prompts" },
};

const read = (file: string) =>
  readFile(path.join(process.cwd(), "public", "prompts", file), "utf8");

const SCHEDULE = `Every weekday at 8:00 am, use the daily-skill-lesson skill.
My current role: [your current role]
The role I want: [the role you want]
What I already know: [a few skills you have]
My country: [your country]
Topics already covered: [leave empty at first]`;

function Copyable({ text }: { text: string }) {
  return (
    <>
      <pre className="note overflow-x-auto text-sm whitespace-pre-wrap">{text}</pre>
      <CopyText text={text} />
    </>
  );
}

export default async function PromptsPage() {
  const [gemini, skill] = await Promise.all([
    read("gemini-daily-lesson.txt"),
    read("daily-skill-lesson/SKILL.md"),
  ]);

  return (
    <div className="wrap wrap--read flex flex-col gap-10 py-16">
      <header className="flex flex-col gap-4">
        <h1>A daily lesson in the AI app you already use</h1>
        <p className="lead">
          Copy one of these, fill in the parts in square brackets, and schedule it. Do not add names
          or private company information.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2>Gemini</h2>
        <ol className="m-0 list-decimal pl-6">
          <li>Copy the prompt and fill in your details.</li>
          <li>Paste it into a Gemini chat and confirm the scheduled action it offers.</li>
          <li>Add each finished topic to your covered list, so it is not repeated.</li>
        </ol>
        <Copyable text={gemini} />
        <p className="muted">
          Which accounts can schedule, and how many, changes. See{" "}
          <a href="https://support.google.com/gemini/answer/16316416">
            Google&rsquo;s help on scheduled actions
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2>Claude</h2>
        <ol className="m-0 list-decimal pl-6">
          <li>
            <a href="/prompts/daily-skill-lesson/SKILL.md" download="SKILL.md">
              Download the skill file
            </a>
            , put it in a folder named daily-skill-lesson and zip the folder.
          </li>
          <li>In Claude, upload the zip under Customize, then Skills.</li>
          <li>Create a scheduled task with the text below.</li>
        </ol>
        <Copyable text={SCHEDULE} />
        <details>
          <summary className="link-button flex cursor-pointer items-center">
            Read the skill file
          </summary>
          <Copyable text={skill} />
        </details>
        <p className="muted">
          Scheduled tasks need a paid Claude plan. See{" "}
          <a href="https://support.claude.com/en/articles/13854387">
            Claude&rsquo;s help on scheduled tasks
          </a>{" "}
          and <a href="https://support.claude.com/en/articles/12512180">on skills</a>.
        </p>
      </section>

      <section className="card flex flex-col gap-3">
        <h2>What these cannot do</h2>
        <p>
          They do not read job posts, check a lesson before you see it, or reliably remember what
          you have learned. Treat each lesson as unchecked AI writing. SkillPath does those three
          things.
        </p>
        <Link href="/app" className="btn btn--primary self-start">
          Try SkillPath
        </Link>
      </section>
    </div>
  );
}
