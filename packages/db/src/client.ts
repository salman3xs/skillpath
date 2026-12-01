import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { requireDatabaseUrl } from "./env";
import * as schema from "./schema";

/** Any Postgres driver: node-postgres in the app, an in-process database in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

// Kept on globalThis so that development reloads reuse one connection pool.
const globalForDb = globalThis as typeof globalThis & { skillpathDb?: Database };

export function getDb(): Database {
  if (!globalForDb.skillpathDb) {
    const pool = new Pool({ connectionString: requireDatabaseUrl() });
    // Hosted databases close idle connections. Without a listener that would crash the process.
    pool.on("error", (error) => console.error("Database connection error:", error.message));
    globalForDb.skillpathDb = drizzle(pool, { schema });
  }
  return globalForDb.skillpathDb;
}
