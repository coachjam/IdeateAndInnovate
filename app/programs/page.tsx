import type { Metadata } from "next";
import { PageShell } from "@/components/programs/SiteHeader";
import Programs from "@/pages/Programs";
import { getPublicProgramsListData } from "@server/data/public";
import { SITE_NAME, STATIC_PAGES } from "@server/seo";

export const dynamic = "force-dynamic";

const meta = STATIC_PAGES["/programs"];

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: "/programs" },
  openGraph: {
    type: "website",
    title: meta.title,
    description: meta.description,
    url: "/programs",
    siteName: SITE_NAME,
    images: [{ url: "/preview.png" }],
  },
  twitter: {
    card: "summary_large_image",
    title: meta.title,
    description: meta.description,
    images: ["/preview.png"],
  },
};

export default async function ProgramsPage() {
  const { programs, featuredProgram } = await getPublicProgramsListData();

  return (
    <PageShell>
      <Programs initialPrograms={programs} initialFeatured={featuredProgram} />
    </PageShell>
  );
}
