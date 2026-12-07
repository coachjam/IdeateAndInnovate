import type { Metadata } from "next";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import Admin from "@/pages/Admin";
import { getServerSessionUser } from "@server/auth/session";
import { SITE_NAME } from "@server/seo";
import { getCurrentAdminContext } from "@src/shared/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Admin — ${SITE_NAME}`,
  description: `Administration console for ${SITE_NAME}.`,
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const [user, adminContext] = await Promise.all([
    getServerSessionUser(),
    getCurrentAdminContext(),
  ]);

  if (adminContext && adminContext.status !== "active") {
    return <AdminAccessGate suspended />;
  }

  if (!adminContext && (!user || user.role !== "admin")) {
    return <AdminAccessGate signedInNonAdmin={Boolean(user)} />;
  }

  return (
    <Admin
      initialUser={user}
      initialAdminContext={adminContext}
    />
  );
}
