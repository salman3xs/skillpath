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

/** A job posting as a source publishes it. */
export interface RawJd {
  /** The source's own id for the posting. */
  externalId: string;
  title: string;
  location: string | null;
  /** ISO 3166 two-letter code, when it can be told. */
  country: string | null;
  /** Plain text. */
  text: string;
  url: string | null;
  postedAt: Date | null;
}

export interface JobSource {
  companySlug: string;
  companyName: string;
}

/** Fetches politely: obeys robots.txt, identifies itself and keeps to the rate limit. */
export interface CollectorHttp {
  getJson(url: string, requestsPerSecond: number): Promise<unknown>;
}

export interface JdSource {
  id: string;
  /** Where the source's rules were checked. */
  termsUrl: string;
  /** Requests per second, never more than 1. */
  rateLimit: number;
  collect(source: JobSource, http: CollectorHttp): AsyncIterable<RawJd>;
}

/** How much research may still be started today. */
export interface UsageGate {
  canRun(kind: "research" | "generation" | "coach"): Promise<boolean>;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Where tapping the notification goes. */
  url: string;
}

/** Sends a notification to one browser or phone. */
export interface Notifier {
  /** "invalid" means the token is dead and should be forgotten. Temporary failures throw. */
  send(token: string, message: PushMessage): Promise<"sent" | "invalid">;
}

/** The set of implementations an installation runs with. */
export interface Plugins {
  mailer: Mailer;
  notifier: Notifier;
  /** Sign-in providers added to the web app, next to the emailed link. */
  authProviders: Provider[];
  llm: LlmProvider;
  embeddings: EmbeddingProvider;
  jdSources: JdSource[];
  usage: UsageGate;
}
