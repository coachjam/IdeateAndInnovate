import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { getPublicCohortCertificatePortal } from "@modules/certificates/service";
import { CertificateRetrieveView } from "@/components/public/CertificateRetrieveView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const portal = await getPublicCohortCertificatePortal(slug);
  if (!portal) {
    return {
      title: `Certificate Portal not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }
  const canonical =
    portal.cohort.slug === "1.0"
      ? "/1.0/certificate"
      : `/cohorts/${portal.cohort.slug}/certificate`;

  return {
    title: `Get Certificate — ${portal.cohort.title} — ${SITE_NAME}`,
    description: `Retrieve your official completion certificate for ${portal.cohort.title}.`,
    alternates: { canonical },
  };
}

export default async function CohortCertificatePage({ params }: Props) {
  const { slug } = await params;
  const portal = await getPublicCohortCertificatePortal(slug);
  if (!portal) notFound();

  const backHref =
    portal.cohort.slug === "1.0" ? "/1.0" : `/cohorts/${portal.cohort.slug}`;

  if (!portal.released) {
    return (
      <PageShell>
        <section className="py-12">
          <Link
            href={backHref}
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
              Certificate retrieval for {portal.cohort.title} opens once the
              scheduled release window begins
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
        backHref={backHref}
        backLabel={`Back to ${portal.cohort.title}`}
      />
    </PageShell>
  );
}
