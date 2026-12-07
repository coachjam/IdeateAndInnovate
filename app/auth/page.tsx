import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/pages/Auth";
import { getValidatedBootstrapAdminToken } from "@server/_core/authSecret";
import { countUsers } from "@server/db";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Sign In — ${SITE_NAME}`,
  description: `Sign in to manage ${SITE_NAME}.`,
  robots: { index: false, follow: false },
};

export default async function AuthPage() {
  const userCount = await countUsers();
  const bootstrapTokenRequired = getValidatedBootstrapAdminToken().configured;

  return (
    <Suspense fallback={<div className="ii-page-shell min-h-screen px-5 py-12 text-center ii-text-muted">Loading…</div>}>
      <AuthForm bootstrapAvailable={userCount === 0} bootstrapTokenRequired={bootstrapTokenRequired} />
    </Suspense>
  );
}
