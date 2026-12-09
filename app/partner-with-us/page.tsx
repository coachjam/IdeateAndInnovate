import type { Metadata } from "next";
import { listPublicCohorts } from "@modules/cohorts/service";
import { getSiteSettings } from "@modules/content/service";
import { PageShell } from "@/components/programs/SiteHeader";
import PartnerStudioView from "@/components/public/PartnerStudioView";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Partner With Us — ${SITE_NAME}`,
  description: "Collaborate with IDEATE & INNOVATE: partnership, sponsorship, and affiliate tracks for students and creators.",
  alternates: { canonical: "/partner-with-us" },
};

export default async function PartnerWithUsPage() {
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
      <div className="mx-auto max-w-4xl py-6 sm:px-6 sm:py-12">
        <div className="text-center">
          <span className="ii-badge inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider sm:px-4 sm:py-1.5 sm:text-xs">
            Collaboration &amp; Support
          </span>
          <h1 className="ii-heading font-display mt-3 text-2xl font-bold tracking-tight sm:mt-4 sm:text-4xl md:text-5xl">
            Let&apos;s Build Something Meaningful Together.
          </h1>
          <p className="ii-text-muted mx-auto mt-3 max-w-2xl text-sm leading-relaxed sm:mt-4 sm:text-base">
            Join IDEATE &amp; INNOVATE as a Partner, Sponsor, or Affiliate. Support practical learning, mentor curious minds, or collaborate on innovation.
          </p>
        </div>
        <div className="mt-7 sm:mt-10">
          <PartnerStudioView
            cohorts={cohorts}
            minContributionMinor={settings?.defaultMinimumContributionKobo ?? 100000}
            currency={settings?.defaultCurrency || "NGN"}
          />
        </div>
      </div>
    </PageShell>
  );
}
