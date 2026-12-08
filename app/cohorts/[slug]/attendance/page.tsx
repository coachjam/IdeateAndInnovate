import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortAttendanceState } from "@modules/attendance/service";
import { CohortAttendanceView } from "@/components/public/CohortAttendanceView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const state = await getPublicCohortAttendanceState({ slug });
  if (!state) {
    return {
      title: `Attendance not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }
  const canonical =
    state.cohort.slug === "1.0"
      ? "/1.0/attendance"
      : `/cohorts/${state.cohort.slug}/attendance`;

  return {
    title: `Attendance — ${state.cohort.title} — ${SITE_NAME}`,
    description: `Self-service session attendance check-in for ${state.cohort.title}.`,
    alternates: { canonical },
  };
}

export default async function CohortAttendancePage({ params }: Props) {
  const { slug } = await params;
  const state = await getPublicCohortAttendanceState({ slug });
  if (!state) {
    notFound();
  }

  const backHref =
    state.cohort.slug === "1.0" ? "/1.0" : `/cohorts/${state.cohort.slug}`;

  return (
    <PageShell>
      <CohortAttendanceView
        initialState={state}
        backHref={backHref}
        backLabel={`Back to ${state.cohort.title}`}
      />
    </PageShell>
  );
}
