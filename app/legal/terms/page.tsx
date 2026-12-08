import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Terms of Use — ${SITE_NAME}`,
  description:
    "Terms governing participation in IDEATE & INNOVATE cohorts, certificates, media usage, and partnerships organised by Aurelith.",
  alternates: { canonical: "/legal/terms" },
};

export default function TermsOfUsePage() {
  return (
    <PageShell>
      <article className="py-10 sm:py-14">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          Legal
        </div>
        <h1 className="ii-heading font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          Terms of Use
        </h1>
        <p className="ii-text-muted mt-4 max-w-2xl text-sm leading-7">
          By registering for a cohort, using participant services, submitting a partnership request, or browsing <strong className="ii-text">IDEATE &amp; INNOVATE</strong> (organised by <strong className="ii-text">Aurelith</strong>), you agree to the guidelines below.
        </p>

        <div className="mt-8 max-w-3xl space-y-6">
          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              1. Cohort participation &amp; conduct
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Participants, speakers, mentors, and partners are expected to uphold respectful, constructive conduct across live sessions and official channels. Attendance verification codes are for genuine individual participation and must not be falsified or shared across unverified accounts.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              2. Certificates &amp; verification
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Certificates are issued according to each cohort&apos;s published eligibility rules and release schedule. Misrepresentation, alteration, or unauthorized duplication of verification links or certificate identifiers may result in revocation.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              3. Ecosystem separation
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Participation in an I&amp;I cohort does not grant automatic membership in the external Aurelian Community. Independent screening criteria apply outside this platform.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              4. Questions
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              For questions regarding partnerships, attributions, or these terms, please reach us through{" "}
              <Link href="/contact" className="ii-text-accent underline">
                Contact
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </PageShell>
  );
}
