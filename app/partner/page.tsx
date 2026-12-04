import type { Metadata } from "next";
import { PageShell } from "@/components/programs/SiteHeader";
import PartnerForm from "@/pages/Partner";
import { SITE_NAME, STATIC_PAGES } from "@server/seo";

const meta = STATIC_PAGES["/partner"];

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: "/partner" },
  openGraph: {
    type: "website",
    title: meta.title,
    description: meta.description,
    url: "/partner",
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

export default function PartnerPage() {
  return (
    <PageShell>
      <section className="mx-auto max-w-2xl py-10 sm:py-14">
        <h1 className="ii-heading font-display text-4xl font-semibold tracking-tight">
          Partner with us
        </h1>
        <p className="ii-text-muted mt-3">
          Interested in speaking, running a training session, sponsoring an event, or collaborating with IDEATE &amp; INNOVATE? Send your proposal.
        </p>
        <PartnerForm />
      </section>
    </PageShell>
  );
}
