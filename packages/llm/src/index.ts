import type { EmbeddingProvider, LlmProvider } from "@skillpath/plugins";
import { createGeminiEmbeddings, createGeminiLlm } from "./gemini";
import { createLocalEmbeddings } from "./local";

export * from "./gemini";
export * from "./local";
export { LlmError, LlmQuotaError } from "./http";

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it to the .env file (see .env.example).`);
  return value;
}

function checkProvider(env: NodeJS.ProcessEnv, name: string): void {
  const provider = env[name]?.trim() || "gemini";
  if (provider !== "gemini") {
    throw new Error(`${name}=${provider} is not supported yet. Only "gemini" is.`);
  }
}

// Both factories read the settings on first use, so processes that never call a model
// (and tests) need no keys.

export function llmFromEnv(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  let provider: LlmProvider | undefined;
  return {
    complete(request) {
      if (!provider) {
        checkProvider(env, "LLM_PROVIDER");
        provider = createGeminiLlm({
          apiKey: required(env, "LLM_API_KEY"),
          cheapModel: required(env, "LLM_MODEL_CHEAP"),
          smartModel: required(env, "LLM_MODEL_SMART"),
        });
      }
      return provider.complete(request);
    },
  };
}

export function embeddingsFromEnv(env: NodeJS.ProcessEnv = process.env): EmbeddingProvider {
  let provider: EmbeddingProvider | undefined;
  return {
    async embed(texts) {
      if (!provider) {
        if (env.EMBEDDING_PROVIDER?.trim() === "local") {
          provider = createLocalEmbeddings({ model: env.EMBEDDING_MODEL?.trim() || undefined });
          return provider.embed(texts);
        }
        checkProvider(env, "EMBEDDING_PROVIDER");
        provider = createGeminiEmbeddings({
          apiKey: required(env, "EMBEDDING_API_KEY"),
          model: required(env, "EMBEDDING_MODEL"),
        });
      }
      return provider.embed(texts);
    },
  };
}
