import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as auditGet } from "../../../app/api/admin/audit/route";
import {
  GET as rbacGet,
  PATCH as rbacPatch,
  POST as rbacPost,
} from "../../../app/api/admin/rbac/route";
import {
  setTestAdminSessionOverride,
  requireAdminSession,
  requirePermission,
} from "../../shared/auth/session";
import {
  buildAppUrl,
  getCanonicalEnv,
  normalizeOriginUrl,
} from "../../shared/config/env";
import {
  iiAdminInvitations,
  iiAdminPermissions,
  iiAdminProfiles,
  iiAdminRolePermissions,
  iiAdminRoles,
  iiAdminUserRoles,
  iiAuditLogs,
} from "../../shared/db/schema/ii";
import {
  AuthenticationError,
  ConflictError,
  PermissionDeniedError,
} from "../../shared/errors";
import { sanitizeAuditMetadata } from "../../shared/logging";
import { listAuditEvents } from "../audit";
import { resetIiMemoryStoreForTests } from "./memoryStore";
import {
  DEFAULT_ROLES,
  PERMISSION_CATALOG,
  PERMISSIONS,
  ROLE_KEYS,
  ROLE_PERMISSION_MAP,
  type AdminSessionContext,
} from "./permissions";
import { findOrBridgeAdminProfile } from "./repository";
import {
  acceptScopedAdminInvite,
  assignAdminRoles,
  createScopedAdminInvite,
  updateAdminStatus,
} from "./service";

function makeSessionContext(
  overrides: Partial<AdminSessionContext> = {},
): AdminSessionContext {
  return {
    profileId: overrides.profileId ?? "11111111-1111-4111-8111-111111111111",
    authUserId: overrides.authUserId ?? null,
    legacyUserId: overrides.legacyUserId ?? 1,
    email: overrides.email ?? "admin@aurelith.dev",
    normalizedEmail: overrides.normalizedEmail ?? "admin@aurelith.dev",
    fullName: overrides.fullName ?? "Lead Admin",
    status: overrides.status ?? "active",
    authSource: overrides.authSource ?? "legacy-bridge",
    roles: overrides.roles ?? [
      { id: "role-super", key: ROLE_KEYS.SUPER_ADMIN, name: "Super Administrator" },
    ],
    permissions: overrides.permissions ?? [...ROLE_PERMISSION_MAP.super_admin],
  };
}

