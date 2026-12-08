import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { getPublicCohortCertificatePortal } from "@modules/certificates/service";
import { CertificateRetrieveView } from "@/components/public/CertificateRetrieveView";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const portal = await getPublicCohortCertificatePortal("1.0");
  return {
    title: portal
      ? `Get Certificate — ${portal.cohort.title} — ${SITE_NAME}`
      : `Certificate Portal — ${SITE_NAME}`,
    description:
      "Retrieve your official Ideate & Innovate 1.0 completion certificate.",
    alternates: { canonical: "/1.0/certificate" },
  };
}

export default async function CohortOnePointZeroCertificatePage() {
  const portal = await getPublicCohortCertificatePortal("1.0");
  if (!portal) notFound();

  if (!portal.released) {
    return (
      <PageShell>
        <section className="py-12">
          <Link
            href="/1.0"
            className="ii-text-subtle inline-flex items-center gap-2 text-sm transition hover:text-[var(--ii-ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to {portal.cohort.title}</span>
          </Link>
          <div className="glass mt-8 max-w-2xl rounded-3xl p-8">
            <Clock className="ii-text-accent h-8 w-8" aria-hidden="true" />
            <h1 className="ii-heading font-display mt-4 text-2xl font-semibold">
              Certificates are not yet released
            </h1>
            <p className="ii-text-muted mt-2 text-sm leading-6">
              Certificate retrieval for {portal.cohort.title} will open once the
              cohort release window begins
              {portal.releaseAt
                ? ` (${new Date(portal.releaseAt).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })})`
                : ""}
              .
            </p>
          </div>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <CertificateRetrieveView
        scopedCohort={portal.cohort}
        backHref="/1.0"
        backLabel={`Back to ${portal.cohort.title}`}
      />
    </PageShell>
  );
}
