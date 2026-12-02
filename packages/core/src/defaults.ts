import { getDb } from "@skillpath/db";
import { jobBoardSources } from "@skillpath/jobs-data";
import { embeddingsFromEnv, llmFromEnv } from "@skillpath/llm";
import type { Plugins } from "@skillpath/plugins";
import { createMailer } from "./mailer";
import { createNotifier } from "./notifier";
import { createUsageGate } from "./usage";

export function createDefaultPlugins(): Plugins {
  return {
    mailer: createMailer(),
    notifier: createNotifier(),
    authProviders: [],
    llm: llmFromEnv(),
    embeddings: embeddingsFromEnv(),
    jdSources: jobBoardSources,
    usage: createUsageGate(getDb),
  };
}
