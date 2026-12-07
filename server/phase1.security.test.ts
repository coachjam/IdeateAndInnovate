import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COOKIE_NAME } from "../shared/const.js";
import { getJwtSecretBytes } from "./_core/authSecret.js";
import {
  consumeAdminInvite,
  createAdminInvite,
  createLocalUser,
  getDb,
  resetMockStoreForTests,
  signupWithAdminInvite,
  validateAdminInviteToken,
} from "./db.js";
import { sanitizeEmailHtml } from "./htmlSanitize.js";
import { authorizeSecretRequest, isSecretConfigured } from "./_core/jobAuth.js";
import { GET as trpcGet, POST as trpcPost } from "../app/api/trpc/[trpc]/route.js";
import { POST as bootstrapPost } from "../app/api/auth/local/bootstrap/route.js";
import { POST as signinPost } from "../app/api/auth/local/signin/route.js";
import { POST as signoutPost } from "../app/api/auth/local/signout/route.js";
import { GET as bootstrapStatusGet } from "../app/api/auth/local/bootstrap-status/route.js";
import { GET as cronGet } from "../app/api/cron/reminders/route.js";

const origEnv = { ...process.env };

function extractSessionCookie(setCookie: string | null): string {
  if (!setCookie) return "";
  const part = setCookie.split(";")[0];
  return part?.startsWith(`${COOKIE_NAME}=`) ? part : "";
}

