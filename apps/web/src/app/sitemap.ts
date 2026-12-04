import type { MetadataRoute } from "next";
import { sitemapExtras } from "@/lib/extensions";
import { listPublicRoles } from "@/lib/public-roles";
import { absolute } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const roles = await listPublicRoles();
  return [
    { url: absolute("/"), changeFrequency: "weekly", priority: 1 },
    { url: absolute("/how-it-works"), changeFrequency: "monthly", priority: 0.7 },
    { url: absolute("/roles"), changeFrequency: "weekly", priority: 0.8 },
    { url: absolute("/prompts"), changeFrequency: "monthly", priority: 0.6 },
    ...(await sitemapExtras()),
    { url: absolute("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    ...roles.map((role) => ({
      url: absolute(`/roles/${role.slug}`),
      lastModified: role.updatedAt ?? undefined,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
