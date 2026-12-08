import type { Metadata } from "next";
import { listPublicVerificationCohorts } from "@modules/certificates/service";
import { CertificateVerifyView } from "@/components/public/CertificateVerifyView";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Verify Certificate — ${SITE_NAME}`,
  description:
    "Verify the authenticity and active status of any IDEATE & INNOVATE credential issued by Aurelith.",
  alternates: { canonical: "/verify-certificate" },
};

export default async function VerifyCertificatePage() {
  const cohorts = await listPublicVerificationCohorts();

  return (
    <PageShell>
      <CertificateVerifyView cohorts={cohorts} />
    </PageShell>
  );
}
