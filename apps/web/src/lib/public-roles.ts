/** What the public pages may say about a role: only what was drawn from job posts. */
import { getDb, researchRuns, roles, roleSkills, skills } from "@skillpath/db";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";

/** A role page is worth indexing only with this many skills backed by job posts. */
const MIN_SKILLS = 5;

export interface PublicRole {
  slug: string;
  name: string;
  description: string | null;
  /** Posts the list was drawn from; 0 when the list was drafted by the model. */
  posts: number;
  fromPosts: boolean;
  updatedAt: Date | null;
  skills: {
    name: string;
    level: "beginner" | "intermediate" | "advanced";
    share: number | null;
    reason: string | null;
  }[];
}

export async function getPublicRole(slug: string): Promise<PublicRole | null> {
  try {
    const db = getDb();
    const [role] = await db
      .select()
      .from(roles)
      .where(and(eq(roles.slug, slug), isNull(roles.mergedInto), isNotNull(roles.lastResearchedAt)));
    if (!role) return null;
    const rows = await db
      .select({
        name: skills.name,
        level: roleSkills.requiredLevel,
        jdCount: roleSkills.jdCount,
        evidence: roleSkills.evidence,
        reason: roleSkills.reason,
      })
      .from(roleSkills)
      .innerJoin(skills, eq(skills.id, roleSkills.skillId))
      .where(eq(roleSkills.roleId, role.id))
      .orderBy(asc(roleSkills.position));
    if (rows.length === 0) return null;
    const [run] = await db
      .select({ posts: researchRuns.jdsRelevant })
      .from(researchRuns)
      .where(and(eq(researchRuns.roleId, role.id), eq(researchRuns.status, "done")))
      .orderBy(desc(researchRuns.createdAt))
      .limit(1);
    const posts = run?.posts ?? 0;
    const fromPosts = rows.some((r) => r.evidence === "jd") && posts > 0;
    return {
      slug: role.slug,
      name: role.name,
      description: role.description,
      posts: fromPosts ? posts : 0,
      fromPosts,
      updatedAt: role.lastResearchedAt,
      skills: rows.map((r) => ({
        name: r.name,
        level: r.level,
        share: r.evidence === "jd" && posts > 0 ? Math.min(1, r.jdCount / posts) : null,
        reason: r.reason,
      })),
    };
  } catch {
    // The pages still work without a database, for example while the site is being built.
    return null;
  }
}

/** Roles that have a real, job-post-based list. These get their own indexed pages. */
export async function listPublicRoles(): Promise<{ slug: string; name: string; skills: number; updatedAt: Date | null }[]> {
  try {
    const db = getDb();
    const found = await db
      .select({ slug: roles.slug, name: roles.name, updatedAt: roles.lastResearchedAt, id: roles.id })
      .from(roles)
      .where(and(isNull(roles.mergedInto), isNotNull(roles.lastResearchedAt)))
      .orderBy(asc(roles.name));
    const result = [];
    for (const role of found) {
      const rows = await db
        .select({ evidence: roleSkills.evidence })
        .from(roleSkills)
        .where(eq(roleSkills.roleId, role.id));
      const real = rows.filter((r) => r.evidence === "jd").length;
      if (real >= MIN_SKILLS) {
        result.push({ slug: role.slug, name: role.name, skills: rows.length, updatedAt: role.updatedAt });
      }
    }
    return result;
  } catch {
    return [];
  }
}
