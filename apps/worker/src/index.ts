import { readFileSync } from "node:fs";
import { type JobName, startPgQueue } from "@skillpath/core";
import { createJobHandlers } from "@skillpath/core/worker";
import { getDb, jdRaw, jobSources } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { addCompanies, createPoliteHttp } from "@skillpath/jobs-data";

const db = getDb();
const { boss, queue } = await startPgQueue("worker");

const handlers = createJobHandlers({
  db,
  queue,
  llm: plugins.llm,
  embeddings: plugins.embeddings,
  usage: plugins.usage,
  notifier: plugins.notifier,
  jdSources: plugins.jdSources,
  http: createPoliteHttp({ userAgent: process.env.CRAWLER_USER_AGENT || "SkillPathBot/0.1" }),
  country: process.env.DEFAULT_COUNTRY || "IN",
});

for (const name of Object.keys(handlers) as JobName[]) {
  // Quick lookups should not wait on each other; long research runs one at a time.
  const localConcurrency = name === "resolve" || name === "resume" ? 2 : 1;
  await boss.work(name, { pollingIntervalSeconds: 1, localConcurrency }, async ([job]) => {
    console.log(`${name} job started`);
    const output = await handlers[name](job!.data as never);
    console.log(`${name} job finished`);
    return output as object;
  });
}

// Postings are collected every night, and once on a new installation.
await boss.schedule("collect", "0 1 * * *");
// Reminders go out at each person's chosen time, so the check runs often.
await boss.schedule("remind", "*/10 * * * *");
const [listed] = await db.select({ id: jobSources.id }).from(jobSources).limit(1);
if (!listed) {
  const csv = new URL("../../../seed/companies.csv", import.meta.url);
  console.log(`Added ${await addCompanies(db, readFileSync(csv, "utf8"))} companies to collect from.`);
}
const [posting] = await db.select({ id: jdRaw.id }).from(jdRaw).limit(1);
if (!posting) await queue.send("collect", {});

console.log("Worker ready.");

let stopping = false;
async function shutDown() {
  if (stopping) return;
  stopping = true;
  await boss.stop();
  process.exit(0);
}

process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);
