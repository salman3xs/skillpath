import { getResume, getUserSkills } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

export const GET = userRoute<{ id: string }>(async ({ user, params }) => {
  const db = getDb();
  const resume = await getResume(db, user.id, params.id);
  const skills = resume.status === "parsed" ? await getUserSkills(db, user.id) : [];
  return { ...resume, skills };
});
