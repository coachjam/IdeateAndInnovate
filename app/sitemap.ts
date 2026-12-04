import type { MetadataRoute } from "next";
import { ENV } from "@server/_core/env";
import { getSitemapProgramsData } from "@server/data/public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = ENV.publicAppUrl;
  let programs: { slug: string; updatedAt: Date | null }[] = [];
  try {
    programs = await getSitemapProgramsData();
  } catch (error) {
    console.error("[sitemap]", error);
  }

  return [
    { url: `${origin}/`, priority: 1 },
    { url: `${origin}/programs`, priority: 0.9 },
    { url: `${origin}/partner`, priority: 0.5 },
    { url: `${origin}/contact`, priority: 0.5 },
    ...programs.map(p => ({
      url: `${origin}/programs/${encodeURIComponent(p.slug)}`,
      lastModified: p.updatedAt ?? undefined,
      priority: 0.8,
    })),
  ];
}
