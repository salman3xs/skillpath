import type { CollectorHttp } from "@skillpath/plugins";
import { isAllowed } from "./robots";

export class CollectError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "CollectError";
  }
}

const MAX_BYTES = 60 * 1024 * 1024;

export interface PoliteHttpOptions {
  /** Identifies the crawler. Keep it generic: no personal details. */
  userAgent: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export function createPoliteHttp(options: PoliteHttpOptions): CollectorHttp {
  const {
    userAgent,
    fetch: fetchFn = fetch,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  } = options;
  const agent = userAgent.split("/")[0]!;
  const robots = new Map<string, Promise<string>>();
  const nextSlot = new Map<string, number>();

  async function request(url: URL, gapMs: number): Promise<Response> {
    const at = Math.max(now(), nextSlot.get(url.host) ?? 0);
    nextSlot.set(url.host, at + gapMs);
    if (at > now()) await sleep(at - now());
    return fetchFn(url, {
      headers: { "user-agent": userAgent, accept: "application/json, text/plain" },
      signal: AbortSignal.timeout(60_000),
    });
  }

  async function loadRobots(origin: string): Promise<string> {
    const response = await request(new URL("/robots.txt", origin), 1000);
    if (response.ok) return response.text();
    // A missing or refused robots.txt places no limits; a server error means do not crawl.
    if (response.status >= 400 && response.status < 500) return "";
    throw new CollectError(`robots.txt unavailable (HTTP ${response.status})`, response.status);
  }

  return {
    async getJson(address, requestsPerSecond) {
      const url = new URL(address);
      const gapMs = 1000 / Math.min(Math.max(requestsPerSecond, 0.01), 1);
      let rules = robots.get(url.origin);
      if (!rules) {
        rules = loadRobots(url.origin);
        robots.set(url.origin, rules);
        rules.catch(() => robots.delete(url.origin));
      }
      if (!isAllowed(await rules, agent, url.pathname + url.search)) {
        throw new CollectError(`robots.txt of ${url.host} does not allow ${url.pathname}`);
      }
      const response = await request(url, gapMs);
      if (!response.ok) throw new CollectError(`HTTP ${response.status}`, response.status);
      const text = await response.text();
      if (text.length > MAX_BYTES) throw new CollectError("Reply is too large");
      return JSON.parse(text);
    },
  };
}
