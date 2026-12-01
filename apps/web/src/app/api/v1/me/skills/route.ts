import { skillList } from "@skillpath/api-contract";
import { confirmSkills, getUserSkills, resumeState } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireBody, userRoute } from "@/lib/api";

export const GET = userRoute(async ({ user }) => {
  const db = getDb();
  const { latest, confirmed } = await resumeState(db, user.id);
  return { resume: latest, confirmed, skills: await getUserSkills(db, user.id) };
});

/** Saves the checked list and confirms it. */
export const PUT = userRoute(async ({ request, user }) => {
  const { skills } = await requireBody(request, skillList);
  await confirmSkills({ db: getDb() }, user.id, skills);
});
