import type { Metadata } from "next";
import { listPublicVerificationCohorts } from "@modules/certificates/service";
import { CertificateRetrieveView } from "@/components/public/CertificateRetrieveView";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Get Certificate — ${SITE_NAME}`,
  description:
    "Retrieve and download your official IDEATE & INNOVATE certificate of completion.",
  alternates: { canonical: "/get-certificate" },
};

export default async function GetCertificatePage() {
  const cohorts = await listPublicVerificationCohorts();

  return (
    <PageShell>
      <CertificateRetrieveView
        cohorts={cohorts}
        backHref="/cohorts"
        backLabel="All cohorts"
      />
    </PageShell>
  );
}
