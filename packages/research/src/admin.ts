/** Clean-up of the shared catalogue. Nothing is deleted except links that would be duplicated. */
import { type Database, roles, skills } from "@skillpath/db";
import { eq, sql } from "drizzle-orm";
import type { Kind } from "./resolve";

export class AdminError extends Error {}

/** Folds one entry into another. Later lookups of either name give the one kept. */
export async function mergeEntries(
  db: Database,
  kind: Kind,
  fromId: string,
  intoId: string,
): Promise<void> {
  if (fromId === intoId) throw new AdminError("Choose two different entries.");
  const table = (kind === "skill" ? skills : roles) as typeof roles;

  await db.transaction(async (tx) => {
    const [from] = await tx.select().from(table).where(eq(table.id, fromId));
    const [into] = await tx.select().from(table).where(eq(table.id, intoId));
    if (!from || !into) throw new AdminError("That entry does not exist.");
    if (into.status === "merged" || into.status === "hidden") {
      throw new AdminError("The entry to keep has itself been merged or hidden.");
    }

    const aliases = [...new Set([...into.aliases, from.slug, ...from.aliases])].filter(
      (alias) => alias !== into.slug,
    );
    await tx.update(table).set({ aliases }).where(eq(table.id, intoId));
    await tx
      .update(table)
      .set({ status: "merged", mergedInto: intoId, aliases: [] })
      .where(eq(table.id, fromId));

    // Moves rows to the kept entry unless it already has the same link, then drops the rest.
    const move = async (name: string, column: string, keys: string[]) => {
      const t = sql.identifier(name);
      const c = sql.identifier(column);
      const sameKeys = sql.join(
        keys.map((key) => sql`k.${sql.identifier(key)} = ${t}.${sql.identifier(key)}`),
        sql` and `,
      );
      await tx.execute(
        sql`update ${t} set ${c} = ${intoId} where ${c} = ${fromId}
            and not exists (select 1 from ${t} k where k.${c} = ${intoId} and ${sameKeys})`,
      );
      await tx.execute(sql`delete from ${t} where ${c} = ${fromId}`);
    };

    if (kind === "skill") {
      await move("jd_skills", "skill_id", ["jd_id"]);
      await move("user_skills", "skill_id", ["user_id"]);
      await move("user_path_skills", "skill_id", ["target_id"]);
      await move("role_skills", "skill_id", ["role_id"]);
      await move("role_skill_snapshots", "skill_id", ["research_run_id"]);
      // Topics move only when the kept skill has none of its own.
      await tx.execute(
        sql`update subtopics set skill_id = ${intoId} where skill_id = ${fromId}
            and not exists (select 1 from subtopics k where k.skill_id = ${intoId})`,
      );
    } else {
      await tx.execute(
        sql`update role_skills set role_id = ${intoId} where role_id = ${fromId}
            and not exists (select 1 from role_skills k where k.role_id = ${intoId})`,
      );
      await tx.execute(
        sql`update user_targets set role_id = ${intoId} where role_id = ${fromId}
            and not exists (select 1 from user_targets k
              where k.role_id = ${intoId} and k.user_id = user_targets.user_id)`,
      );
      await tx.execute(
        sql`update user_targets set is_active = false where role_id = ${fromId}`,
      );
    }
  });
}

export async function hideEntry(db: Database, kind: Kind, id: string): Promise<void> {
  const table = (kind === "skill" ? skills : roles) as typeof roles;
  const rows = await db
    .update(table)
    .set({ status: "hidden" })
    .where(eq(table.id, id))
    .returning({ id: table.id });
  if (rows.length === 0) throw new AdminError("That entry does not exist.");
}

export async function setVolatility(
  db: Database,
  skillId: string,
  value: "stable" | "moderate" | "fast",
): Promise<void> {
  const rows = await db
    .update(skills)
    .set({ volatility: value })
    .where(eq(skills.id, skillId))
    .returning({ id: skills.id });
  if (rows.length === 0) throw new AdminError("That skill does not exist.");
}
