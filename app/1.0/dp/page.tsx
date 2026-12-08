import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicDpState } from "@modules/media/service";
import { CohortDpStudioView } from "@/components/public/CohortDpStudioView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const state = await getPublicDpState("1.0");
  if (!state) {
    return {
      title: `Display Picture Studio — Ideate & Innovate 1.0 — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
    };
  }
  return {
    title: `Display Picture Studio — ${state.cohort.title} — ${SITE_NAME}`,
    description: `Generate your official branded display picture for ${state.cohort.title}.`,
    alternates: { canonical: "/1.0/dp" },
  };
}

export default async function CohortOnePointZeroDpPage() {
  const state = await getPublicDpState("1.0");
  if (!state) {
    notFound();
  }

  return (
    <PageShell>
      <CohortDpStudioView
        initialState={state}
        backHref="/1.0"
        backLabel={`Back to ${state.cohort.title}`}
      />
    </PageShell>
  );
}
