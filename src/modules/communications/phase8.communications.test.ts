import { beforeAll, describe, expect, it } from "vitest";
import {

  calculateBackoffMs,
  enqueueBackgroundJob,
  processOutboxBatch,
  retryDeadLetterJob,
  retryFailedDelivery,
  resetMemoryJobsState,
} from "../../shared/jobs/outboxProcessor";
import {
  validateTemplateVariables,
  processBrevoWebhook,
  getCommunicationsTelemetry,
  resetMemoryCommunicationsState,
  listCommunicationTemplates,
  saveCommunicationTemplate,
  listCommunicationDeliveries,
} from "./service";
import {
  checkRateLimit,
  enforceRateLimit,
  resetMemoryRateLimitState,
  RATE_LIMIT_RULES,
} from "../../shared/rate-limit";
import {
  sanitizeLogPayload,
  maskEmail,
  maskPhone,
} from "../../shared/logging";

describe("Phase 8 - Communications, Durable Outbox & Reliability Engine", () => {
  beforeAll(() => {
    process.env.ALLOW_MEMORY_DB = "true";
  });

  describe("1. Exponential Backoff Calculation", () => {

    it("computes exact stepped exponential backoff intervals up to 4 hours", () => {
      expect(calculateBackoffMs(1)).toBe(60 * 1000); // 1 minute
      expect(calculateBackoffMs(2)).toBe(5 * 60 * 1000); // 5 minutes
      expect(calculateBackoffMs(3)).toBe(15 * 60 * 1000); // 15 minutes
      expect(calculateBackoffMs(4)).toBe(60 * 60 * 1000); // 60 minutes
      expect(calculateBackoffMs(5)).toBe(4 * 60 * 60 * 1000); // 4 hours
      expect(calculateBackoffMs(6)).toBe(4 * 60 * 60 * 1000); // Cap at 4 hours
    });
  });

  describe("2. Template Variable Extraction & Validation", () => {
    it("validates template variables against authorized allowlist", () => {
      const allowedVars = ["firstName", "lastName", "cohortName", "certificateUrl"];
      
      const validText = "Hello {{firstName}} {{lastName}}, welcome to {{cohortName}}! View: {{certificateUrl}}";
      const validCheck = validateTemplateVariables(validText, allowedVars);
      expect(validCheck.valid).toBe(true);
      expect(validCheck.variables).toEqual(
        expect.arrayContaining(["firstName", "lastName", "cohortName", "certificateUrl"])
      );
      expect(validCheck.unauthorized).toEqual([]);

      const invalidText = "Hello {{firstName}}, your secret is {{admin_api_token}} and {{db_password}}";
      const invalidCheck = validateTemplateVariables(invalidText, allowedVars);
      expect(invalidCheck.valid).toBe(false);
      expect(invalidCheck.unauthorized).toContain("admin_api_token");
      expect(invalidCheck.unauthorized).toContain("db_password");
    });
  });

  describe("3. Background Job Enqueue & Atomic Outbox Processing", () => {
    it("enqueues jobs and processes them with atomic worker leasing", async () => {
      resetMemoryJobsState();

      const job = await enqueueBackgroundJob({
        jobType: "communication.dispatch_email",
        payload: {
          recipientEmail: "student@example.com",
          subject: "Welcome to I&I Cohort",
          bodyText: "Your registration has been confirmed.",
        },
        maxAttempts: 3,
      });

      expect(job.id).toBeDefined();
      expect(job.status).toBe("pending");
      expect(job.attempts).toBe(0);

      // Process batch with worker lease
      const result = await processOutboxBatch({
        workerId: "test-worker-1",
        batchSize: 10,
        leaseDurationSeconds: 60,
      });

      expect(result.processedCount).toBeGreaterThanOrEqual(1);
      expect(result.successCount).toBeGreaterThanOrEqual(1);
    });

    it("transitions repeatedly failing jobs to dead_letter upon exhausting maxAttempts", async () => {
      resetMemoryJobsState();

      // Enqueue job with maxAttempts = 2 that is guaranteed to fail
      const failingJob = await enqueueBackgroundJob({
        jobType: "communication.dispatch_email",
        payload: {
          forceFailure: true,
          recipientEmail: "invalid-recipient",
        },
        maxAttempts: 2,
      });

      // Attempt 1: should fail and set to retry with backoff
      const round1 = await processOutboxBatch({
        workerId: "test-worker-round-1",
        batchSize: 10,
        leaseDurationSeconds: 60,
      });
      expect(round1.failedCount).toBe(1);

      // Advance scheduled time artificially and trigger Attempt 2
      const round2 = await processOutboxBatch({
        workerId: "test-worker-round-2",
        batchSize: 10,
        leaseDurationSeconds: 60,
        now: new Date(Date.now() + 100_000),
      });
      expect(round2.deadLetterCount).toBe(1);

    });
  });

  describe("4. Admin Dead-Letter & Delivery Manual Retry", () => {
    it("allows authorized admin to manually retry dead_letter jobs", async () => {
      resetMemoryJobsState();

      const job = await enqueueBackgroundJob({
        jobType: "communication.dispatch_email",
        payload: { forceFailure: true },
        maxAttempts: 1,
      });

      // Fail into dead_letter
      await processOutboxBatch({ workerId: "worker-dead-letter", batchSize: 5 });

      // Admin retries dead-letter job
      const retryResult = await retryDeadLetterJob(job.id, "admin@ideate.edu");
      expect(retryResult.ok).toBe(true);

      const telemetry = await getCommunicationsTelemetry();
      expect(telemetry.deadLetterJobs).toBe(0);
    });

    it("allows authorized admin to retry failed communication delivery", async () => {
      resetMemoryCommunicationsState();

      // Dispatch a webhook to create a failed delivery record
      await processBrevoWebhook({
        event: "hard_bounce",
        "message-id": "msg-to-fail-101",
        email: "bounced@example.com",
        reason: "550 5.1.1 User unknown",
      });

      const deliveries = await listCommunicationDeliveries({ search: "bounced@example.com" });
      expect(deliveries.length).toBeGreaterThan(0);
      const deliveryId = deliveries[0].id;

      const retryRes = await retryFailedDelivery(deliveryId, "admin@ideate.edu");
      expect(retryRes.ok).toBe(true);
      expect(retryRes.status).toBe("queued");
    });
  });

  describe("5. Brevo Webhook Processing & State Machine", () => {
    it("updates delivery records idempotently through delivery lifecycle states", async () => {
      resetMemoryCommunicationsState();

      // 1. Accepted by provider
      const resAccepted = await processBrevoWebhook({
        event: "accepted",
        "message-id": "brevo-msg-lifecycle-123",
        email: "learner@ideate.edu",
      });
      expect(resAccepted.ok).toBe(true);
      expect(resAccepted.deliveryState).toBe("accepted_by_provider");

      // 2. Delivered
      const resDelivered = await processBrevoWebhook({
        event: "delivered",
        "message-id": "brevo-msg-lifecycle-123",
        email: "learner@ideate.edu",
      });
      expect(resDelivered.ok).toBe(true);
      expect(resDelivered.deliveryState).toBe("delivered");

      // 3. Duplicate event should be handled idempotently
      const resDuplicate = await processBrevoWebhook({
        event: "delivered",
        "message-id": "brevo-msg-lifecycle-123",
        email: "learner@ideate.edu",
      });
      expect(resDuplicate.ok).toBe(true);
      expect(resDuplicate.deliveryState).toBe("delivered");

      // Verify telemetry reflecting delivered
      const telemetry = await getCommunicationsTelemetry();
      expect(telemetry.totalDelivered).toBeGreaterThanOrEqual(1);
    });

    it("records soft_bounce, hard_bounce, and blocked webhook events", async () => {
      resetMemoryCommunicationsState();

      const resSoft = await processBrevoWebhook({
        event: "soft_bounce",
        "message-id": "brevo-soft-001",
        email: "mailbox-full@ideate.edu",
      });
      expect(resSoft.deliveryState).toBe("soft_bounced");

      const resHard = await processBrevoWebhook({
        event: "hard_bounce",
        "message-id": "brevo-hard-002",
        email: "bad-domain@ideate.edu",
      });
      expect(resHard.deliveryState).toBe("hard_bounced");

      const resBlocked = await processBrevoWebhook({
        event: "blocked",
        "message-id": "brevo-block-003",
        email: "blocked-user@ideate.edu",
      });
      expect(resBlocked.deliveryState).toBe("blocked");
    });
  });

  describe("6. Platform-Wide Rate Limiting Rules", () => {
    it("enforces rate limits per IP/identity with 429 response upon exhaustion", async () => {
      resetMemoryRateLimitState();

      const testIp = "192.168.1.100";
      const customRule = {
        name: "test_endpoint",
        windowMs: 60 * 1000,
        maxRequests: 3,
      };
      const bucketKey = `test_endpoint:${testIp}`;

      // Requests 1-3: allowed
      expect(checkRateLimit(bucketKey, customRule).allowed).toBe(true);
      expect(checkRateLimit(bucketKey, customRule).allowed).toBe(true);
      const third = checkRateLimit(bucketKey, customRule);
      expect(third.allowed).toBe(true);
      expect(third.remaining).toBe(0);

      // Request 4: blocked
      const fourth = checkRateLimit(bucketKey, customRule);
      expect(fourth.allowed).toBe(false);
      expect(fourth.retryAfterSeconds).toBeGreaterThan(0);

      // Test HTTP response helper
      const req = new Request("http://localhost/api/auth/sign-in", {
        headers: { "x-forwarded-for": testIp },
      });
      const blockedRes = enforceRateLimit(req, customRule);
      expect(blockedRes).not.toBeNull();
      expect(blockedRes?.status).toBe(429);
      expect(blockedRes?.headers.get("Retry-After")).toBeDefined();
    });

    it("has preset rules configured for public sensitive endpoints", () => {
      expect(RATE_LIMIT_RULES.AUTH_SIGNIN.maxRequests).toBe(10);
      expect(RATE_LIMIT_RULES.PUBLIC_REGISTRATION.maxRequests).toBe(20);
      expect(RATE_LIMIT_RULES.PUBLIC_ATTENDANCE.maxRequests).toBe(30);
      expect(RATE_LIMIT_RULES.PUBLIC_CERTIFICATES.maxRequests).toBe(30);
      expect(RATE_LIMIT_RULES.DP_GENERATION.maxRequests).toBe(15);
    });
  });

  describe("7. Structured Logging Secret & PII Sanitizer", () => {
    it("scrubs secrets, API tokens, passwords, and authorization headers", () => {
      const payload = {
        apiKey: "xkeysib-9876543210abcdef9876543210",
        brevo_key: "brevo_secret_998877",
        paystackSecret: "sk_live_1234567890abcdef",
        password: "superSecretPassword123!",
        pin: "4432",
        authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy",
        regularField: "keep-this-unaltered",
      };

      const sanitized = sanitizeLogPayload(payload) as Record<string, unknown>;
      expect(sanitized.apiKey).toBe("[REDACTED]");
      expect(sanitized.brevo_key).toBe("[REDACTED]");
      expect(sanitized.paystackSecret).toBe("[REDACTED]");
      expect(sanitized.password).toBe("[REDACTED]");
      expect(sanitized.pin).toBe("[REDACTED]");
      expect(sanitized.authorization).toBe("[REDACTED]");
      expect(sanitized.regularField).toBe("keep-this-unaltered");
    });


    it("masks email addresses and phone numbers for compliance", () => {
      expect(maskEmail("alexander.graham@example.com")).toBe("a***m@example.com");
      expect(maskEmail("hi@test.org")).toBe("h***i@test.org");
      expect(maskPhone("+2348012345678")).toBe("+2348****5678");
      expect(maskPhone("08012345678")).toBe("0801****5678");
    });
  });
});
