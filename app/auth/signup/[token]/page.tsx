import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/pages/Auth";
import { validateAdminInviteToken } from "@server/db";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Create Account — ${SITE_NAME}`,
  description: `Complete your ${SITE_NAME} invitation signup.`,
  robots: { index: false, follow: false },
};

export default async function AuthSignupInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const inviteValidation = await validateAdminInviteToken(token);

  return (
    <Suspense fallback={<div className="ii-page-shell min-h-screen px-5 py-12 text-center ii-text-muted">Loading…</div>}>
      <AuthForm
        bootstrapAvailable={false}
        inviteToken={token}
        inviteValidation={inviteValidation}
      />
    </Suspense>
  );
}
