import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { getSiteSettings } from "@modules/content/service";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { FloatingLogoBackground } from "@/components/FloatingLogoBackground";
import { SelectionBar } from "./SelectionBar";
import { SelectionPaddingShell, SiteHeaderNav } from "./SiteHeaderClient";

export async function PageShell({
  children,
  hideSelectionBar,
}: {
  children: React.ReactNode;
  hideSelectionBar?: boolean;
}) {
  const settings = await getSiteSettings().catch(() => null);
  const aurelithWebsiteUrl = normalizeExternalUrl(settings?.aurelithWebsiteUrl);
  const aurelianCommunityUrl = normalizeExternalUrl(settings?.aurelianCommunityUrl);

  return (
    <main className="ii-page-shell grid-lines relative min-h-screen overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.45),transparent_42%),radial-gradient(circle_at_86%_78%,rgba(175,196,255,0.28),transparent_46%)] dark:bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.14),transparent_40%),radial-gradient(circle_at_86%_78%,rgba(7,59,187,0.26),transparent_44%)]"
      />
      <FloatingLogoBackground />
      <SelectionPaddingShell hideSelectionBar={hideSelectionBar}>
        <SiteHeaderNav />
        {children}
        <footer className="ii-border ii-text-subtle mt-20 border-t pt-10 text-xs">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <div className="ii-heading font-display text-sm font-semibold tracking-[.14em]">
                IDEATE &amp; INNOVATE
              </div>
              <p className="ii-text-muted mt-2 leading-6">
                A learning &amp; building initiative organised by Aurelith for secondary-school students and young creatives.
              </p>
              {settings?.supportEmail && (
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="ii-text-accent mt-2 inline-block hover:underline"
                >
                  {settings.supportEmail}
                </a>
              )}
            </div>

            <div>
              <div className="ii-text font-semibold uppercase tracking-[.16em]">Platform</div>
              <ul className="mt-3 space-y-2">
                <li><Link href="/" className="transition hover:text-[var(--ii-ink)]">Home</Link></li>
                <li><Link href="/about" className="transition hover:text-[var(--ii-ink)]">About I&amp;I</Link></li>
                <li><Link href="/cohorts" className="transition hover:text-[var(--ii-ink)]">Cohorts Directory</Link></li>
                <li><Link href="/1.0" className="transition hover:text-[var(--ii-ink)]">Ideate &amp; Innovate 1.0</Link></li>
                <li><Link href="/get-certificate" className="transition hover:text-[var(--ii-ink)]">Get Certificate</Link></li>
                <li><Link href="/verify-certificate" className="transition hover:text-[var(--ii-ink)]">Verify Certificate</Link></li>
                <li><Link href="/faqs" className="transition hover:text-[var(--ii-ink)]">FAQs</Link></li>
              </ul>
            </div>

            <div>
              <div className="ii-text font-semibold uppercase tracking-[.16em]">Ecosystem</div>
              <ul className="mt-3 space-y-2">
                <li><Link href="/aurelith" className="transition hover:text-[var(--ii-ink)]">Organised by Aurelith</Link></li>
                {aurelithWebsiteUrl && (
                  <li>
                    <a
                      href={aurelithWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ii-text-accent inline-flex items-center gap-1 transition hover:underline"
                    >
                      <span>Visit Aurelith</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </li>
                )}
                <li><Link href="/community" className="transition hover:text-[var(--ii-ink)]">Aurelian Community</Link></li>
                {aurelianCommunityUrl && (
                  <li>
                    <a
                      href={aurelianCommunityUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ii-text-accent inline-flex items-center gap-1 transition hover:underline"
                    >
                      <span>Join Aurelian Community</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </li>
                )}
                <li><Link href="/partner-with-us" className="transition hover:text-[var(--ii-ink)]">Partner with us</Link></li>
                <li><Link href="/contact" className="transition hover:text-[var(--ii-ink)]">Contact &amp; Support</Link></li>
              </ul>
            </div>

            <div>
              <div className="ii-text font-semibold uppercase tracking-[.16em]">Legal</div>
              <ul className="mt-3 space-y-2">
                <li><Link href="/legal/privacy" className="transition hover:text-[var(--ii-ink)]">Privacy Policy</Link></li>
                <li><Link href="/legal/terms" className="transition hover:text-[var(--ii-ink)]">Terms of Use</Link></li>
              </ul>
            </div>
          </div>

          <div className="ii-border mt-8 flex flex-col gap-2 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} IDEATE &amp; INNOVATE · Organised by Aurelith</span>
            <span className="ii-text-muted">Learn · Build · Innovate</span>
          </div>
        </footer>
      </SelectionPaddingShell>
      {!hideSelectionBar && <SelectionBar />}
    </main>
  );
}
