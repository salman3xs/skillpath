import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "./schema";

// An in-process Postgres, so tests need no server.
const client = new PGlite({ extensions: { vector } });
const db = drizzle(client, { schema });
const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

beforeAll(async () => {
  await migrate(db, { migrationsFolder });
});

afterAll(async () => {
  await client.close();
});

describe("database migrations", () => {
  it("can be applied twice", async () => {
    await expect(migrate(db, { migrationsFolder })).resolves.toBeUndefined();
  });

  it("applies user defaults", async () => {
    const [user] = await db
      .insert(schema.users)
      .values({ email: "learner@example.com" })
      .returning();

    expect(user).toMatchObject({
      role: "user",
      plan: "free",
      country: "IN",
      dailyMinutes: 5,
      notifyTimes: ["09:00:00", "20:00:00"],
    });
  });

  it("stores and reads an embedding", async () => {
    const embedding = Array.from({ length: schema.EMBEDDING_DIMENSIONS }, (_, i) => (i ? 0 : 1));
    await db.insert(schema.skills).values({ slug: "bookkeeping", name: "Bookkeeping", embedding });

    const [skill] = await db
      .select()
      .from(schema.skills)
      .where(eq(schema.skills.slug, "bookkeeping"));

    expect(skill?.embedding).toEqual(embedding);
    expect(skill?.status).toBe("stub");
  });

  it("rejects a duplicate skill slug", async () => {
    await db.insert(schema.skills).values({ slug: "negotiation", name: "Negotiation" });
    await expect(
      db.insert(schema.skills).values({ slug: "negotiation", name: "Negotiating" }),
    ).rejects.toThrow();
  });

  it("requires a research run to have exactly one target", async () => {
    await expect(
      db.insert(schema.researchRuns).values({ query: "accountant", country: "IN" }),
    ).rejects.toThrow();
  });
});