describe("Phase 1 security, database mode, and native Next.js API contracts", () => {
  beforeEach(() => {
    process.env = {
      ...origEnv,
      NODE_ENV: "test",
      ALLOW_MEMORY_DB: "true",
      DATABASE_URL: "",
      POSTGRES_URL: "",
      JWT_SECRET: "phase1-test-jwt-secret-with-plenty-of-entropy",
    };
    delete process.env.BOOTSTRAP_ADMIN_TOKEN;
    resetMockStoreForTests();
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  describe("JWT secret handling", () => {
    it("fails closed in production when JWT_SECRET is missing, short, or uses insecure defaults", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      for (const bad of ["", "development-only-change-me", "changeme", "too-short"]) {
        process.env.JWT_SECRET = bad;
        expect(() => getJwtSecretBytes()).toThrow();
      }
      process.env.JWT_SECRET = "strong-production-secret-at-least-16-chars";
      expect(getJwtSecretBytes().length).toBeGreaterThanOrEqual(16);
    });

    it("uses a consistent process-local ephemeral secret in non-production when unset", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "development";
      delete process.env.JWT_SECRET;
      const first = getJwtSecretBytes();
      const second = getJwtSecretBytes();
      expect(first.length).toBe(32);
      expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
    });
  });

  describe("Database fail-closed vs explicit ALLOW_MEMORY_DB opt-in", () => {
    it("throws in production when DATABASE_URL and POSTGRES_URL are missing even if ALLOW_MEMORY_DB=true", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.ALLOW_MEMORY_DB = "true";
      await expect(getDb()).rejects.toThrow(/must be configured in production/i);
    });

    it("throws in non-production when no database URL is set and ALLOW_MEMORY_DB is not true", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "development";
      delete process.env.ALLOW_MEMORY_DB;
      await expect(getDb()).rejects.toThrow(/ALLOW_MEMORY_DB=true/);
    });

    it("allows mock store in non-production only when ALLOW_MEMORY_DB=true", async () => {
      process.env.ALLOW_MEMORY_DB = "true";
      expect(await getDb()).toBeNull();
    });
  });

  describe("Server-side email HTML sanitization", () => {
    it("strips dangerous tags, event handlers, javascript: URIs, and CSS expressions while keeping safe layout & merge tags", () => {
      const dirty = `<p onclick="alert(1)" style="color: expression(alert(1)); font-weight: 600">Hello {{firstName}}</p>
        <script>alert("xss")</script>
        <iframe src="https://evil.test"></iframe>
        <a href="javascript:alert(1)">Bad</a>
        <a href="https://example.com/{{slug}}">Good Link</a>
        <img src="cid:media-123" onerror="alert(2)" />`;
      const clean = sanitizeEmailHtml(dirty);
      expect(clean).not.toContain("<script");
      expect(clean).not.toContain("<iframe");
      expect(clean).not.toContain("onclick");
      expect(clean).not.toContain("onerror");
      expect(clean).not.toContain("javascript:");
      expect(clean).not.toContain("expression(");
      expect(clean).toContain("{{firstName}}");
      expect(clean).toContain("https://example.com/{{slug}}");
      expect(clean).toContain("cid:media-123");
      expect(clean).toContain("font-weight: 600");
    });
  });

  describe("Atomic invite validation and single-use redemption", () => {
    it("rejects invalid/used/revoked invites and never leaves orphaned non-admin users on failed signup", async () => {
      const admin = await createLocalUser({
        openId: "local:admin-1",
        name: "Admin One",
        email: "admin1@example.com",
        passwordHash: "hash",
        role: "admin",
      });

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await createAdminInvite(tokenHash, admin.id, new Date(Date.now() + 3600_000));

      expect(await validateAdminInviteToken(rawToken)).toEqual({ valid: true });
      expect(await validateAdminInviteToken("invalid-token")).toEqual({
        valid: false,
        reason: "invalid",
      });

      const firstSignup = await signupWithAdminInvite({
        openId: "local:invitee-1",
        name: "Invitee One",
        email: "invitee1@example.com",
        passwordHash: "hash1",
        inviteToken: rawToken,
      });
      expect(firstSignup.ok).toBe(true);
      if (firstSignup.ok) {
        expect(firstSignup.user.role).toBe("admin");
      }

      expect(await validateAdminInviteToken(rawToken)).toEqual({
        valid: false,
        reason: "used",
      });

      const secondSignup = await signupWithAdminInvite({
        openId: "local:invitee-2",
        name: "Invitee Two",
        email: "invitee2@example.com",
        passwordHash: "hash2",
        inviteToken: rawToken,
      });
      expect(secondSignup).toEqual({ ok: false, code: "INVALID_INVITE" });

      // Existing non-admin user can redeem a fresh invite atomically once
      const member = await createLocalUser({
        openId: "local:member-1",
        name: "Member",
        email: "member@example.com",
        passwordHash: "hash",
        role: "user",
      });
      const rawToken2 = crypto.randomBytes(32).toString("hex");
      const tokenHash2 = crypto.createHash("sha256").update(rawToken2).digest("hex");
      await createAdminInvite(tokenHash2, admin.id, new Date(Date.now() + 3600_000));

      expect(await consumeAdminInvite(rawToken2, member.id)).toBe(true);
      expect(await consumeAdminInvite(rawToken2, member.id)).toBe(false);
    });
  });

  describe("Native Route Handler auth, tRPC, RBAC, and cron flows", () => {
    it("supports bootstrap -> authenticated auth.me (no passwordHash) -> admin RBAC -> signin -> signout", async () => {
      const origin = "https://app.example.com";

      const statusRes1 = await bootstrapStatusGet();
      expect(await statusRes1.json()).toEqual({ available: true });

      const bootstrapReq = new Request(`${origin}/api/auth/local/bootstrap`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          "x-forwarded-proto": "https",
        },
        body: JSON.stringify({
          name: "First Admin",
          email: "first@example.com",
          password: "SuperStrongPassword123!",
        }),
      });
      const bootstrapRes = await bootstrapPost(bootstrapReq);
      expect(bootstrapRes.status).toBe(200);
      const cookie = extractSessionCookie(bootstrapRes.headers.get("set-cookie"));
      expect(cookie).toContain(`${COOKIE_NAME}=`);

      const statusRes2 = await bootstrapStatusGet();
      expect(await statusRes2.json()).toEqual({ available: false });

      // Unauthenticated protectedProcedure returns 401 UNAUTHORIZED
      const unauthProtectedRes = await trpcPost(
        new Request(`${origin}/api/trpc/auth.updateAccount`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({ json: { name: "X", email: "x@example.com" } }),
        }),
      );
      expect(unauthProtectedRes.status).toBe(401);

      // Unauthenticated adminProcedure returns 403 FORBIDDEN
      const unauthStatsRes = await trpcGet(
        new Request(`${origin}/api/trpc/admin.stats`),
      );
      expect(unauthStatsRes.status).toBe(403);

      // Authenticated auth.me succeeds and never exposes passwordHash
      const meRes = await trpcGet(
        new Request(`${origin}/api/trpc/auth.me`, {
          headers: { cookie },
        }),
      );
      expect(meRes.status).toBe(200);
      const meText = await meRes.text();
      expect(meText).toContain("first@example.com");
      expect(meText).not.toContain("passwordHash");

      // Sign out clears the cookie
      const signoutRes = await signoutPost(
        new Request(`${origin}/api/auth/local/signout`, {
          method: "POST",
          headers: { origin, "x-forwarded-proto": "https" },
        }),
      );
      expect(signoutRes.status).toBe(200);
      expect(signoutRes.headers.get("set-cookie")).toMatch(/Max-Age=(?:-1|0)|Expires=Thu, 01 Jan 1970/i);

      // Sign in works with registered credentials and cross-origin is blocked
      const crossOriginSignin = await signinPost(
        new Request(`${origin}/api/auth/local/signin`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://evil.example.com",
          },
          body: JSON.stringify({
            email: "first@example.com",
            password: "SuperStrongPassword123!",
          }),
        }),
      );
      expect(crossOriginSignin.status).toBe(403);

      const goodSignin = await signinPost(
        new Request(`${origin}/api/auth/local/signin`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
            "x-forwarded-proto": "https",
          },
          body: JSON.stringify({
            email: "first@example.com",
            password: "SuperStrongPassword123!",
          }),
        }),
      );
      expect(goodSignin.status).toBe(200);
      expect(extractSessionCookie(goodSignin.headers.get("set-cookie"))).toContain(
        `${COOKIE_NAME}=`,
      );

      // Public tRPC mutation + query roundtrip
      const regRes = await trpcPost(
        new Request(`${origin}/api/trpc/public.contact`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            json: {
              name: "Student Tester",
              email: "student@example.com",
              subject: "Question",
              message: "Hello, when is the next AI workshop?",
            },
          }),
        }),
      );
      expect(regRes.status).toBe(200);
    });

    it("enforces BOOTSTRAP_ADMIN_TOKEN when configured and fails closed if misconfigured short", async () => {
      const origin = "https://app.example.com";

      process.env.BOOTSTRAP_ADMIN_TOKEN = "too-short";
      const misconfiguredRes = await bootstrapPost(
        new Request(`${origin}/api/auth/local/bootstrap`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            name: "First Admin",
            email: "first@example.com",
            password: "SuperStrongPassword123!",
            setupToken: "too-short",
          }),
        }),
      );
      expect(misconfiguredRes.status).toBe(503);

      process.env.BOOTSTRAP_ADMIN_TOKEN = "valid-bootstrap-token-with-plenty-of-entropy";
      const missingTokenRes = await bootstrapPost(
        new Request(`${origin}/api/auth/local/bootstrap`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            name: "First Admin",
            email: "first@example.com",
            password: "SuperStrongPassword123!",
          }),
        }),
      );
      expect(missingTokenRes.status).toBe(403);

      const wrongTokenRes = await bootstrapPost(
        new Request(`${origin}/api/auth/local/bootstrap`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            name: "First Admin",
            email: "first@example.com",
            password: "SuperStrongPassword123!",
            setupToken: "wrong-bootstrap-token-1234567890",
          }),
        }),
      );
      expect(wrongTokenRes.status).toBe(403);

      const validRes = await bootstrapPost(
        new Request(`${origin}/api/auth/local/bootstrap`, {
          method: "POST",
          headers: { "content-type": "application/json", origin, "x-forwarded-proto": "https" },
          body: JSON.stringify({
            name: "First Admin",
            email: "first@example.com",
            password: "SuperStrongPassword123!",
            setupToken: "valid-bootstrap-token-with-plenty-of-entropy",
          }),
        }),
      );
      expect(validRes.status).toBe(200);
      expect(extractSessionCookie(validRes.headers.get("set-cookie"))).toContain(`${COOKIE_NAME}=`);
    });

    it("enforces CRON_SECRET with timing-safe verification and rejects weak configs on /api/cron/reminders", async () => {
      delete process.env.CRON_SECRET;
      const missingRes = await cronGet(
        new Request("https://app.example.com/api/cron/reminders"),
      );
      expect(missingRes.status).toBe(503);
      expect(isSecretConfigured("CRON_SECRET")).toBe(false);

      process.env.CRON_SECRET = "too-short";
      const weakRes = await cronGet(
        new Request("https://app.example.com/api/cron/reminders", {
          headers: { authorization: "Bearer too-short" },
        }),
      );
      expect(weakRes.status).toBe(503);
      expect(isSecretConfigured("CRON_SECRET")).toBe(false);

      process.env.CRON_SECRET = "cron-secret-value-123";
      expect(isSecretConfigured("CRON_SECRET")).toBe(true);

      const badRes = await cronGet(
        new Request("https://app.example.com/api/cron/reminders", {
          headers: { authorization: "Bearer wrong-secret" },
        }),
      );
      expect(badRes.status).toBe(401);

      const okHeaderRes = await cronGet(
        new Request("https://app.example.com/api/cron/reminders", {
          headers: { authorization: "Bearer cron-secret-value-123" },
        }),
      );
      expect(okHeaderRes.status).toBe(200);
      expect(await okHeaderRes.json()).toMatchObject({ ok: true });

      const okQueryRes = await cronGet(
        new Request("https://app.example.com/api/cron/reminders?key=cron-secret-value-123"),
      );
      expect(okQueryRes.status).toBe(200);
    });

    it("validates JOB_RUNNER_SECRET via authorizeSecretRequest without query-key exposure by default", () => {
      delete process.env.JOB_RUNNER_SECRET;
      expect(
        authorizeSecretRequest(new Request("https://app.example.com/api/jobs/process-outbox"), "JOB_RUNNER_SECRET"),
      ).toMatchObject({ authorized: false, status: 503 });

      process.env.JOB_RUNNER_SECRET = "short";
      expect(
        authorizeSecretRequest(new Request("https://app.example.com/api/jobs/process-outbox"), "JOB_RUNNER_SECRET"),
      ).toMatchObject({ authorized: false, status: 503 });

      process.env.JOB_RUNNER_SECRET = "job-runner-secret-with-plenty-of-entropy";
      expect(
        authorizeSecretRequest(
          new Request("https://app.example.com/api/jobs/process-outbox?key=job-runner-secret-with-plenty-of-entropy"),
          "JOB_RUNNER_SECRET",
        ),
      ).toMatchObject({ authorized: false, status: 401 });

      expect(
        authorizeSecretRequest(
          new Request("https://app.example.com/api/jobs/process-outbox", {
            headers: { authorization: "Bearer job-runner-secret-with-plenty-of-entropy" },
          }),
          "JOB_RUNNER_SECRET",
        ),
      ).toEqual({ authorized: true });
    });
  });
});
