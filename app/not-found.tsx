import type { Metadata } from "next";
import { AlertCircle, Home } from "lucide-react";
import Link from "next/link";
import { PageShell } from "@/components/programs/SiteHeader";
import { SITE_NAME } from "@server/seo";

export const metadata: Metadata = {
  title: `Page Not Found — ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function NotFoundPage() {
  return (
    <PageShell hideSelectionBar>
      <div className="flex min-h-[68vh] items-center justify-center py-12">
        <div className="glass w-full max-w-lg rounded-3xl p-8 text-center">
          <div className="mb-6 flex justify-center">
            <div className="ii-status-danger inline-flex h-16 w-16 items-center justify-center rounded-full border">
              <AlertCircle className="h-8 w-8" />
            </div>
          </div>

          <h1 className="ii-heading font-display text-5xl font-bold">404</h1>

          <h2 className="ii-text font-display mt-3 text-xl font-semibold">
            Page Not Found
          </h2>

          <p className="ii-text-muted mt-3 leading-relaxed">
            Sorry, the page you are looking for doesn&apos;t exist.
            <br />
            It may have been moved or deleted.
          </p>

          <div id="not-found-button-group" className="mt-8 flex justify-center">
            <Link
              href="/"
              className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <Home className="h-4 w-4" />
              Go Home
            </Link>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
