import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortRegistrationForm } from "@modules/registrations/service";
import { DynamicRegistrationForm } from "@/components/public/DynamicRegistrationForm";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const payload = await getPublicCohortRegistrationForm(slug);
  if (!payload) {
    return {
      title: `Registration not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }
  const canonical =
    payload.cohort.slug === "1.0"
      ? "/1.0/register"
      : `/cohorts/${payload.cohort.slug}/register`;

  return {
    title: `Register — ${payload.cohort.title} — ${SITE_NAME}`,
    description:
      payload.cohort.summary ||
      `Register for ${payload.cohort.title} on ${SITE_NAME}.`,
    alternates: { canonical },
  };
}

export default async function CohortRegisterPage({ params }: Props) {
  const { slug } = await params;
  const payload = await getPublicCohortRegistrationForm(slug);
  if (!payload) {
    notFound();
  }

  return (
    <PageShell>
      <DynamicRegistrationForm
        formPayload={payload}
        backHref={
          payload.cohort.slug === "1.0" ? "/1.0" : `/cohorts/${payload.cohort.slug}`
        }
        backLabel={`Back to ${payload.cohort.title}`}
      />
    </PageShell>
  );
}
