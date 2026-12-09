import type { Metadata } from "next";
import Link from "next/link";
import { listSiteFaqs } from "@modules/content/service";
import { FaqAccordion } from "@/components/public/FaqAccordion";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `FAQs — ${SITE_NAME}`,
  description:
    "Frequently asked questions about IDEATE & INNOVATE cohorts, attendance, certificates, partnerships, and Aurelith.",
  alternates: { canonical: "/faqs" },
};

export default async function FaqsPage() {
  const faqs = await listSiteFaqs(true);

  return (
    <PageShell>
      <section className="py-6 sm:py-14">
        <div className="max-w-2xl">
          <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
            Help &amp; Clarity
          </div>
          <h1 className="ii-heading font-display mt-2.5 text-2xl font-semibold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">
            Frequently Asked Questions
          </h1>
          <p className="ii-text-muted mt-3 text-sm leading-7 sm:mt-4 sm:text-base">
            Answers about joining cohorts, eligibility, attendance verification, certificates, partnerships, and the Aurelian Community.
          </p>
        </div>

        <div className="mt-8 max-w-3xl">
          {faqs.length > 0 ? (
            <FaqAccordion items={faqs} showCategory />
          ) : (
            <div className="glass rounded-3xl p-8 text-sm ii-text-muted">
              No FAQs are published right now. Please reach out via{" "}
              <Link href="/contact" className="ii-text-accent underline">
                Contact
              </Link>{" "}
              with any question.
            </div>
          )}
        </div>

        <div className="glass mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="ii-heading font-display text-lg font-semibold">
              Still have a question?
            </h2>
            <p className="ii-text-muted mt-1 text-sm">
              Reach out directly to our support team for guidance.
            </p>
          </div>
          <Link
            href="/contact"
            className="ii-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            Contact support
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
