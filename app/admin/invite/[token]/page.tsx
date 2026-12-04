import type { Metadata } from "next";
import { AdminInviteClient } from "@/components/admin/AdminInviteClient";
import { getServerSessionUser } from "@server/auth/session";
import { validateAdminInviteToken } from "@server/db";
import { SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Admin Invitation — ${SITE_NAME}`,
  description: `Activate an administrator invitation for ${SITE_NAME}.`,
  robots: { index: false, follow: false },
};

export default async function AdminInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [user, inviteValidation] = await Promise.all([
    getServerSessionUser(),
    validateAdminInviteToken(token),
  ]);

  return (
    <AdminInviteClient
      token={token}
      hasUser={Boolean(user)}
      isAlreadyAdmin={user?.role === "admin"}
      inviteValidation={inviteValidation}
    />
  );
}
