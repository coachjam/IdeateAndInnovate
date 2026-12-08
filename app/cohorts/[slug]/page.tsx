import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortBySlug } from "@modules/cohorts/service";
import { CohortDetailView } from "@/components/public/CohortDetailView";
import { PageShell } from "@/components/programs/SiteHeader";
import { ENV } from "@server/_core/env";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPublicCohortBySlug(slug);
  if (!detail) {
    return {
      title: `Cohort not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }

  const { cohort } = detail;
  const title = cohort.seoTitle || `${cohort.title} — ${SITE_NAME}`;
  const description =
    cohort.seoDescription || cohort.summary || DEFAULT_DESCRIPTION;
  const canonical = cohort.slug === "1.0" ? "/1.0" : `/cohorts/${cohort.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      images: cohort.coverImageUrl ? [{ url: cohort.coverImageUrl }] : undefined,
    },
  };
}

export default async function CohortDetailPage({ params }: Props) {
  const { slug } = await params;
  const detail = await getPublicCohortBySlug(slug);
  if (!detail) {
    notFound();
  }

  const { cohort } = detail;
  const canonical = cohort.slug === "1.0" ? "/1.0" : `/cohorts/${cohort.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: cohort.title,
    description: cohort.summary || cohort.description || DEFAULT_DESCRIPTION,
    url: `${ENV.publicAppUrl}${canonical}`,
    startDate: cohort.startsAt ? new Date(cohort.startsAt).toISOString() : undefined,
    endDate: cohort.endsAt ? new Date(cohort.endsAt).toISOString() : undefined,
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
      <CohortDetailView detail={detail} />
    </PageShell>
  );
}
