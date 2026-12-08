import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicDpState } from "@modules/media/service";
import { CohortDpStudioView } from "@/components/public/CohortDpStudioView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const state = await getPublicDpState(slug);
  if (!state) {
    return {
      title: `DP Studio not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }
  const canonical =
    state.cohort.slug === "1.0"
      ? "/1.0/dp"
      : `/cohorts/${state.cohort.slug}/dp`;

  return {
    title: `Display Picture Studio — ${state.cohort.title} — ${SITE_NAME}`,
    description: `Generate your official branded display picture for ${state.cohort.title}.`,
    alternates: { canonical },
  };
}

export default async function CohortDpPage({ params }: Props) {
  const { slug } = await params;
  const state = await getPublicDpState(slug);
  if (!state) {
    notFound();
  }

  const backHref =
    state.cohort.slug === "1.0" ? "/1.0" : `/cohorts/${state.cohort.slug}`;

  return (
    <PageShell>
      <CohortDpStudioView
        initialState={state}
        backHref={backHref}
        backLabel={`Back to ${state.cohort.title}`}
      />
    </PageShell>
  );
}
