import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortRegistrationForm } from "@modules/registrations/service";
import { DynamicRegistrationForm } from "@/components/public/DynamicRegistrationForm";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const payload = await getPublicCohortRegistrationForm("1.0");
  if (!payload) {
    return {
      title: `Register — Ideate & Innovate 1.0 — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
    };
  }
  return {
    title: `Register — ${payload.cohort.title} — ${SITE_NAME}`,
    description: payload.cohort.summary || DEFAULT_DESCRIPTION,
    alternates: { canonical: "/1.0/register" },
  };
}

export default async function CohortOnePointZeroRegisterPage() {
  const payload = await getPublicCohortRegistrationForm("1.0");
  if (!payload) {
    notFound();
  }

  return (
    <PageShell>
      <DynamicRegistrationForm
        formPayload={payload}
        backHref="/1.0"
        backLabel={`Back to ${payload.cohort.title}`}
      />
    </PageShell>
  );
}
