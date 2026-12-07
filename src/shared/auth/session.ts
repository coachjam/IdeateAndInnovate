import {
  hasAnyPermission,
  hasPermission,
  type AdminSessionContext,
  type PermissionKey,
} from "../../modules/administration/permissions";
import {
  findOrBridgeAdminProfile,
  type AdminProfileWithRoles,
} from "../../modules/administration/repository";
import {
  AuthenticationError,
  PermissionDeniedError,
} from "../errors";
import { createSupabaseServerClient } from "./supabase";

type TestSessionOverride =
  | (() => Promise<AdminSessionContext | null> | AdminSessionContext | null)
  | null;

const globalForAuthTest = globalThis as typeof globalThis & {
  __iiTestSessionOverride?: TestSessionOverride;
};

export function setTestAdminSessionOverride(override: TestSessionOverride): void {
  if (process.env.NODE_ENV !== "test" && process.env.VITEST !== "true") {
    throw new Error("Test session override is only available in test environments.");
  }
  globalForAuthTest.__iiTestSessionOverride = override;
}

function toSessionContext(
  profile: AdminProfileWithRoles,
  authSource: "supabase" | "legacy-bridge",
): AdminSessionContext {
  return {
    profileId: profile.id,
    authUserId: profile.authUserId,
    legacyUserId: profile.legacyUserId,
    email: profile.email,
    normalizedEmail: profile.normalizedEmail,
    fullName: profile.fullName,
    status: profile.status,
    authSource,
    roles: profile.roles,
    permissions: profile.permissions,
  };
}

export async function getCurrentAdminContext(): Promise<AdminSessionContext | null> {
  if (
    (process.env.NODE_ENV === "test" || process.env.VITEST === "true") &&
    globalForAuthTest.__iiTestSessionOverride
  ) {
    return globalForAuthTest.__iiTestSessionOverride();
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user) {
        const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
        const fullName =
          typeof meta.full_name === "string"
            ? meta.full_name
            : typeof meta.name === "string"
              ? meta.name
              : data.user.email ?? "";
        const profile = await findOrBridgeAdminProfile({
          authUserId: data.user.id,
          email: data.user.email ?? null,
          fullName,
          allowLegacyBridge: false,
        });
        if (profile) {
          return toSessionContext(profile, "supabase");
        }
      }
    }
  } catch {
    // Fall through safely to legacy session bridge if Supabase cookies/session are absent.
  }

  const { getServerSessionUser } = await import("../../../server/auth/session");
  const legacyUser = await getServerSessionUser();
  if (!legacyUser || legacyUser.role !== "admin") {
    return null;
  }

  const bridgedProfile = await findOrBridgeAdminProfile({
    legacyUserId: legacyUser.id,
    email: legacyUser.email,
    fullName: legacyUser.name,
    allowLegacyBridge: true,
  });

  return bridgedProfile ? toSessionContext(bridgedProfile, "legacy-bridge") : null;
}

export async function requireAdminSession(): Promise<AdminSessionContext> {
  const context = await getCurrentAdminContext();
  if (!context) {
    throw new AuthenticationError("Administrator sign-in is required.");
  }
  if (context.status !== "active") {
    throw new PermissionDeniedError(
      "Your administrator account is suspended or inactive.",
    );
  }
  return context;
}

export async function requirePermission(
  permission: PermissionKey,
): Promise<AdminSessionContext> {
  const context = await requireAdminSession();
  if (!hasPermission(context.permissions, permission)) {
    throw new PermissionDeniedError(
      `Missing required permission: ${permission}`,
    );
  }
  return context;
}

export async function requireAnyPermission(
  permissions: readonly PermissionKey[],
): Promise<AdminSessionContext> {
  const context = await requireAdminSession();
  if (!hasAnyPermission(context.permissions, permissions)) {
    throw new PermissionDeniedError(
      "You do not have permission to access this administration resource.",
    );
  }
  return context;
}
