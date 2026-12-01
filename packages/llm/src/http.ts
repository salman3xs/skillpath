/** The model service refused or failed after all retries. */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** The day's allowance is used up, so retrying soon cannot help. */
export class LlmQuotaError extends LlmError {
  constructor(message: string) {
    super(message, 429);
    this.name = "LlmQuotaError";
  }
}

export interface HttpOptions {
  fetch?: typeof fetch;
  /** Replaced in tests. */
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  timeoutMs?: number;
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_WAIT_MS = 65_000;

interface ErrorBody {
  error?: {
    message?: string;
    details?: { retryDelay?: string; violations?: { quotaId?: string }[] }[];
  };
}

export async function postJson(
  url: string,
  apiKey: string,
  body: unknown,
  options: HttpOptions = {},
): Promise<unknown> {
  const {
    fetch: fetchFn = fetch,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    maxAttempts = 6,
    timeoutMs = 120_000,
  } = options;

  for (let attempt = 1; ; attempt++) {
    // Exponential backoff, unless the service says how long to wait.
    let wait = Math.min(2 ** attempt * 1000, MAX_WAIT_MS);
    let failure: LlmError;
    try {
      const response = await fetchFn(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return await response.json();

      const error = ((await response.json().catch(() => ({}))) as ErrorBody).error;
      const message = error?.message?.slice(0, 500) ?? `HTTP ${response.status}`;
      const details = error?.details ?? [];
      if (details.some((d) => d.violations?.some((v) => v.quotaId?.includes("PerDay")))) {
        throw new LlmQuotaError(`Daily model quota reached: ${message}`);
      }
      failure = new LlmError(`Model request failed: ${message}`, response.status);
      if (!RETRYABLE.has(response.status)) throw failure;
      const delay = details.find((d) => d.retryDelay)?.retryDelay;
      if (delay) wait = Math.min(Math.ceil(parseFloat(delay) * 1000) + 500, MAX_WAIT_MS);
    } catch (error) {
      if (error instanceof LlmError) throw error;
      failure = new LlmError(`Model request failed: ${(error as Error).message}`);
    }
    if (attempt >= maxAttempts) throw failure;
    await sleep(wait);
  }
}
