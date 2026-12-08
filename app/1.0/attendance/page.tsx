import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCohortAttendanceState } from "@modules/attendance/service";
import { CohortAttendanceView } from "@/components/public/CohortAttendanceView";
import { PageShell } from "@/components/programs/SiteHeader";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const state = await getPublicCohortAttendanceState({ slug: "1.0" });
  if (!state) {
    return {
      title: `Attendance — Ideate & Innovate 1.0 — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
    };
  }
  return {
    title: `Attendance — ${state.cohort.title} — ${SITE_NAME}`,
    description: `Self-service session attendance check-in for ${state.cohort.title}.`,
    alternates: { canonical: "/1.0/attendance" },
  };
}

export default async function CohortOnePointZeroAttendancePage() {
  const state = await getPublicCohortAttendanceState({ slug: "1.0" });
  if (!state) {
    notFound();
  }

  return (
    <PageShell>
      <CohortAttendanceView
        initialState={state}
        backHref="/1.0"
        backLabel={`Back to ${state.cohort.title}`}
      />
    </PageShell>
  );
}
