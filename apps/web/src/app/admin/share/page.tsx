import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { absolute } from "@/lib/site";
import { SocialPicture } from "@/lib/social-client";
import { readSocial, type Size, SIZES } from "@/lib/social-query";

export default async function AdminShare({ searchParams }: PageProps<"/admin/share">) {
  await requireAdmin();
  const query = await searchParams;
  const get = (name: string) => (typeof query[name] === "string" ? query[name] : undefined);
  const { post, pick, date, type, size, answer } = await readSocial(get);

  if (!post) {
    return (
      <>
        <h1 className="title">Social post</h1>
        <p>There is no live lesson to post yet. Open a lesson once and it will be written.</p>
      </>
    );
  }

  const chosen: Record<string, string> = { pick: String(pick), type, size };
  if (get("id")) chosen.id = post.id;
  if (answer) chosen.answer = "1";
  const address = (path: string, change: Record<string, string> = {}) =>
    `${path}?${new URLSearchParams({ ...chosen, ...change })}`;
  const option = (label: string, change: Record<string, string>, active: boolean) => (
    <Link
      key={label}
      href={address("/admin/share", change)}
      aria-current={active ? "page" : undefined}
      className="bar-link"
    >
      {label}
    </Link>
  );

  const link = absolute(`/share/${post.id}`);
  const caption = answer
    ? `The answer to today's ${post.skill} question. Did you get it?

Learn it in five minutes: ${link}`
    : type === "quiz"
      ? `Can you answer today's ${post.skill} question? Comment A, B, C or D.\n\nLearn it in five minutes: ${link}`
      : `Check out today's lesson: ${post.title} (${post.skill}).\n\n${post.takeaway}\n\n${link}`;
  const src = address("/admin/share/image", { date });
  const { width, height } = SIZES[size];

  return (
    <>
      <h1 className="title">Social post</h1>
      <p className="muted">
        Picked at random for {date}. Read it before posting: it was written by AI and no person has
        checked it.
      </p>
      <div className="flex flex-col gap-2">
        <nav aria-label="What to post" className="flex flex-wrap gap-1">
          {option("Lesson", { type: "lesson", answer: "" }, type === "lesson")}
          {post.question &&
            option("Quiz question", { type: "quiz", answer: "" }, type === "quiz" && !answer)}
          {post.question && option("Quiz answer", { type: "quiz", answer: "1" }, answer)}
        </nav>
        <nav aria-label="Shape" className="flex flex-wrap gap-1">
          {(Object.keys(SIZES) as Size[]).map((s) =>
            option(SIZES[s].label, { size: s }, s === size),
          )}
        </nav>
        {!get("id") && (
          <Link
            href={`/admin/share?${new URLSearchParams({ pick: String(pick + 1), size })}`}
            className="btn btn--small self-start"
          >
            Pick another
          </Link>
        )}
      </div>

      <SocialPicture
        src={src}
        name={`skillpath-${date}-${type}${answer ? "-answer" : ""}-${size}.png`}
        caption={caption}
        alt={type === "quiz" ? post.question!.question : `${post.title}. ${post.takeaway}`}
        width={width}
        height={height}
      />
      <p className="note whitespace-pre-wrap">{caption}</p>
      <p className="muted">
        On a phone, Share opens your apps, including Instagram and YouTube where they accept
        pictures. On a computer, download the picture and upload it. The link only works once the
        app is online.
      </p>
    </>
  );
}
