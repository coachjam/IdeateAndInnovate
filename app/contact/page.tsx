import type { Metadata } from "next";
import { PageShell } from "@/components/programs/SiteHeader";
import ContactForm from "@/pages/Contact";
import { SITE_NAME, STATIC_PAGES } from "@server/seo";

const meta = STATIC_PAGES["/contact"];

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: "/contact" },
  openGraph: {
    type: "website",
    title: meta.title,
    description: meta.description,
    url: "/contact",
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

export default function ContactPage() {
  return (
    <PageShell>
      <section className="mx-auto max-w-2xl py-6 sm:py-14">
        <h1 className="ii-heading font-display text-2xl font-semibold tracking-tight sm:text-4xl">
          Contact us
        </h1>
        <p className="ii-text-muted mt-2.5 text-sm leading-relaxed sm:mt-3 sm:text-base">
          Questions about upcoming webinars, community updates, or anything else? Write to us.
        </p>
        <ContactForm />
      </section>
    </PageShell>
  );
}
