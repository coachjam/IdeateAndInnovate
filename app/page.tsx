import type { Metadata } from "next";
import {
  ArrowRight,
  Compass,
  ExternalLink,
  Handshake,
  HelpCircle,
  Lightbulb,
  Rocket,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { listPublicCohorts } from "@modules/cohorts/service";
import { getSiteSettings, listSiteFaqs } from "@modules/content/service";
import { listPublishedPeopleHighlight } from "@modules/people/service";
import { CohortCard } from "@/components/public/CohortCard";
import { FaqAccordion } from "@/components/public/FaqAccordion";
import { ShareSiteButton } from "@/components/programs/ShareSiteButton";
import { PageShell } from "@/components/programs/SiteHeader";
import { getPublicHomeData } from "@server/data/public";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";
import { normalizeExternalUrl } from "@src/shared/validation/url";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: SITE_NAME,
  description: DEFAULT_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    url: "/",
    siteName: SITE_NAME,
    images: [
      {
        url: "/preview.png",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — Organised by Aurelith`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    images: ["/preview.png"],
  },
};

const VALUE_PILLARS = [
  {
    title: "Imagine",
    icon: Lightbulb,
    copy: "Frame meaningful problems around curiosity, critical observation, and real needs in your school and community.",
  },
  {
    title: "Create",
    icon: Wrench,
    copy: "Turn early ideas into working digital, creative, and AI-enabled prototypes through guided hands-on workshops.",
  },
  {
    title: "Innovate",
    icon: Rocket,
    copy: "Test solutions with mentors, refine craft with peers, and develop confidence to ship work that lasts.",
  },
] as const;

const APPROACH_STEPS = [
  {
    step: "01",
    title: "Discover",
    copy: "Join an active or upcoming cohort aligned with your curiosity and current skill level.",
  },
  {
    step: "02",
    title: "Participate",
    copy: "Attend live guided sessions, verify attendance, and collaborate alongside speakers and mentors.",
  },
  {
    step: "03",
    title: "Experiment",
    copy: "Build real artifacts, iterate on mentor feedback, and share progress with fellow young builders.",
  },
  {
    step: "04",
    title: "Grow",
    copy: "Earn verified completion recognition and discover further ecosystems like Aurelian Community.",
  },
] as const;

const AUDIENCE_SEGMENTS = [
  {
    title: "Secondary-School Students",
    copy: "Curious learners building practical digital, technical, and problem-solving literacy early.",
  },
  {
    title: "Young Creatives & Builders",
    copy: "Emerging designers, storytellers, and developers seeking structured cohort momentum.",
  },
  {
    title: "Mentors & Speakers",
    copy: "Practitioners who share real-world craft, guidance, and honest engineering perspectives.",
  },
  {
    title: "Schools & Partners",
    copy: "Organisations, sponsors, and affiliates supporting accessible youth innovation initiatives.",
  },
] as const;

export default async function HomePage() {
  const [siteSettings, cohorts, faqs, faces, legacyHome] = await Promise.all([
    getSiteSettings(),
    listPublicCohorts(),
    listSiteFaqs(true),
    listPublishedPeopleHighlight(3),
    getPublicHomeData().catch(() => ({ communityLinks: [] as { key: string; label: string; url: string }[] })),
  ]);

  const featuredCard =
    (siteSettings.featuredCohortId
      ? cohorts.find(c => c.cohort.id === siteSettings.featuredCohortId)
      : undefined) ??
    cohorts[0] ??
    null;

  const secondaryCohorts = cohorts
    .filter(c => !featuredCard || c.cohort.id !== featuredCard.cohort.id)
    .slice(0, 3);

  const previewFaqs = faqs.slice(0, 4);
  const aurelithWebsiteUrl = normalizeExternalUrl(siteSettings.aurelithWebsiteUrl);
  const aurelianCommunityUrl = normalizeExternalUrl(siteSettings.aurelianCommunityUrl);
  const communityLinks = (legacyHome.communityLinks ?? [])
    .map(item => ({ ...item, url: normalizeExternalUrl(item.url) }))
    .filter((item): item is { key: string; label: string; url: string } => Boolean(item.url));

  return (
    <PageShell>
      {/* Hero Section */}
      <section className="mx-auto flex min-h-[56vh] max-w-3xl flex-col items-center justify-center py-8 text-center sm:min-h-[68vh] sm:py-14">
        <h1 className="ii-heading font-display text-3xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
          {siteSettings.heroHeadline || "Learn. Build. Innovate."}
        </h1>
        <p className="ii-text-muted mt-4 max-w-2xl text-sm leading-relaxed sm:mt-6 sm:text-base sm:leading-7">
          {siteSettings.heroSubheadline ||
            "IDEATE & INNOVATE — organised by Aurelith. A youth innovation and learning platform helping secondary-school students and young creatives learn technology, build projects, and ship real ideas."}
        </p>
        <div className="mt-6 flex w-full flex-col items-stretch justify-center gap-3 sm:mt-8 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            href="/cohorts"
            className="ii-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-semibold active:scale-[.98] sm:px-7 sm:py-3.5 sm:text-sm"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Explore Cohorts</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/partner"
            className="ii-btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-semibold sm:py-3.5 sm:text-sm"
          >
            <Handshake className="h-4 w-4" aria-hidden="true" />
            <span>Partner With Us</span>
          </Link>
        </div>
        <div className="mt-4">
          <ShareSiteButton />
        </div>
      </section>

      {/* About I&I Overview */}
      <section className="py-7 sm:py-10">
        <div className="glass rounded-3xl p-5 sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
                About Ideate &amp; Innovate · Organised by Aurelith
              </div>
              <h2 className="ii-heading font-display mt-2.5 text-xl font-semibold sm:mt-3 sm:text-3xl">
                Built to bridge curiosity and real-world creation.
              </h2>
              <p className="ii-text-muted mt-2.5 text-xs leading-6 sm:mt-3 sm:text-sm sm:leading-7">
                {siteSettings.aboutShortText ||
                  "IDEATE & INNOVATE brings secondary-school students and young creatives together across structured learning cohorts, mentorship sessions, and builder workshops powered by Aurelith."}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5 sm:gap-3">
              <Link
                href="/about"
                className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:px-5 sm:py-3 sm:text-sm"
              >
                <span>About I&amp;I</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/aurelith"
                className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:px-5 sm:py-3 sm:text-sm"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>About Aurelith</span>
              </Link>
              {aurelithWebsiteUrl && (
                <a
                  href={aurelithWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:px-5 sm:py-3 sm:text-sm"
                >
                  <span>Visit Aurelith</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars: Imagine · Create · Innovate */}
      <section className="py-7 sm:py-10">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          Core Pillars
        </div>
        <h2 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Imagine · Create · Innovate
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          {VALUE_PILLARS.map(pillar => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="glass rounded-3xl p-6">
                <div className="ii-surface-subtle ii-border inline-flex h-11 w-11 items-center justify-center rounded-xl border">
                  <Icon className="ii-text-accent h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="ii-heading font-display mt-4 text-xl font-semibold">
                  {pillar.title}
                </h3>
                <p className="ii-text-muted mt-2 text-sm leading-6">{pillar.copy}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Explore Cohorts */}
      <section id="cohorts" className="py-7 sm:py-10">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
              Cohorts
            </div>
            <h2 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {featuredCard ? "Featured cohort" : "Explore cohorts"}
            </h2>
          </div>
          <Link
            href="/cohorts"
            className="ii-text-accent inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
          >
            <span>View all cohorts</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {featuredCard ? (
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <CohortCard item={featuredCard} />
            {secondaryCohorts.map(item => (
              <CohortCard key={item.cohort.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="glass mt-6 rounded-3xl p-6 text-sm ii-text-muted sm:p-8">
            No public cohorts are published yet — check back soon or{" "}
            <Link href="/contact" className="ii-text-accent underline">
              contact the team
            </Link>
            .
          </div>
        )}
      </section>

      {/* Who I&I Is For */}
      <section className="py-7 sm:py-10">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          Community &amp; Audience
        </div>
        <h2 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Who I&amp;I is built for
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCE_SEGMENTS.map(item => (
            <div key={item.title} className="glass rounded-2xl p-5">
              <h3 className="ii-heading font-display text-base font-semibold">
                {item.title}
              </h3>
              <p className="ii-text-muted mt-2 text-xs leading-6">{item.copy}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Approach Timeline */}
      <section className="py-7 sm:py-10">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          How It Works
        </div>
        <h2 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Discover → Participate → Experiment → Grow
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {APPROACH_STEPS.map(item => (
            <div key={item.step} className="glass rounded-2xl p-5">
              <div className="ii-text-accent text-xs font-semibold tracking-[.18em]">
                {item.step}
              </div>
              <h3 className="ii-heading font-display mt-2 text-lg font-semibold">
                {item.title}
              </h3>
              <p className="ii-text-muted mt-2 text-xs leading-6">{item.copy}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Faces & Community Highlights */}
      {(faces.length > 0 || communityLinks.length > 0 || aurelianCommunityUrl) && (
        <section className="py-10">
          <div className="glass rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="ii-text-accent h-4 w-4" aria-hidden="true" />
                  <span className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
                    Faces &amp; Community
                  </span>
                </div>
                <h2 className="ii-heading font-display mt-2 text-2xl font-semibold">
                  People &amp; ecosystem highlights
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/community"
                  className="ii-text-accent inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
                >
                  <span>Explore Aurelian Community</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {aurelianCommunityUrl && (
                  <a
                    href={aurelianCommunityUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <span>Join Aurelian Community</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {faces.length > 0 && (
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                {faces.map(person => (
                  <div
                    key={person.id}
                    className="ii-surface-subtle ii-border rounded-2xl border p-4"
                  >
                    <div className="ii-heading font-display text-sm font-semibold">
                      {person.fullName}
                    </div>
                    {person.roleDesignation && (
                      <div className="ii-text-accent mt-1 text-xs">
                        {person.roleDesignation}
                      </div>
                    )}
                    {person.bio && (
                      <p className="ii-text-muted mt-2 line-clamp-3 text-xs leading-5">
                        {person.bio}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {communityLinks.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-3">
                {communityLinks.map(linkItem => (
                  <a
                    key={linkItem.key}
                    href={linkItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
                  >
                    <span>{linkItem.label}</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* FAQs Preview */}
      {previewFaqs.length > 0 && (
        <section className="py-10">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="ii-text-accent h-4 w-4" aria-hidden="true" />
                <span className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
                  Questions
                </span>
              </div>
              <h2 className="ii-heading font-display mt-2 text-3xl font-semibold tracking-tight">
                Frequently asked questions
              </h2>
            </div>
            <Link
              href="/faqs"
              className="ii-text-accent inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
            >
              <span>All FAQs</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-6">
            <FaqAccordion items={previewFaqs} />
          </div>
        </section>
      )}

      {/* Final CTA */}
      <section className="py-10">
        <div className="glass flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="ii-heading font-display text-2xl font-semibold">
              Partner with IDEATE &amp; INNOVATE
            </h2>
            <p className="ii-text-muted mt-2 max-w-md text-sm leading-6">
              Speak, mentor, sponsor, or affiliate your organisation with an upcoming cohort.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/partner"
              className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              <Handshake className="h-4 w-4" aria-hidden="true" />
              <span>Become a partner</span>
            </Link>
            <Link
              href="/contact"
              className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              <span>Contact us</span>
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
