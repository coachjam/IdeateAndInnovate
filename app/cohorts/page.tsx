import type { Metadata } from "next";
import { listPublicCohorts } from "@modules/cohorts/service";
import { PageShell } from "@/components/programs/SiteHeader";
import CohortsDirectory from "@/pages/CohortsDirectory";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Cohorts — ${SITE_NAME}`,
  description:
    "Explore active, upcoming, and completed IDEATE & INNOVATE cohorts organised by Aurelith.",
  alternates: { canonical: "/cohorts" },
};

export default async function CohortsPage() {
  const cohorts = await listPublicCohorts();
  return (
    <PageShell>
      <CohortsDirectory cohorts={cohorts} />
    </PageShell>
  );
}
