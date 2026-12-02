import { getJobQueue } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";

/** What the skill path needs to read data and start research. */
export async function startDeps() {
  return { db: getDb(), usage: plugins.usage, queue: await getJobQueue() };
}

/** The same, plus the model that writes lessons. */
export async function lessonDeps() {
  return { ...(await startDeps()), llm: plugins.llm };
}
