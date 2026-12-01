// Postgres for local development: runs inside Node, so there is nothing to install.
// It runs one query at a time. Not for production.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { startLocalServer } from "./local-server";

const port = 54329;
const dataDir = fileURLToPath(new URL("../../../.data/postgres", import.meta.url));

mkdirSync(dataDir, { recursive: true });
const db = await PGlite.create({ dataDir, extensions: { vector } });
await migrate(drizzle(db), {
  migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
});
const server = await startLocalServer(db, port);

console.log(`Local database ready. Keep this running.
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:${port}/postgres
Data is stored in ${dataDir}`);

let stopping = false;
async function shutDown() {
  if (stopping) return;
  stopping = true;
  await server.stop();
  await db.close();
  process.exit(0);
}

// SIGHUP is what closing the terminal window sends.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, shutDown);
