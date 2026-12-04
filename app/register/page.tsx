import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/programs/SiteHeader";
import Register from "@/pages/Register";
import { getRegisterPageData } from "@server/data/public";
import { SITE_NAME, STATIC_PAGES } from "@server/seo";

export const dynamic = "force-dynamic";

const meta = STATIC_PAGES["/register"];

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  robots: { index: false, follow: false },
  alternates: { canonical: "/register" },
  openGraph: {
    type: "website",
    title: meta.title,
    description: meta.description,
    url: "/register",
    siteName: SITE_NAME,
    images: [{ url: "/preview.png" }],
  },
};

export default async function RegisterPage() {
  const { programs, countries, defaultLevels } = await getRegisterPageData();

  return (
    <PageShell hideSelectionBar>
      <Suspense fallback={<div className="py-20 text-center text-sm ii-text-muted">Loading registration…</div>}>
        <Register
          initialPrograms={programs}
          initialCountries={countries}
          initialDefaultLevels={defaultLevels}
        />
      </Suspense>
    </PageShell>
  );
}
