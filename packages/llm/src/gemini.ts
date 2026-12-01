import type { EmbeddingProvider, LlmProvider, LlmRequest } from "@skillpath/plugins";
import { z } from "zod";
import { type HttpOptions, LlmError, postJson } from "./http";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const EMBED_BATCH = 100;

export interface GeminiLlmConfig extends HttpOptions {
  apiKey: string;
  cheapModel: string;
  smartModel: string;
}

interface GenerateResponse {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
  promptFeedback?: { blockReason?: string };
}

export function createGeminiLlm(config: GeminiLlmConfig): LlmProvider {
  return {
    async complete<T>(request: LlmRequest<T>): Promise<T> {
      const model = request.model === "smart" ? config.smartModel : config.cheapModel;
      const jsonSchema: Record<string, unknown> = { ...z.toJSONSchema(request.schema) };
      delete jsonSchema.$schema;

      // The reply is checked against the schema. A bad one gets one more try.
      let problem = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        const reply = (await postJson(
          `${BASE_URL}/models/${model}:generateContent`,
          config.apiKey,
          {
            systemInstruction: { parts: [{ text: request.system }] },
            contents: [{ role: "user", parts: [{ text: request.prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              responseJsonSchema: jsonSchema,
            },
          },
          config,
        )) as GenerateResponse;

        const candidate = reply.candidates?.[0];
        const text = (candidate?.content?.parts ?? [])
          .filter((part) => !part.thought)
          .map((part) => part.text ?? "")
          .join("");
        if (!text) {
          problem = `empty reply (${reply.promptFeedback?.blockReason ?? candidate?.finishReason ?? "no reason given"})`;
          continue;
        }
        try {
          return request.schema.parse(JSON.parse(text));
        } catch (error) {
          problem = (error as Error).message.slice(0, 500);
        }
      }
      throw new LlmError(`The model did not return a usable reply: ${problem}`);
    },
  };
}

export interface GeminiEmbeddingConfig extends HttpOptions {
  apiKey: string;
  model: string;
  dimensions?: number;
}

export function createGeminiEmbeddings(config: GeminiEmbeddingConfig): EmbeddingProvider {
  const dimensions = config.dimensions ?? 1536;
  return {
    async embed(texts) {
      const vectors: number[][] = [];
      for (let from = 0; from < texts.length; from += EMBED_BATCH) {
        const batch = texts.slice(from, from + EMBED_BATCH);
        const reply = (await postJson(
          `${BASE_URL}/models/${config.model}:batchEmbedContents`,
          config.apiKey,
          {
            requests: batch.map((text) => ({
              model: `models/${config.model}`,
              // This model takes the task as part of the text.
              content: { parts: [{ text: `task: sentence similarity | query: ${text}` }] },
              outputDimensionality: dimensions,
            })),
          },
          config,
        )) as { embeddings?: { values?: number[] }[] };

        const values = reply.embeddings?.map((e) => e.values ?? []) ?? [];
        if (values.length !== batch.length || values.some((v) => v.length !== dimensions)) {
          throw new LlmError("The embedding service returned vectors of an unexpected shape.");
        }
        vectors.push(...values);
      }
      return vectors;
    },
  };
}
