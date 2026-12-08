import type { Metadata } from "next";
import { Suspense } from "react";
import { PartnerPaymentStatusView } from "@/components/public/PartnerPaymentStatusView";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Partnership Payment Status — ${SITE_NAME}`,
  description: "Check and verify your partnership contribution status with IDEATE & INNOVATE.",
  robots: { index: false, follow: false },
};

export default function PartnerPaymentStatusPage() {
  return (
    <main className="min-h-screen bg-[var(--ii-page-bg)] py-12">
      <Suspense
        fallback={
          <div className="py-24 text-center text-sm ii-text-muted">
            Loading verification console…
          </div>
        }
      >
        <PartnerPaymentStatusView />
      </Suspense>
    </main>
  );
}
