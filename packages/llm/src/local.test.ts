import { describe, expect, it } from "vitest";
import { createLocalEmbeddings, padded } from "./local";

describe("local embeddings", () => {
  it("pads vectors and keeps their order across batches", async () => {
    const embeddings = createLocalEmbeddings({
      dimensions: 3,
      load: async () => async (texts) => texts.map((t) => [Number(t)]),
    });
    const texts = Array.from({ length: 70 }, (_, i) => String(i));
    const vectors = await embeddings.embed(texts);
    expect(vectors).toHaveLength(70);
    expect(vectors[69]).toEqual([69, 0, 0]);
  });

  it("refuses a model too large for the database", () => {
    expect(() => padded([1, 2], 1)).toThrow();
  });
});