describe("Phase 1 — Config, Isolation, RBAC & Audit Core", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
    setTestAdminSessionOverride(null);
  });

  it("normalizes canonical app URLs and rejects unsafe schemes", () => {
    expect(normalizeOriginUrl("https://iai.aurelith.dev/1.0?x=1")).toBe(
      "https://iai.aurelith.dev",
    );
    expect(normalizeOriginUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeOriginUrl("data:text/html,hi")).toBeNull();
    expect(normalizeOriginUrl("not-a-url")).toBeNull();

    expect(
      buildAppUrl("/auth?ii_invite=abc", {
        PUBLIC_APP_URL: "https://iai.aurelith.dev/path",
      }),
    ).toBe("https://iai.aurelith.dev/auth?ii_invite=abc");

    expect(
      buildAppUrl("1.0", {
        NEXT_PUBLIC_APP_URL: "https://preview.example.com",
      }),
    ).toBe("https://preview.example.com/1.0");
  });

  it("fails closed in production when DATABASE_URL and POSTGRES_URL are missing", () => {
    expect(() =>
      getCanonicalEnv({
        NODE_ENV: "production",
        ALLOW_MEMORY_DB: "true",
      }),
    ).toThrow(/DATABASE_URL/i);

    const devEnv = getCanonicalEnv({
      NODE_ENV: "development",
      ALLOW_MEMORY_DB: "true",
      PUBLIC_APP_URL: "http://localhost:3000",
    });
    expect(devEnv.isProduction).toBe(false);
    expect(devEnv.allowMemoryDb).toBe(true);
  });

  it("scrubs secrets, OTPs, tokens, and passwords from audit metadata", () => {
    const clean = sanitizeAuditMetadata({
      targetEmail: "new@aurelith.dev",
      password: "Password123!",
      otp: "123456",
      nested: {
        tokenHash: "secret-hash",
        apiKey: "re_123",
        safeNote: "Role promoted",
      },
      items: [{ verificationCode: "999999", role: "cohort_manager" }],
    }) as Record<string, any>;

    expect(clean.targetEmail).toBe("new@aurelith.dev");
    expect(clean.password).toBe("[REDACTED]");
    expect(clean.otp).toBe("[REDACTED]");
    expect(clean.nested.tokenHash).toBe("[REDACTED]");
    expect(clean.nested.apiKey).toBe("[REDACTED]");
    expect(clean.nested.safeNote).toBe("Role promoted");
    expect(clean.items[0].verificationCode).toBe("[REDACTED]");
    expect(clean.items[0].role).toBe("cohort_manager");
  });

  it("enforces requireAdminSession and requirePermission across all 8 seeded roles", async () => {
    // 1. Unauthenticated -> 401
    setTestAdminSessionOverride(async () => null);
    await expect(requireAdminSession()).rejects.toBeInstanceOf(AuthenticationError);
    await expect(
      requirePermission(PERMISSIONS.COHORTS_READ),
    ).rejects.toBeInstanceOf(AuthenticationError);

    // 2. Suspended -> 403
    setTestAdminSessionOverride(async () =>
      makeSessionContext({ status: "suspended" }),
    );
    await expect(requireAdminSession()).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );

    // 3. Super admin -> all 25 permissions granted
    setTestAdminSessionOverride(async () =>
      makeSessionContext({ permissions: [...ROLE_PERMISSION_MAP.super_admin] }),
    );
    for (const def of PERMISSION_CATALOG) {
      await expect(requirePermission(def.key)).resolves.toMatchObject({
        status: "active",
      });
    }

    // 4. Scoped roles -> granted only mapped permissions, 403 otherwise
    for (const roleDef of DEFAULT_ROLES) {
      if (roleDef.key === ROLE_KEYS.SUPER_ADMIN) continue;
      setTestAdminSessionOverride(async () =>
        makeSessionContext({
          roles: [{ id: roleDef.key, key: roleDef.key, name: roleDef.name }],
          permissions: [...roleDef.permissions],
        }),
      );

      for (const allowedPerm of roleDef.permissions) {
        await expect(requirePermission(allowedPerm)).resolves.toBeTruthy();
      }
      await expect(
        requirePermission(PERMISSIONS.ADMINS_MANAGE),
      ).rejects.toBeInstanceOf(PermissionDeniedError);
      await expect(
        requirePermission(PERMISSIONS.AUDIT_READ),
      ).rejects.toBeInstanceOf(PermissionDeniedError);
    }
  });

  it("executes legacy bridge, scoped invite creation, atomic single-use acceptance, role updates, and audit logs", async () => {
    const bridged = await findOrBridgeAdminProfile({
      legacyUserId: 101,
      email: "Founder@Aurelith.dev",
      fullName: "Founder Admin",
      allowLegacyBridge: true,
      correlationId: "corr-bridge-1",
    });

    expect(bridged).not.toBeNull();
    expect(bridged!.normalizedEmail).toBe("founder@aurelith.dev");
    expect(bridged!.roles.map(r => r.key)).toEqual([ROLE_KEYS.SUPER_ADMIN]);

    const actorContext = makeSessionContext({
      profileId: bridged!.id,
      email: bridged!.email,
      normalizedEmail: bridged!.normalizedEmail,
      fullName: bridged!.fullName,
    });

    const { invitation, inviteUrl } = await createScopedAdminInvite({
      actor: actorContext,
      email: "Cohort.Lead@Aurelith.dev",
      roleKeys: [ROLE_KEYS.COHORT_MANAGER],
      expiresInHours: 12,
      correlationId: "corr-invite-1",
    });

    expect(invitation.normalizedEmail).toBe("cohort.lead@aurelith.dev");
    const parsedUrl = new URL(inviteUrl);
    const rawToken = parsedUrl.searchParams.get("ii_invite");
    expect(rawToken).toBeTruthy();

    // Wrong email cannot redeem invite
    await expect(
      acceptScopedAdminInvite({
        rawToken: rawToken!,
        email: "wrong@aurelith.dev",
        fullName: "Intruder",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Correct email redeems invite atomically
    const acceptedProfile = await acceptScopedAdminInvite({
      rawToken: rawToken!,
      email: "cohort.lead@aurelith.dev",
      fullName: "Cohort Lead",
      correlationId: "corr-accept-1",
    });
    expect(acceptedProfile.roles.map(r => r.key)).toEqual([
      ROLE_KEYS.COHORT_MANAGER,
    ]);
    expect(acceptedProfile.permissions).toContain(PERMISSIONS.COHORTS_PUBLISH);
    expect(acceptedProfile.permissions).not.toContain(PERMISSIONS.ADMINS_MANAGE);

    // Replay fails (single-use enforcement)
    await expect(
      acceptScopedAdminInvite({
        rawToken: rawToken!,
        email: "cohort.lead@aurelith.dev",
        fullName: "Cohort Lead",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Assign additional role and update status
    const updated = await assignAdminRoles({
      actor: actorContext,
      targetProfileId: acceptedProfile.id,
      roleKeys: [ROLE_KEYS.COHORT_MANAGER, ROLE_KEYS.GALLERY_MANAGER],
      correlationId: "corr-role-update-1",
    });
    expect(updated.permissions).toContain(PERMISSIONS.GALLERY_MANAGE);

    // Cannot strip last active super_admin
    await expect(
      assignAdminRoles({
        actor: actorContext,
        targetProfileId: bridged!.id,
        roleKeys: [ROLE_KEYS.COHORT_MANAGER],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const suspended = await updateAdminStatus({
      actor: actorContext,
      targetProfileId: acceptedProfile.id,
      status: "suspended",
      correlationId: "corr-suspend-1",
    });
    expect(suspended.status).toBe("suspended");

    const auditRows = await listAuditEvents({ limit: 20 });
    const actions = auditRows.map(r => r.action);
    expect(actions).toContain("admin.legacy_bridged");
    expect(actions).toContain("admin.invite_created");
    expect(actions).toContain("admin.invite_accepted");
    expect(actions).toContain("admin.roles_updated");
    expect(actions).toContain("admin.status_updated");
  });

  it("guards /api/admin/rbac and /api/admin/audit routes against unauthenticated, under-privileged, and cross-origin callers", async () => {
    // Unauthenticated
    setTestAdminSessionOverride(async () => null);
    const unauthRbac = await rbacGet();
    expect(unauthRbac.status).toBe(401);

    const unauthAudit = await auditGet(
      new Request("http://localhost:3000/api/admin/audit"),
    );
    expect(unauthAudit.status).toBe(401);

    // Under-privileged cohort manager
    setTestAdminSessionOverride(async () =>
      makeSessionContext({
        roles: [
          {
            id: "role-cohort",
            key: ROLE_KEYS.COHORT_MANAGER,
            name: "Cohort Manager",
          },
        ],
        permissions: [...ROLE_PERMISSION_MAP.cohort_manager],
      }),
    );

    const scopedGet = await rbacGet();
    expect(scopedGet.status).toBe(200);
    const scopedBody = await scopedGet.json();
    expect(scopedBody.canManageAdmins).toBe(false);
    expect(scopedBody.admins).toEqual([]);

    const forbiddenAudit = await auditGet(
      new Request("http://localhost:3000/api/admin/audit"),
    );
    expect(forbiddenAudit.status).toBe(403);

    const forbiddenPost = await rbacPost(
      new Request("http://localhost:3000/api/admin/rbac", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3000",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          action: "create_invite",
          email: "x@aurelith.dev",
          roleKeys: [ROLE_KEYS.COHORT_MANAGER],
        }),
      }),
    );
    expect(forbiddenPost.status).toBe(403);

    // Cross-origin CSRF rejection even for super_admin
    setTestAdminSessionOverride(async () => makeSessionContext());
    const csrfPatch = await rbacPatch(
      new Request("http://localhost:3000/api/admin/rbac", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          host: "localhost:3000",
          origin: "https://evil.example",
        },
        body: JSON.stringify({
          action: "update_status",
          targetProfileId: "22222222-2222-4222-8222-222222222222",
          status: "suspended",
        }),
      }),
    );
    expect(csrfPatch.status).toBe(403);

    // Authorized super_admin audit fetch
    const okAudit = await auditGet(
      new Request("http://localhost:3000/api/admin/audit?limit=10"),
    );
    expect(okAudit.status).toBe(200);
    const auditPayload = await okAudit.json();
    expect(auditPayload.ok).toBe(true);
    expect(Array.isArray(auditPayload.entries)).toBe(true);
  });

  it("isolates all Phase 1 Drizzle tables and RLS SQL strictly inside PostgreSQL schema ii", () => {
    const phase1Tables = [
      iiAdminProfiles,
      iiAdminRoles,
      iiAdminPermissions,
      iiAdminRolePermissions,
      iiAdminUserRoles,
      iiAdminInvitations,
      iiAuditLogs,
    ];

    for (const table of phase1Tables) {
      const cfg = getTableConfig(table);
      expect(cfg.schema).toBe("ii");
    }

    const migrationSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0001_phase1_ii_foundation.sql",
      ),
      "utf8",
    );
    expect(migrationSql).toContain("CREATE SCHEMA IF NOT EXISTS ii;");
    expect(migrationSql).toContain("ii.current_admin_has_permission(perm text)");
    expect(migrationSql).toContain("ALTER TABLE ii.admin_profiles ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("ALTER TABLE ii.audit_logs ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("FOR ALL TO anon USING (false)");
    expect(migrationSql).not.toMatch(/\b(CREATE|ALTER|DROP)\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?public\./i);
  });
});
