import { describe, expect, test } from "vitest";
import { z } from "zod";
import { createGeminiEmbeddings, createGeminiLlm } from "./gemini";
import { LlmError, LlmQuotaError } from "./http";
import { llmFromEnv } from "./index";

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

function fakeFetch(...replies: { status?: number; body: unknown }[]) {
  const sent: Sent[] = [];
  const waits: number[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    sent.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string),
    });
    const reply = replies[Math.min(sent.length, replies.length) - 1]!;
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }) as typeof fetch;
  const sleep = async (ms: number) => void waits.push(ms);
  return { sent, waits, options: { fetch: fetchFn, sleep, apiKey: "test-key" } };
}

const answer = (text: string) => ({
  body: { candidates: [{ content: { parts: [{ thought: true, text: "hmm" }, { text }] } }] },
});

const schema = z.object({ name: z.string() });
const request = { system: "You name things.", prompt: "Name it.", schema };
const models = { cheapModel: "small", smartModel: "big" };

describe("Gemini text", () => {
  test("sends the instructions and schema, and keeps the key out of the address", async () => {
    const { sent, options } = fakeFetch(answer('{"name":"Excel"}'));
    const llm = createGeminiLlm({ ...options, ...models });

    await expect(llm.complete(request)).resolves.toEqual({ name: "Excel" });
    await llm.complete({ ...request, model: "smart" });

    expect(sent[0]!.url).toMatch(/models\/small:generateContent$/);
    expect(sent[1]!.url).toMatch(/models\/big:generateContent$/);
    expect(sent[0]!.headers["x-goog-api-key"]).toBe("test-key");
    expect(sent[0]!.body).toMatchObject({
      systemInstruction: { parts: [{ text: "You name things." }] },
      contents: [{ role: "user", parts: [{ text: "Name it." }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: { type: "object", required: ["name"] },
      },
    });
  });

  test("asks once more when the reply does not match, then gives up", async () => {
    const recovered = fakeFetch(answer("not json"), answer('{"name":"Tally"}'));
    await expect(
      createGeminiLlm({ ...recovered.options, ...models }).complete(request),
    ).resolves.toEqual({ name: "Tally" });

    const broken = fakeFetch(answer('{"title":"x"}'));
    await expect(
      createGeminiLlm({ ...broken.options, ...models }).complete(request),
    ).rejects.toThrow(LlmError);
    expect(broken.sent).toHaveLength(2);
  });

  test("waits as told when rate limited, and backs off on server errors", async () => {
    const limited = {
      status: 429,
      body: { error: { message: "slow down", details: [{ retryDelay: "3s" }] } },
    };
    const { waits, options } = fakeFetch(limited, { status: 503, body: {} }, answer('{"name":"a"}'));

    await createGeminiLlm({ ...options, ...models }).complete(request);

    expect(waits).toEqual([3500, 4000]);
  });

  test("does not retry a used-up daily quota or a rejected request", async () => {
    const daily = fakeFetch({
      status: 429,
      body: { error: { details: [{ violations: [{ quotaId: "RequestsPerDayPerProject" }] }] } },
    });
    await expect(
      createGeminiLlm({ ...daily.options, ...models }).complete(request),
    ).rejects.toThrow(LlmQuotaError);

    const rejected = fakeFetch({ status: 400, body: { error: { message: "bad model" } } });
    await expect(
      createGeminiLlm({ ...rejected.options, ...models }).complete(request),
    ).rejects.toThrow("bad model");

    expect(daily.sent).toHaveLength(1);
    expect(rejected.sent).toHaveLength(1);
  });
});

describe("Gemini embeddings", () => {
  test("sends at most 100 texts per request and keeps their order", async () => {
    const sizes: number[] = [];
    const fetchFn = (async (_url: string, init: RequestInit) => {
      const { requests } = JSON.parse(init.body as string);
      sizes.push(requests.length);
      return Response.json({
        embeddings: requests.map((r: { content: { parts: { text: string }[] } }) => ({
          values: [Number(r.content.parts[0]!.text.split(" ").at(-1)), 0],
        })),
      });
    }) as typeof fetch;
    const embeddings = createGeminiEmbeddings({
      apiKey: "k",
      model: "m",
      dimensions: 2,
      fetch: fetchFn,
    });

    const vectors = await embeddings.embed(Array.from({ length: 150 }, (_, n) => `item ${n}`));

    expect(sizes).toEqual([100, 50]);
    expect(vectors.map((v) => v[0])).toEqual(Array.from({ length: 150 }, (_, n) => n));
  });
});

test("a missing key is reported only when a model is used", async () => {
  const llm = llmFromEnv({});
  await expect(async () => llm.complete(request)).rejects.toThrow("LLM_API_KEY is not set");
});
