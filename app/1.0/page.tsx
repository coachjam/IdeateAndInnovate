import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortBySlug } from "@modules/cohorts/service";
import { CohortDetailView } from "@/components/public/CohortDetailView";
import { PageShell } from "@/components/programs/SiteHeader";
import { ENV } from "@server/_core/env";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const detail = await getPublicCohortBySlug("1.0");
  if (!detail) {
    return {
      title: `Ideate & Innovate 1.0 — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
    };
  }
  return {
    title: detail.cohort.seoTitle || `${detail.cohort.title} — ${SITE_NAME}`,
    description:
      detail.cohort.seoDescription || detail.cohort.summary || DEFAULT_DESCRIPTION,
    alternates: { canonical: "/1.0" },
  };
}

export default async function CohortOnePointZeroPage() {
  const detail = await getPublicCohortBySlug("1.0");
  if (!detail) {
    notFound();
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: detail.cohort.title,
    description: detail.cohort.summary || DEFAULT_DESCRIPTION,
    url: `${ENV.publicAppUrl}/1.0`,
    startDate: detail.cohort.startsAt
      ? new Date(detail.cohort.startsAt).toISOString()
      : undefined,
    organizer: {
      "@type": "Organization",
      name: "Aurelith",
    },
  };

  return (
    <PageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <CohortDetailView detail={detail} backHref="/cohorts" backLabel="All cohorts" />
    </PageShell>
  );
}
