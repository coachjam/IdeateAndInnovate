import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@modules/content/service";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Privacy Policy — ${SITE_NAME}`,
  description:
    "How IDEATE & INNOVATE and Aurelith collect, use, store, and protect participant, speaker, and partner information.",
  alternates: { canonical: "/legal/privacy" },
};

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings();

  return (
    <PageShell>
      <article className="py-10 sm:py-14">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          Legal
        </div>
        <h1 className="ii-heading font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          Privacy Policy
        </h1>
        <p className="ii-text-muted mt-4 max-w-2xl text-sm leading-7">
          This Privacy Policy explains how <strong className="ii-text">IDEATE &amp; INNOVATE</strong> (organised by <strong className="ii-text">Aurelith</strong>) handles information collected through cohorts, registrations, attendance check-ins, certificate verification, partnerships, and contact inquiries.
        </p>

        <div className="mt-8 max-w-3xl space-y-6">
          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              1. Information we collect
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Depending on how you interact with I&amp;I, we collect details you submit directly — including participant names, email addresses, WhatsApp contact numbers, school or institutional affiliation, class or skill level, country, partnership inquiries, and optional cohort media assets such as DP uploads.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              2. How we use information
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              We use submitted information strictly to review cohort registrations, deliver cohort onboarding communications and reminders, record verified session attendance, issue and verify authentic cohort certificates, evaluate organisation partnerships, and respond to support inquiries.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              3. Access controls &amp; data protection
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Administrative access is protected by role-based permissions and security audit logging. Sensitive participant records are never published publicly, and IP addresses used for rate-limiting or security telemetry are stored only as cryptographic hashes where required.
            </p>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="ii-heading font-display text-xl font-semibold">
              4. Contact &amp; data requests
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              To request correction or removal of submitted personal details, contact us via our{" "}
              <Link href="/contact" className="ii-text-accent underline">
                Contact page
              </Link>
              {settings.supportEmail ? (
                <>
                  {" "}
                  or email{" "}
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="ii-text-accent underline"
                  >
                    {settings.supportEmail}
                  </a>
                </>
              ) : null}
              .
            </p>
          </section>
        </div>
      </article>
    </PageShell>
  );
}
