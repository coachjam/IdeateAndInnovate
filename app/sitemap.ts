import type { MetadataRoute } from "next";
import { listPublicCohorts } from "@modules/cohorts/service";
import { ENV } from "@server/_core/env";
import { getSitemapProgramsData } from "@server/data/public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = ENV.publicAppUrl;
  let programs: { slug: string; updatedAt: Date | null }[] = [];
  let cohorts: Awaited<ReturnType<typeof listPublicCohorts>> = [];

  try {
    [programs, cohorts] = await Promise.all([
      getSitemapProgramsData(),
      listPublicCohorts(),
    ]);
  } catch (error) {
    console.error("[sitemap]", error);
  }

  return [
    { url: `${origin}/`, priority: 1 },
    { url: `${origin}/cohorts`, priority: 0.9 },
    { url: `${origin}/1.0`, priority: 0.9 },
    { url: `${origin}/about`, priority: 0.8 },
    { url: `${origin}/aurelith`, priority: 0.7 },
    { url: `${origin}/community`, priority: 0.7 },
    { url: `${origin}/faqs`, priority: 0.7 },
    { url: `${origin}/programs`, priority: 0.7 },
    { url: `${origin}/partner`, priority: 0.6 },
    { url: `${origin}/contact`, priority: 0.6 },
    { url: `${origin}/legal/privacy`, priority: 0.4 },
    { url: `${origin}/legal/terms`, priority: 0.4 },
    ...cohorts
      .filter(item => item.cohort.slug !== "1.0")
      .map(item => ({
        url: `${origin}/cohorts/${encodeURIComponent(item.cohort.slug)}`,
        lastModified: item.cohort.updatedAt ?? undefined,
        priority: 0.85,
      })),
    ...programs.map(p => ({
      url: `${origin}/programs/${encodeURIComponent(p.slug)}`,
      lastModified: p.updatedAt ?? undefined,
      priority: 0.7,
    })),
  ];
}
