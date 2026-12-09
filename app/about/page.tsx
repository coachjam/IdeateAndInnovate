import type { Metadata } from "next";
import { ArrowRight, Compass, ExternalLink, Handshake, Lightbulb, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { getSiteSettings } from "@modules/content/service";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `About I&I — ${SITE_NAME}`,
  description:
    "Learn about IDEATE & INNOVATE — our mission, youth innovation approach, and relationship with Aurelith.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const settings = await getSiteSettings();
  const aurelithWebsiteUrl = normalizeExternalUrl(settings.aurelithWebsiteUrl);

  return (
    <PageShell>
      <article className="py-6 sm:py-14">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          About Ideate &amp; Innovate
        </div>
        <h1 className="ii-heading font-display mt-2.5 text-2xl font-semibold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">
          Learn. Build. Innovate.
        </h1>
        <p className="ii-text-muted mt-3 max-w-2xl text-sm leading-7 sm:mt-5 sm:text-base">
          {settings.aboutShortText ||
            "IDEATE & INNOVATE (I&I) is an initiative organised by Aurelith dedicated to helping secondary-school students and young creatives explore technology, strengthen creative thinking, and build real-world projects."}
        </p>

        <div className="mt-7 grid gap-5 sm:mt-10 sm:grid-cols-2">
          <div className="glass rounded-3xl p-5 sm:p-8">
            <Lightbulb className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-3.5 text-xl font-semibold sm:mt-4 sm:text-2xl">
              Our mission
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Many talented students hear about technology long before they get structured mentorship to apply it. I&amp;I bridges that gap with curated cohorts where young minds collaborate, learn from practicing mentors, and practice turning ideas into tangible digital products.
            </p>
          </div>

          <div className="glass rounded-3xl p-6 sm:p-8">
            <Sparkles className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-4 text-2xl font-semibold">
              Organised by Aurelith
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              I&amp;I is operated by Aurelith — grounding bold youth experimentation in enduring craftsmanship. Cohorts run on a clear lifecycle from registration and attendance through project showcases and verified certificates.
            </p>
            <div className="mt-4 flex flex-wrap gap-4">
              <Link
                href="/aurelith"
                className="ii-text-accent inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <span>Read about Aurelith</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {aurelithWebsiteUrl && (
                <a
                  href={aurelithWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ii-text-accent inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
                >
                  <span>Visit Aurelith</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>

        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <h2 className="ii-heading font-display text-2xl font-semibold">
            How every cohort works
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            <div>
              <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.16em]">
                1. Cohort Discovery
              </div>
              <p className="ii-text-muted mt-2 text-sm leading-6">
                Browse upcoming and active editions, inspect objectives, eligibility, and delivery mode in the local cohort timezone.
              </p>
            </div>
            <div>
              <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.16em]">
                2. Guided Learning
              </div>
              <p className="ii-text-muted mt-2 text-sm leading-6">
                Engage with speakers, hosts, and mentors, verify session attendance, and generate your cohort participant DP.
              </p>
            </div>
            <div>
              <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.16em]">
                3. Proof &amp; Progression
              </div>
              <p className="ii-text-muted mt-2 text-sm leading-6">
                Eligible participants receive verifiable cohort certificates upon release and learn about external ecosystem opportunities.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/cohorts"
            className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Explore cohorts</span>
          </Link>
          <Link
            href="/community"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Aurelian Community</span>
          </Link>
          <Link
            href="/partner"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
          >
            <Handshake className="h-4 w-4" aria-hidden="true" />
            <span>Partner with us</span>
          </Link>
        </div>
      </article>
    </PageShell>
  );
}
