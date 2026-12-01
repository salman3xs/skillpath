// Stand-ins for tests: no network and no keys, and the same answer every time.
import type { EmbeddingProvider, LlmProvider, LlmRequest } from "@skillpath/plugins";

export interface FakeLlm extends LlmProvider {
  calls: LlmRequest<unknown>[];
}

/** `answer` builds the reply; it is still checked against the request's schema. */
export function createFakeLlm(answer: (request: LlmRequest<unknown>) => unknown): FakeLlm {
  const calls: LlmRequest<unknown>[] = [];
  return {
    calls,
    async complete<T>(request: LlmRequest<T>) {
      calls.push(request as LlmRequest<unknown>);
      return request.schema.parse(answer(request as LlmRequest<unknown>));
    },
  };
}

/** Texts that share letter groups get similar vectors. */
export function createFakeEmbeddings(dimensions = 1536): EmbeddingProvider {
  return {
    async embed(texts) {
      return texts.map((text) => {
        const vector = new Array<number>(dimensions).fill(0);
        const padded = ` ${text.toLowerCase()} `;
        for (let i = 0; i + 3 <= padded.length; i++) {
          let hash = 2166136261;
          for (const char of padded.slice(i, i + 3)) {
            hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
          }
          const at = (hash >>> 0) % dimensions;
          vector[at] = vector[at]! + 1;
        }
        const length = Math.hypot(...vector) || 1;
        return vector.map((value) => value / length);
      });
    },
  };
}
