// Interfaces a distribution can implement. Core ships the default implementations.
// Later milestones add their interfaces here when they need them.
import type { Provider } from "@auth/core/providers";
import type { z } from "zod";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export interface LlmRequest<T> {
  /** Fixed instructions. Never put user or job text here. */
  system: string;
  /** The task and its data. */
  prompt: string;
  /** The reply is JSON that matches this schema. */
  schema: z.ZodType<T>;
  model?: "cheap" | "smart";
}

export interface LlmProvider {
  complete<T>(request: LlmRequest<T>): Promise<T>;
}

export interface EmbeddingProvider {
  /** One 1536-dimension unit vector per text, in order. Used for similarity between short texts. */
  embed(texts: string[]): Promise<number[][]>;
}

/** The set of implementations an installation runs with. */
export interface Plugins {
  mailer: Mailer;
  /** Sign-in providers added to the web app, next to the emailed link. */
  authProviders: Provider[];
  llm: LlmProvider;
  embeddings: EmbeddingProvider;
}
