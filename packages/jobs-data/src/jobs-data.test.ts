import { jdRaw, jobSources } from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import type { CollectorHttp, JdSource } from "@skillpath/plugins";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ashby, greenhouse, lever } from "./adapters";
import { detectCountry } from "./country";
import { createPoliteHttp } from "./http";
import { addCompanies } from "./import";
import { isAllowed } from "./robots";
import { collectAll, dropStalePostings, MAX_FAILURES } from "./store";

describe("robots.txt", () => {
  const robots = "User-agent: LinkedInBot\nAllow: /v1/\n\nUser-agent: *\nDisallow: /\n";

  test("applies the group for our name, otherwise the general one", () => {
    expect(isAllowed(robots, "SkillPathBot", "/v1/companies")).toBe(false);
    expect(isAllowed(robots, "LinkedInBot", "/v1/companies")).toBe(true);
    expect(isAllowed("", "SkillPathBot", "/anything")).toBe(true);
  });

  test("prefers the longest rule and understands wildcards", () => {
    const rules = "User-agent: *\nDisallow: /jobs\nAllow: /jobs/public\nDisallow: /*.pdf$";
    expect(isAllowed(rules, "x", "/jobs/private")).toBe(false);
    expect(isAllowed(rules, "x", "/jobs/public/1")).toBe(true);
    expect(isAllowed(rules, "x", "/a/b.pdf")).toBe(false);
  });
});

describe("polite fetching", () => {
  const server = (robots: { status: number; body: string }) => {
    const seen: { url: string; agent: string; at: number }[] = [];
    let clock = 0;
    const http = createPoliteHttp({
      userAgent: "SkillPathBot/0.1",
      now: () => clock,
      sleep: async (ms) => void (clock += ms),
      fetch: (async (url: URL, init: RequestInit) => {
        seen.push({
          url: String(url),
          agent: (init.headers as Record<string, string>)["user-agent"]!,
          at: clock,
        });
        return String(url).endsWith("robots.txt")
          ? new Response(robots.body, { status: robots.status })
          : Response.json({ ok: true });
      }) as typeof fetch,
    });
    return { http, seen };
  };

  test("reads robots.txt once, identifies itself and waits a second per host", async () => {
    const { http, seen } = server({ status: 200, body: "User-agent: *\nDisallow: /private" });
    await http.getJson("https://a.example/1", 10);
    await http.getJson("https://a.example/2", 10);
    await expect(http.getJson("https://a.example/private", 1)).rejects.toThrow("does not allow");

    expect(seen.map((s) => s.url)).toEqual([
      "https://a.example/robots.txt",
      "https://a.example/1",
      "https://a.example/2",
    ]);
    expect(seen.map((s) => s.at)).toEqual([0, 1000, 2000]);
    expect(seen.every((s) => s.agent === "SkillPathBot/0.1")).toBe(true);
  });

  test("treats a refused robots.txt as no limits and a broken one as a stop", async () => {
    await expect(
      server({ status: 401, body: "" }).http.getJson("https://b.example/x", 1),
    ).resolves.toEqual({ ok: true });
    await expect(
      server({ status: 503, body: "" }).http.getJson("https://c.example/x", 1),
    ).rejects.toThrow("robots.txt unavailable");
  });
});

describe("adapters", () => {
  const replying = (body: unknown): CollectorHttp => ({ getJson: async () => body });
  const first = async (source: JdSource, body: unknown) => {
    for await (const jd of source.collect({ companySlug: "x", companyName: "X" }, replying(body))) {
      return jd;
    }
  };

  test("Greenhouse: escaped HTML becomes text", async () => {
    const jd = await first(greenhouse, {
      jobs: [
        {
          id: 7,
          title: "Accountant ",
          content: "&lt;p&gt;Close the books&amp;nbsp;monthly&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Tally&lt;/li&gt;&lt;/ul&gt;",
          location: { name: "Pune, Maharashtra" },
          updated_at: "2026-11-01T00:00:00Z",
        },
      ],
    });
    expect(jd).toMatchObject({ externalId: "7", title: "Accountant", country: "IN" });
    expect(jd!.text).toBe("Close the books monthly\n\n- Tally");
  });

  test("Lever: joins the description and lists", async () => {
    const jd = await first(lever, [
      {
        id: "a",
        text: "Recruiter",
        country: "IN",
        categories: { location: "Noida" },
        descriptionPlain: "Hire people.",
        lists: [{ text: "You will", content: "<li>Source candidates</li>" }],
      },
    ]);
    expect(jd!.text).toBe("Hire people.\n\nYou will\n- Source candidates");
    expect(jd!.country).toBe("IN");
  });

  test("Ashby: skips unlisted jobs and reads any location", async () => {
    const jd = await first(ashby, {
      jobs: [
        { title: "Hidden", jobUrl: "u0", isListed: false },
        {
          title: "Sales Lead",
          jobUrl: "u1",
          location: "Remote",
          secondaryLocations: [{ location: "Bengaluru" }],
          descriptionPlain: "Sell.",
        },
      ],
    });
    expect(jd).toMatchObject({ title: "Sales Lead", country: "IN", externalId: "u1" });
  });

  test("country detection does not confuse similar names", () => {
    expect(detectCountry(["Indianapolis, Indiana, United States"])).toBe("US");
    expect(detectCountry(["New York", "Gurugram"])).toBe("IN");
    expect(detectCountry(["Remote"])).toBeNull();
  });
});

describe("collecting", () => {
  let database: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    database = await createTestDb();
  });
  afterAll(() => database.close());

  const posting = (id: string, title: string, text = "Prepare monthly accounts. ".repeat(20)) => ({
    externalId: id,
    title,
    location: "Pune",
    country: "IN",
    text,
    url: null,
    postedAt: null,
  });
  let board = [posting("1", "Accountant"), posting("2", "Auditor"), posting("3", "Too short", "x")];
  const source: JdSource = {
    id: "test",
    termsUrl: "https://example.com",
    rateLimit: 1,
    async *collect({ companySlug }) {
      if (companySlug === "broken") throw new Error("HTTP 500");
      yield* board;
    },
  };
  const run = (now: Date) =>
    collectAll({
      db: database.db,
      http: { getJson: async () => null },
      sources: [source],
      now: () => now,
    });

  test("stores new postings once, updates changed ones and pauses a failing company", async () => {
    const { db } = database;
    const csv = "adapter,company_slug,company_name,country\ntest,good,Good,IN\ntest,broken,Bad,IN";
    expect(await addCompanies(db, csv)).toBe(2);
    expect(await addCompanies(db, csv)).toBe(0);

    const first = await run(new Date("2026-01-01"));
    expect(first.find((r) => r.company === "Good")).toMatchObject({ found: 2, added: 2 });
    expect(first.find((r) => r.company === "Bad")!.error).toBe("HTTP 500");

    board = [posting("1", "Senior Accountant")];
    const second = await run(new Date("2026-06-01"));
    expect(second.find((r) => r.company === "Good")).toMatchObject({ added: 0 });
    const rows = await db.select().from(jdRaw);
    expect(rows.map((r) => r.title).sort()).toEqual(["Auditor", "Senior Accountant"]);

    for (let i = 2; i < MAX_FAILURES; i++) await run(new Date("2026-06-02"));
    const companies = await db.select().from(jobSources);
    expect(companies.find((c) => c.companySlug === "broken")!.active).toBe(false);
    expect(companies.find((c) => c.companySlug === "good")!.active).toBe(true);

    // The auditor posting was last seen in January.
    expect(await dropStalePostings(db, new Date("2026-08-01"))).toBe(1);
  });
});
