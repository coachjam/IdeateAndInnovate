import type { Metadata } from "next";
import { GalleryFeedView } from "@/components/public/GalleryFeedView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Central Gallery — ${SITE_NAME}`,
  description: `Explore curated photographs, videos, and highlights across all Ideate & Innovate cohorts.`,
  alternates: { canonical: "/gallery" },
};

export default function GalleryPage() {
  return (
    <PageShell>
      <GalleryFeedView />
    </PageShell>
  );
}
