import { embeddingsFromEnv, llmFromEnv } from "@skillpath/llm";
import type { Plugins } from "@skillpath/plugins";
import { createMailer } from "./mailer";

export function createDefaultPlugins(): Plugins {
  return {
    mailer: createMailer(),
    authProviders: [],
    llm: llmFromEnv(),
    embeddings: embeddingsFromEnv(),
  };
}
