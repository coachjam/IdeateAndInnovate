import type { Metadata } from "next";
import { Compass, ExternalLink, Info, ShieldAlert, Users } from "lucide-react";
import Link from "next/link";
import { getSiteSettings } from "@modules/content/service";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Aurelian Community — ${SITE_NAME}`,
  description:
    "Learn how the external Aurelian Community connects youth builders beyond I&I cohorts, including independent screening criteria.",
  alternates: { canonical: "/community" },
};

export default async function CommunityPage() {
  const settings = await getSiteSettings();
  const communityUrl = normalizeExternalUrl(settings.aurelianCommunityUrl);

  return (
    <PageShell>
      <article className="py-6 sm:py-14">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          Ecosystem Community
        </div>
        <h1 className="ii-heading font-display mt-2.5 text-2xl font-semibold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">
          The Aurelian Community
        </h1>
        <p className="ii-text-muted mt-3 max-w-2xl text-sm leading-7 sm:mt-5 sm:text-base">
          Beyond individual IDEATE &amp; INNOVATE cohorts, the Aurelian Community brings together vetted young builders, designers, and problem-solvers within the wider Aurelith ecosystem.
        </p>

        <div className="mt-7 grid gap-5 sm:mt-10 sm:grid-cols-2">
          <div className="glass rounded-3xl p-5 sm:p-8">
            <Users className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-3.5 text-xl font-semibold sm:mt-4 sm:text-2xl">
              What happens inside
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Members collaborate on multidisciplinary experiments, share feedback loops, attend peer reviews, and continue sharpening their technical and creative skills long after a cohort ends.
            </p>
          </div>

          <div className="glass rounded-3xl p-6 sm:p-8">
            <ShieldAlert className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-4 text-2xl font-semibold">
              Separate admission &amp; screening
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Joining an IDEATE &amp; INNOVATE cohort or completing a cohort does <strong className="ii-text">not</strong> guarantee automatic admission into the Aurelian Community. Community admission operates externally with its own dedicated application and screening process.
            </p>
          </div>
        </div>

        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Info className="ii-text-accent h-5 w-5" aria-hidden="true" />
            <h2 className="ii-heading font-display text-2xl font-semibold">
              Apply or learn more externally
            </h2>
          </div>

          {communityUrl ? (
            <>
              <p className="ii-text-muted mt-2 max-w-xl text-sm leading-6">
                Proceed to the official external Aurelian Community portal to view current onboarding guidelines and submit a screening application.
              </p>
              <div className="mt-5">
                <a
                  href={communityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
                >
                  <span>Join Aurelian Community</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </>
          ) : (
            <p className="ii-text-muted mt-2 max-w-xl text-sm leading-6">
              The external Aurelian Community link has not yet been published in Site Content settings. Meanwhile, you can explore open cohorts on{" "}
              <Link href="/cohorts" className="ii-text-accent underline">
                Cohorts
              </Link>{" "}
              or reach out via{" "}
              <Link href="/contact" className="ii-text-accent underline">
                Contact
              </Link>
              .
            </p>
          )}
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/cohorts"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Explore Cohorts</span>
          </Link>
          <Link
            href="/aurelith"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <span>About Aurelith</span>
          </Link>
        </div>
      </article>
    </PageShell>
  );
}
