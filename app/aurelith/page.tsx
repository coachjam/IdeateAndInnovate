import type { Metadata } from "next";
import { ArrowRight, ExternalLink, Layers, Sparkles } from "lucide-react";
import Link from "next/link";
import { getSiteSettings } from "@modules/content/service";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Organised by Aurelith — ${SITE_NAME}`,
  description:
    "Discover Aurelith — the organising company behind IDEATE & INNOVATE. Built from Aure/Aureus (gold) and Lith (stone).",
  alternates: { canonical: "/aurelith" },
};

export default async function AurelithPage() {
  const settings = await getSiteSettings();
  const officialAurelithUrl = normalizeExternalUrl(settings.aurelithWebsiteUrl);
  const socialLinks = (settings.aurelithSocialLinks ?? [])
    .map(link => ({
      label: link.label,
      url: normalizeExternalUrl(link.url),
    }))
    .filter((link): link is { label: string; url: string } => Boolean(link.url));

  return (
    <PageShell>
      <article className="py-6 sm:py-14">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          Organising Entity
        </div>
        <h1 className="ii-heading font-display mt-2.5 text-2xl font-semibold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">
          Organised by Aurelith
        </h1>
        <p className="ii-text-muted mt-3 max-w-2xl text-sm leading-7 sm:mt-5 sm:text-base">
          IDEATE &amp; INNOVATE is conceived, structured, and operated by Aurelith — a learning and technology ecosystem committed to cultivating durable excellence in young builders.
        </p>

        <div className="mt-7 grid gap-5 sm:mt-10 sm:grid-cols-2">
          <div className="glass rounded-3xl p-5 sm:p-8">
            <Sparkles className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-3.5 text-xl font-semibold sm:mt-4 sm:text-2xl">
              The meaning behind the name
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              <strong className="ii-text">Aurelith</strong> blends two roots: <em className="ii-text">Aure / Aureus</em> (gold — excellence, value, and clarity of craft) and <em className="ii-text">Lith</em> (stone — strong foundations that endure). Together, they describe what every I&amp;I cohort aims to instill: foundational discipline paired with ambitious execution.
            </p>
          </div>

          <div className="glass rounded-3xl p-6 sm:p-8">
            <Layers className="ii-text-accent h-6 w-6" aria-hidden="true" />
            <h2 className="ii-heading font-display mt-4 text-2xl font-semibold">
              How Aurelith powers I&amp;I
            </h2>
            <p className="ii-text-muted mt-3 text-sm leading-7">
              Aurelith oversees cohort curriculum architecture, speaker and partner curation, participant safety standards, verification infrastructure, and long-term continuity across every edition of IDEATE &amp; INNOVATE.
            </p>
          </div>
        </div>

        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <h2 className="ii-heading font-display text-2xl font-semibold">
            Visit Aurelith
          </h2>
          {officialAurelithUrl || socialLinks.length > 0 ? (
            <>
              <p className="ii-text-muted mt-2 max-w-xl text-sm leading-6">
                Explore Aurelith&apos;s broader work, ecosystem initiatives, and official channels.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                {officialAurelithUrl && (
                  <a
                    href={officialAurelithUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
                  >
                    <span>Visit Aurelith</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
                {socialLinks.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </>
          ) : (
            <p className="ii-text-muted mt-2 max-w-xl text-sm leading-6">
              The official Aurelith website link has not yet been published in Site Content settings. Visit{" "}
              <Link href="/cohorts" className="ii-text-accent underline">
                Cohorts
              </Link>{" "}
              or{" "}
              <Link href="/contact" className="ii-text-accent underline">
                Contact
              </Link>{" "}
              for direct inquiries.
            </p>
          )}
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/community"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <span>Explore Aurelian Community</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/about"
            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <span>About I&amp;I</span>
          </Link>
        </div>
      </article>
    </PageShell>
  );
}
