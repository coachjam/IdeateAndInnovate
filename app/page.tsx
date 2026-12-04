import type { Metadata } from "next";
import { ArrowRight, ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";
import { ProgramCard } from "@/components/programs/ProgramCard";
import { ShareSiteButton } from "@/components/programs/ShareSiteButton";
import { PageShell } from "@/components/programs/SiteHeader";
import { getPublicHomeData } from "@server/data/public";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${SITE_NAME} — AI for Students`,
  description: DEFAULT_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    title: `${SITE_NAME} — AI for Students`,
    description: DEFAULT_DESCRIPTION,
    url: "/",
    siteName: SITE_NAME,
    images: [{ url: "/preview.png", width: 1200, height: 630, alt: `${SITE_NAME} — AI for Students` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — AI for Students`,
    description: DEFAULT_DESCRIPTION,
    images: ["/preview.png"],
  },
};

const DEFAULT_SUB =
  "A free initiative by Coach Jam Digital Solutions, under the ambition of JAM TO THE WORLD — webinars, workshops and courses for students and young creatives, all in one place.";

export default async function HomePage() {
  const { settings, programs, communityLinks } = await getPublicHomeData();

  const time = (d: Date | string | null) =>
    d ? new Date(d).getTime() : Number.MAX_SAFE_INTEGER;
  const upcoming = programs
    .filter(p => p.status !== "COMPLETED")
    .sort((a, b) => time(a.startAt) - time(b.startAt));
  const featured = settings.featuredProgram ?? upcoming[0] ?? null;
  const anyOpen = programs.some(p => p.registrationOpen);

  return (
    <PageShell>
      <section className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center py-14 text-center">
        <div className="ii-pill-badge mb-5 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium">
          <Sparkles className="ii-text-accent h-3.5 w-3.5" /> Learn. Create. Build.
        </div>
        {settings.heroHeadline ? (
          <h1 className="ii-heading font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            {settings.heroHeadline}
          </h1>
        ) : (
          <h1 className="ii-text font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Your next move
            <br />
            <span className="text-gradient">starts with AI.</span>
          </h1>
        )}
        <p className="ii-text-muted mt-6 max-w-xl text-base leading-7">
          {settings.heroSubheadline || DEFAULT_SUB}
        </p>
        <div className="mt-8 flex flex-col items-center gap-4">
          <Link
            href="/programs"
            className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-7 py-3.5 font-semibold active:scale-[.98]"
          >
            Explore Programs <ArrowRight className="h-4 w-4" />
          </Link>
          <ShareSiteButton />
        </div>
      </section>

      <section id="programs" className="py-10">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <h2 className="ii-heading font-display text-3xl font-semibold tracking-tight">
            Featured program
          </h2>
          <Link href="/programs" className="ii-text-accent text-sm font-medium hover:underline">
            View all programs →
          </Link>
        </div>
        {!anyOpen && (
          <p role="status" className="ii-pill-badge mt-5 rounded-xl px-4 py-3 text-sm">
            Registration is currently unavailable — no programs are open right now.
          </p>
        )}
        {featured ? (
          <div className="mt-6 max-w-md">
            <ProgramCard program={featured} />
          </div>
        ) : (
          <p className="ii-text-subtle mt-5">No programs to show yet — check back soon.</p>
        )}
      </section>

      {communityLinks.length > 0 && (
        <section className="py-10">
          <div className="glass rounded-3xl p-6 sm:p-8">
            <h2 className="ii-heading font-display text-2xl font-semibold">Join the community</h2>
            <p className="ii-text-muted mt-2 max-w-xl">
              Announcements, reminders and conversations with other students and young creatives.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {communityLinks.map(l => (
                <a
                  key={l.key}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
                >
                  {l.label} <ExternalLink className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="py-10">
        <div className="glass flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="ii-heading font-display text-2xl font-semibold">
              Partner with NEXT MIND
            </h2>
            <p className="ii-text-muted mt-2 max-w-md">
              Speak, train, sponsor or build with us.
            </p>
          </div>
          <Link
            href="/partner"
            className="ii-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold"
          >
            Become a partner
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
