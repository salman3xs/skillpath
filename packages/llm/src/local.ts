// Embeddings computed on this machine, so no key is needed and nothing is sent anywhere. The
// model's files are downloaded from Hugging Face on first use.
import type { EmbeddingProvider } from "@skillpath/plugins";

export const LOCAL_EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";
const BATCH = 32;

type Embedder = (texts: string[]) => Promise<number[][]>;

async function load(model: string): Promise<Embedder> {
  // Loaded only when used: it is a large package.
  const { pipeline } = await import("@huggingface/transformers");
  const run = await pipeline("feature-extraction", model, { dtype: "q8" });
  return async (texts) =>
    (await run(texts, { pooling: "mean", normalize: true })).tolist() as number[][];
}

/** Zeros added to a shorter vector leave every similarity as it was. */
export function padded(vector: number[], dimensions: number): number[] {
  if (vector.length > dimensions) {
    throw new Error(`The embedding model gives ${vector.length} numbers; at most ${dimensions} fit.`);
  }
  return [...vector, ...new Array<number>(dimensions - vector.length).fill(0)];
}

export function createLocalEmbeddings(
  config: { model?: string; dimensions?: number; load?: typeof load } = {},
): EmbeddingProvider {
  const dimensions = config.dimensions ?? 1536;
  let loading: Promise<Embedder> | undefined;
  return {
    async embed(texts) {
      if (texts.length === 0) return [];
      loading ??= (config.load ?? load)(config.model ?? LOCAL_EMBEDDING_MODEL).catch((error) => {
        loading = undefined; // A failed download is tried again next time.
        throw error;
      });
      const run = await loading;
      const vectors: number[][] = [];
      for (let from = 0; from < texts.length; from += BATCH) {
        const reply = await run(texts.slice(from, from + BATCH));
        vectors.push(...reply.map((v) => padded(v, dimensions)));
      }
      return vectors;
    },
  };
}
