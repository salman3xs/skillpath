import { listJobSources, saveJobSource } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { z } from "zod";
import { requireBody, userRoute } from "@/lib/api";

const body = z.object({
  adapter: z.string(),
  companySlug: z.string().trim().min(1).max(100),
  companyName: z.string().trim().min(1).max(100),
  country: z.string().length(2).nullish(),
  active: z.boolean().optional(),
});

export const GET = userRoute(async () => ({ sources: await listJobSources(getDb()) }), {
  admin: true,
});

export const POST = userRoute(
  async ({ request }) => {
    const source = await requireBody(request, body);
    await saveJobSource(
      getDb(),
      plugins.jdSources.map((s) => s.id),
      source,
    );
  },
  { admin: true },
);
