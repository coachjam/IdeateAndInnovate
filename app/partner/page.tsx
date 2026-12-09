import type { Metadata } from "next";
import { listPublicCohorts } from "@modules/cohorts/service";
import { getSiteSettings } from "@modules/content/service";
import { PageShell } from "@/components/programs/SiteHeader";
import PartnerForm from "@/pages/Partner";
import { SITE_NAME, STATIC_PAGES } from "@server/seo";

export const dynamic = "force-dynamic";

const meta = STATIC_PAGES["/partner"];

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: "/partner" },
  openGraph: {
    type: "website",
    title: meta.title,
    description: meta.description,
    url: "/partner",
    siteName: SITE_NAME,
    images: [{ url: "/preview.png" }],
  },
  twitter: {
    card: "summary_large_image",
    title: meta.title,
    description: meta.description,
    images: ["/preview.png"],
  },
};

export default async function PartnerPage() {
  const [cohortItems, settings] = await Promise.all([
    listPublicCohorts().catch(() => []),
    getSiteSettings().catch(() => null),
  ]);

  const cohorts = cohortItems.map(item => ({
    id: item.cohort.id,
    slug: item.cohort.slug,
    title: item.cohort.title,
    editionLabel: item.cohort.editionLabel,
    partnershipEnabled: item.config?.partnershipEnabled ?? true,
  }));

  return (
    <PageShell>
      <section className="mx-auto max-w-2xl py-6 sm:py-14">
        <h1 className="ii-heading font-display text-2xl font-semibold tracking-tight sm:text-4xl">
          Partner with us
        </h1>
        <p className="ii-text-muted mt-2.5 text-sm leading-relaxed sm:mt-3 sm:text-base">
          Interested in speaking, running a training session, sponsoring an event, or collaborating with IDEATE &amp; INNOVATE? Send your proposal.
        </p>
        <PartnerForm
          cohorts={cohorts}
          minContributionMinor={settings?.defaultMinimumContributionKobo ?? 100000}
          currency={settings?.defaultCurrency || "NGN"}
        />
      </section>
    </PageShell>
  );
}
