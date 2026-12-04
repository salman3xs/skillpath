// Where an installation that builds on this app adds its own links and pages. It replaces this
// file; see docs/open-core.md. Nothing is added here.
import type { MetadataRoute } from "next";

export interface ExtraLink {
  href: string;
  label: string;
}

/** Extra links in the signed-in app's top bar. */
export const appLinks: (userId: string) => Promise<ExtraLink[]> = async () => [];

/** Extra link on a lesson page. */
export const lessonLink: (
  userId: string,
  lessonId: string,
) => Promise<ExtraLink | null> = async () => null;

/** Extra links in the public header and footer. */
export const siteLinks: ExtraLink[] = [];

/** Extra pages for the sitemap. */
export const sitemapExtras: () => Promise<MetadataRoute.Sitemap> = async () => [];
