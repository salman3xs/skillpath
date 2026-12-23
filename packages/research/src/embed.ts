/** Gives catalogue entries their embeddings, for entries added without one or after a model change. */
import { type Database, jdRaw, roles, skills, subtopics } from "@skillpath/db";
import type { EmbeddingProvider } from "@skillpath/plugins";
import { eq, isNotNull, isNull } from "drizzle-orm";
import { chunk } from "./text";

/**
 * Embeds skills and roles that have none. With `all`, also redoes every stored vector: vectors
 * from different models cannot be compared, so this is required after changing the model.
 */
export async function embedCatalogue(
  db: Database,
  embeddings: EmbeddingProvider,
  options: { all?: boolean } = {},
) {
  const done = { skills: 0, roles: 0, subtopics: 0 };
  for (const [kind, table] of [
    ["skills", skills as unknown as typeof roles],
    ["roles", roles],
  ] as const) {
    const rows = await db
      .select({ id: table.id, name: table.name })
      .from(table)
      .where(options.all ? undefined : isNull(table.embedding));
    for (const batch of chunk(rows, 100)) {
      const vectors = await embeddings.embed(batch.map((row) => row.name));
      for (const [i, row] of batch.entries()) {
        await db.update(table).set({ embedding: vectors[i]! }).where(eq(table.id, row.id));
      }
      done[kind] += batch.length;
    }
  }
  if (!options.all) return done;

  // Topics without one are compared by their words, so only existing vectors are redone.
  const topics = await db
    .select({ id: subtopics.id, name: subtopics.name })
    .from(subtopics)
    .where(isNotNull(subtopics.embedding));
  for (const batch of chunk(topics, 100)) {
    const vectors = await embeddings.embed(batch.map((row) => row.name));
    for (const [i, row] of batch.entries()) {
      await db.update(subtopics).set({ embedding: vectors[i]! }).where(eq(subtopics.id, row.id));
    }
    done.subtopics += batch.length;
  }
  // Job titles are embedded again when next needed.
  await db.update(jdRaw).set({ titleEmbedding: null });
  return done;
}
