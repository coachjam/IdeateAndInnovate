import type { Metadata } from "next";
import { PageShell } from "@/components/programs/SiteHeader";
import PartnerStudioView from "@/components/public/PartnerStudioView";
import { SITE_NAME } from "@server/seo";

export const metadata: Metadata = {
  title: `Partner With Us — ${SITE_NAME}`,
  description: "Collaborate with IDEATE & INNOVATE: partnership, sponsorship, and affiliate tracks for students and creators.",
  alternates: { canonical: "/partner-with-us" },
};

export default function PartnerWithUsPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="text-center">
          <span className="ii-badge inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider">
            Collaboration &amp; Support
          </span>
          <h1 className="ii-heading font-display mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            Let&apos;s Build Something Meaningful Together.
          </h1>
          <p className="ii-text-muted mx-auto mt-4 max-w-2xl text-base sm:text-lg">
            Join IDEATE &amp; INNOVATE as a Partner, Sponsor, or Affiliate. Support practical learning, mentor curious minds, or collaborate on innovation.
          </p>
        </div>
        <div className="mt-10">
          <PartnerStudioView />
        </div>
      </div>
    </PageShell>
  );
}
