/**
 * Public job-board feeds of company hiring systems. They need no key.
 *
 * Checked on 1 December 2026: the robots.txt of each host allows these paths (Ashby's returns
 * 401, which RFC 9309 treats as no limits), and the vendors' published terms bind their
 * customers, not readers of the public feeds. Get legal advice before earning revenue.
 *
 * SmartRecruiters is left out because its robots.txt disallows its feed to general crawlers.
 * Never add LinkedIn, Naukri or Indeed.
 */
import type { JdSource, RawJd } from "@skillpath/plugins";
import { z } from "zod";
import { detectCountry } from "./country";
import { decodeEntities, htmlToText } from "./html";

const date = (value: string | number | null | undefined) => {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
};

const greenhouseBoard = z.object({
  jobs: z.array(
    z.object({
      id: z.union([z.number(), z.string()]),
      title: z.string(),
      content: z.string().nullish(),
      absolute_url: z.string().nullish(),
      updated_at: z.string().nullish(),
      first_published: z.string().nullish(),
      location: z.object({ name: z.string().nullish() }).nullish(),
    }),
  ),
});

export const greenhouse: JdSource = {
  id: "greenhouse",
  termsUrl: "https://docs.greenhouse.io/job-board.html",
  rateLimit: 1,
  async *collect({ companySlug }, http) {
    const board = greenhouseBoard.parse(
      await http.getJson(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(companySlug)}/jobs?content=true`,
        this.rateLimit,
      ),
    );
    for (const job of board.jobs) {
      const location = job.location?.name ?? null;
      yield {
        externalId: String(job.id),
        title: job.title.trim(),
        location,
        country: detectCountry([location]),
        // The feed sends HTML with its brackets escaped.
        text: htmlToText(decodeEntities(job.content ?? "")),
        url: job.absolute_url ?? null,
        postedAt: date(job.first_published ?? job.updated_at),
      } satisfies RawJd;
    }
  },
};

const leverPage = z.array(
  z.object({
    id: z.string(),
    text: z.string(),
    country: z.string().nullish(),
    categories: z
      .object({
        location: z.string().nullish(),
        allLocations: z.array(z.string()).nullish(),
      })
      .nullish(),
    descriptionPlain: z.string().nullish(),
    additionalPlain: z.string().nullish(),
    lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
    hostedUrl: z.string().nullish(),
    createdAt: z.number().nullish(),
  }),
);

const LEVER_PAGE = 100;

export const lever: JdSource = {
  id: "lever",
  termsUrl: "https://github.com/lever/postings-api",
  rateLimit: 1,
  async *collect({ companySlug }, http) {
    for (let skip = 0; skip < 2000; skip += LEVER_PAGE) {
      const page = leverPage.parse(
        await http.getJson(
          `https://api.lever.co/v0/postings/${encodeURIComponent(companySlug)}?mode=json&limit=${LEVER_PAGE}&skip=${skip}`,
          this.rateLimit,
        ),
      );
      for (const job of page) {
        const location = job.categories?.location ?? null;
        const places = [location, ...(job.categories?.allLocations ?? [])];
        yield {
          externalId: job.id,
          title: job.text.trim(),
          location,
          country: job.country === "IN" ? "IN" : (detectCountry(places) ?? job.country ?? null),
          text: [
            job.descriptionPlain,
            ...(job.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
            job.additionalPlain,
          ]
            .filter(Boolean)
            .join("\n\n")
            .trim(),
          url: job.hostedUrl ?? null,
          postedAt: date(job.createdAt),
        } satisfies RawJd;
      }
      if (page.length < LEVER_PAGE) break;
    }
  },
};

const ashbyBoard = z.object({
  jobs: z.array(
    z.object({
      id: z.string().nullish(),
      title: z.string(),
      location: z.string().nullish(),
      secondaryLocations: z.array(z.object({ location: z.string().nullish() })).nullish(),
      address: z
        .object({
          postalAddress: z.object({ addressCountry: z.string().nullish() }).nullish(),
        })
        .nullish(),
      descriptionPlain: z.string().nullish(),
      jobUrl: z.string(),
      publishedAt: z.string().nullish(),
      isListed: z.boolean().nullish(),
    }),
  ),
});

export const ashby: JdSource = {
  id: "ashby",
  termsUrl: "https://developers.ashbyhq.com/docs/public-job-posting-api",
  rateLimit: 1,
  async *collect({ companySlug }, http) {
    const board = ashbyBoard.parse(
      await http.getJson(
        `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(companySlug)}`,
        this.rateLimit,
      ),
    );
    for (const job of board.jobs) {
      if (job.isListed === false) continue;
      const location = job.location ?? null;
      yield {
        externalId: job.id ?? job.jobUrl,
        title: job.title.trim(),
        location,
        country: detectCountry([
          location,
          job.address?.postalAddress?.addressCountry,
          ...(job.secondaryLocations ?? []).map((s) => s.location),
        ]),
        text: (job.descriptionPlain ?? "").trim(),
        url: job.jobUrl,
        postedAt: date(job.publishedAt),
      } satisfies RawJd;
    }
  },
};

export const jobBoardSources: JdSource[] = [greenhouse, lever, ashby];
