import { requireDatabaseUrl } from "@skillpath/db";
import { PgBoss } from "pg-boss";

const boss = new PgBoss(requireDatabaseUrl());
boss.on("error", (error) => console.error("Queue error:", error.message));

await boss.start();
console.log("Worker ready. No jobs are registered yet.");

let stopping = false;
async function shutDown() {
  if (stopping) return;
  stopping = true;
  await boss.stop();
  process.exit(0);
}

process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);
