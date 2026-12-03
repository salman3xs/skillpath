// The choice an admin has made, read the same way by the page and by the image.
import { getSocialPost } from "@skillpath/core";
import { getDb } from "@skillpath/db";

export const SIZES = {
  post: { label: "Post (4:5)", width: 1080, height: 1350 },
  square: { label: "Square", width: 1080, height: 1080 },
  story: { label: "Story or Short (9:16)", width: 1080, height: 1920 },
} as const;
export type Size = keyof typeof SIZES;

export async function readSocial(get: (name: string) => string | undefined) {
  const pick = Math.max(0, Math.floor(Number(get("pick")) || 0));
  // The day in India, where the first learners are.
  const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const post = await getSocialPost(getDb(), { date, pick, contentId: get("id") });
  const asked = get("type");
  const type: "lesson" | "quiz" =
    post?.question && (asked === "quiz" || (asked !== "lesson" && post.suggested === "quiz"))
      ? "quiz"
      : "lesson";
  const size: Size = (Object.keys(SIZES) as Size[]).find((s) => s === get("size")) ?? "post";
  const answer = type === "quiz" && get("answer") === "1";
  return { post, pick, date, type, size, answer };
}
