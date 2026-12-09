import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  APP_ID,
  APP_NAME,
  APP_SLUG,
  isValidHttpUrl,
  isValidSplitCode,
  paystackAdapter,
} from "../../shared/payments/paystack";
import { normalizeExternalUrl } from "../../shared/validation/url";
import { POST as submitPartnershipRoute } from "../../../app/api/public/partnerships/submit/route";
import {
  getPaymentSettings,
  processPaystackWebhook,
  submitPartnershipApplication,
  testWebhookReachability,
  updatePaymentSettings,
  verifyAndRecoverPayment,
} from "./service";
import { AppError, AuthenticationError, ValidationError } from "../../shared/errors";

describe("Phase 7 — Paystack Integration, Security, & Settlement Suite", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      PAYSTACK_SECRET_KEY: "sk_test_mocksecretkey1234567890abcdef",
      ALLOW_MEMORY_DB: "true",
      NODE_ENV: "test",
    };
  });

  // --------------------------------------------------------------------------
  // Scenario 1: Paystack secret key validation & environment detection
  // --------------------------------------------------------------------------
  it("Scenario 1: Detects environment mode correctly (test vs live)", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_1234567890abcdef";
    expect(paystackAdapter.getEnvironmentMode()).toBe("test");

    process.env.PAYSTACK_SECRET_KEY = "sk_live_9876543210fedcba";
    expect(paystackAdapter.getEnvironmentMode()).toBe("live");
  });

  // --------------------------------------------------------------------------
  // Scenario 2: Secret key masking
  // --------------------------------------------------------------------------
  it("Scenario 2: Masks secret API keys to prevent exposure in logs/UI", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_abcdef1234567890";
    const masked = paystackAdapter.getMaskedSecretKey();
    expect(masked).toContain("sk_test_");
    expect(masked).toContain("••••••••");
    expect(masked).not.toBe("sk_test_abcdef1234567890");
    expect(masked.endsWith("7890")).toBe(true);
  });

  // --------------------------------------------------------------------------
  // Scenario 3: Split code format validation
  // --------------------------------------------------------------------------
  it("Scenario 3: Validates Paystack split code format (SPL_...)", () => {
    expect(isValidSplitCode("SPL_9876543210")).toBe(true);
    expect(isValidSplitCode("SPL_abc123XYZ")).toBe(true);
    expect(isValidSplitCode("")).toBe(true); // empty allows clearing
    expect(isValidSplitCode(null)).toBe(true); // null allows clearing
    expect(isValidSplitCode(undefined)).toBe(true);

    expect(isValidSplitCode("INVALID_SPLIT")).toBe(false);
    expect(isValidSplitCode("SPL-12345")).toBe(false);
    expect(isValidSplitCode("SPL 12345")).toBe(false);
  });

  // --------------------------------------------------------------------------
  // Scenario 4: Webhook URL validation
  // --------------------------------------------------------------------------
  it("Scenario 4: Validates Webhook URL syntax and protocol constraints", () => {
    expect(isValidHttpUrl("https://example.com/api/webhooks/paystack", true)).toBe(true);
    expect(isValidHttpUrl("http://localhost:3000/api/webhooks/paystack", false)).toBe(true);
    expect(isValidHttpUrl("http://example.com/api/webhooks/paystack", true)).toBe(false);
    expect(isValidHttpUrl("not-a-valid-url")).toBe(false);
  });

  // --------------------------------------------------------------------------
  // Scenario 5: Fallback callback URL validation
  // --------------------------------------------------------------------------
  it("Scenario 5: Validates fallback callback URL syntax", () => {
    expect(isValidHttpUrl("https://ideateandinnovate.org/partner-with-us/status")).toBe(true);
    expect(isValidHttpUrl("http://localhost:3000/partner-with-us/status")).toBe(true);
    expect(isValidHttpUrl("invalid-callback-url")).toBe(false);
  });

  // --------------------------------------------------------------------------
  // Scenario 6: Permanent application identity in payment initialization
  // --------------------------------------------------------------------------
  it("Scenario 6: Embeds permanent application identity in initialized transactions", async () => {
    expect(APP_ID).toBeDefined();
    expect(APP_NAME).toBe("IDEATE & INNOVATE");
    expect(APP_SLUG).toBe("ideate-and-innovate");

    const app = await submitPartnershipApplication({
      partnershipType: "sponsor",
      contributionType: "monetary",
      organisationName: "Acme Ventures",
      organisationDescription: "Venture partner for student innovation",
      contactName: "Jane Doe",
      contactEmail: "jane@acmeventures.com",
      proposedAmountMinor: 5000000, // ₦50,000
    });

    expect(app.applicationId).toBeDefined();
    expect(app.applicationReference).toMatch(/^II-PARTNER-/);
    expect(app.status).toBe("pending_payment");
    expect(app.paymentReference).toMatch(/^PS-PARTNER-/);
  });

  // --------------------------------------------------------------------------
  // Scenario 7: Split code inclusion when configured
  // --------------------------------------------------------------------------
  it("Scenario 7: Saves and includes configured split code in payment settings", async () => {
    const adminId = "admin-test-uuid";
    const updated = await updatePaymentSettings(
      {
        splitCode: "SPL_testCode1234",
      },
      adminId,
    );

    expect(updated.settings.splitCode).toBe("SPL_testCode1234");

    const settings = await getPaymentSettings();
    expect(settings.splitCode).toBe("SPL_testCode1234");
  }, 10000);

  // --------------------------------------------------------------------------
  // Scenario 8: Split code omitted when cleared
  // --------------------------------------------------------------------------
  it("Scenario 8: Allows clearing split code for standard direct settlement", async () => {
    const adminId = "admin-test-uuid";
    const updated = await updatePaymentSettings(
      {
        splitCode: "",
      },
      adminId,
    );

    expect(updated.settings.splitCode).toBeNull();
  });

  // --------------------------------------------------------------------------
  // Scenario 9: Minimum monetary contribution enforcement
  // --------------------------------------------------------------------------
  it("Scenario 9: Enforces minimum contribution threshold (₦1,000 / 100,000 kobo)", async () => {
    await expect(
      submitPartnershipApplication({
        partnershipType: "partner",
        contributionType: "monetary",
        organisationName: "Tiny Donor",
        organisationDescription: "Description",
        contactName: "John",
        contactEmail: "john@example.com",
        proposedAmountMinor: 50000, // ₦500 -> Below ₦1,000 minimum
      }),
    ).rejects.toThrow("Minimum partnership contribution is ₦1,000");
  });

  // --------------------------------------------------------------------------
  // Scenario 10: Webhook Step 1 (Identify)
  // --------------------------------------------------------------------------
  it("Scenario 10: Identifies and acknowledges reachability pings immediately", async () => {
    const pingPayload = JSON.stringify({ ping: true, checkAt: new Date().toISOString() });
    const res = await processPaystackWebhook(pingPayload, null);
    expect(res.status).toBe("processed");
    expect(res.reason).toBe("reachability_ping_acknowledged");
  });

  // --------------------------------------------------------------------------
  // Scenario 11: Webhook Step 2 (Verify) — Signature rejection
  // --------------------------------------------------------------------------
  it("Scenario 11: Rejects webhooks with invalid HMAC SHA-512 signatures (401)", async () => {
    const payload = JSON.stringify({ event: "charge.success", data: { reference: "PS-REF-TEST" } });
    await expect(
      processPaystackWebhook(payload, "invalid_signature_hex"),
    ).rejects.toThrow(AuthenticationError);
  });

  // --------------------------------------------------------------------------
  // Scenario 12: Webhook Step 2 (Verify) — Signature acceptance
  // --------------------------------------------------------------------------
  it("Scenario 12: Verifies valid HMAC SHA-512 webhook signature", () => {
    const secret = "sk_test_mocksecretkey1234567890abcdef";
    const payload = JSON.stringify({ test: "signature" });
    const signature = crypto.createHmac("sha512", secret).update(payload, "utf8").digest("hex");

    expect(paystackAdapter.verifyWebhook(payload, signature)).toBe(true);
    expect(paystackAdapter.verifyWebhook(payload, "bad_sig")).toBe(false);
  });

  // --------------------------------------------------------------------------
  // Scenario 13: Webhook Step 3 (Ownership) — Unrelated App ID Safely Ignored
  // --------------------------------------------------------------------------
  it("Scenario 13: Safely ignores webhook events belonging to an unrelated application", async () => {
    const secret = process.env.PAYSTACK_SECRET_KEY!;
    const payloadObj = {
      event: "charge.success",
      data: {
        id: 9999,
        reference: "FOREIGN-APP-REF-12345",
        amount: 250000,
        metadata: {
          app_id: "other-external-app-id-789",
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    const result = await processPaystackWebhook(rawBody, signature);
    expect(result.status).toBe("ignored");
    expect(result.reason).toBe("unrelated_application");
  });

  // --------------------------------------------------------------------------
  // Scenario 14: Webhook Step 3 (Ownership) — Unknown reference ignored
  // --------------------------------------------------------------------------
  it("Scenario 14: Safely ignores events with unknown references not belonging to this app", async () => {
    const secret = process.env.PAYSTACK_SECRET_KEY!;
    const payloadObj = {
      event: "charge.success",
      data: {
        id: 8888,
        reference: "UNKNOWN-TRANSACTION-REF",
        amount: 100000,
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    const result = await processPaystackWebhook(rawBody, signature);
    expect(result.status).toBe("ignored");
    expect(result.reason).toBe("unknown_transaction_reference");
  });

  // --------------------------------------------------------------------------
  // Scenario 15: Webhook Step 4 (Deduplication)
  // --------------------------------------------------------------------------
  it("Scenario 15: Enforces duplicate event protection and acknowledges idempotently", async () => {
    // Initialize an application
    const app = await submitPartnershipApplication({
      partnershipType: "partner",
      contributionType: "monetary",
      organisationName: "Dedup Test Org",
      organisationDescription: "Testing deduplication",
      contactName: "Alex",
      contactEmail: "alex@dedup.com",
      proposedAmountMinor: 100000,
    });

    const secret = process.env.PAYSTACK_SECRET_KEY!;
    const eventId = "evt_dedup_test_001";
    const payloadObj = {
      id: eventId,
      event: "charge.success",
      data: {
        id: 1111,
        reference: app.paymentReference,
        amount: 100000,
        metadata: {
          app_id: APP_ID,
          applicationId: app.applicationId,
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    // First delivery -> processed
    const firstDelivery = await processPaystackWebhook(rawBody, signature);
    expect(firstDelivery.status).toBe("processed");

    // Second delivery (duplicate retry) -> deduplicated
    const secondDelivery = await processPaystackWebhook(rawBody, signature);
    expect(secondDelivery.status).toBe("deduplicated");
    expect(secondDelivery.reason).toBe("event_already_processed");
  });

  // --------------------------------------------------------------------------
  // Scenario 16: Webhook Step 5 (Process charge.success)
  // --------------------------------------------------------------------------
  it("Scenario 16: Confirms payment and updates application status on charge.success", async () => {
    const app = await submitPartnershipApplication({
      partnershipType: "sponsor",
      contributionType: "monetary",
      organisationName: "Global Foundation",
      organisationDescription: "Youth education grants",
      contactName: "Sarah Connor",
      contactEmail: "sarah@globalfdn.org",
      proposedAmountMinor: 2500000, // ₦25,000
    });

    const secret = process.env.PAYSTACK_SECRET_KEY!;
    const payloadObj = {
      id: "evt_charge_success_002",
      event: "charge.success",
      data: {
        id: 2222,
        reference: app.paymentReference,
        amount: 2500000,
        currency: "NGN",
        paid_at: new Date().toISOString(),
        metadata: {
          app_id: APP_ID,
          applicationId: app.applicationId,
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    const result = await processPaystackWebhook(rawBody, signature);
    expect(result.status).toBe("processed");
    expect(result.reference).toBe(app.paymentReference);
  });

  // --------------------------------------------------------------------------
  // Scenario 17: Webhook Step 5 (Process charge.failed & abandoned)
  // --------------------------------------------------------------------------
  it("Scenario 17: Handles charge.failed events cleanly", async () => {
    const app = await submitPartnershipApplication({
      partnershipType: "affiliate",
      contributionType: "monetary",
      organisationName: "Failed Payment Corp",
      organisationDescription: "Testing failures",
      contactName: "Bob",
      contactEmail: "bob@failed.com",
      proposedAmountMinor: 100000,
    });

    const secret = process.env.PAYSTACK_SECRET_KEY!;
    const payloadObj = {
      id: "evt_charge_failed_003",
      event: "charge.failed",
      data: {
        id: 3333,
        reference: app.paymentReference,
        amount: 100000,
        metadata: {
          app_id: APP_ID,
          applicationId: app.applicationId,
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    const result = await processPaystackWebhook(rawBody, signature);
    expect(result.status).toBe("processed");
  });

  // --------------------------------------------------------------------------
  // Scenario 18: Payment recovery & public status check
  // --------------------------------------------------------------------------
  it("Scenario 18: Recovers transaction status by reference on redirect return", async () => {
    const app = await submitPartnershipApplication({
      partnershipType: "sponsor",
      contributionType: "monetary",
      organisationName: "Recovery Corp",
      organisationDescription: "Testing recovery",
      contactName: "Eve",
      contactEmail: "eve@recovery.com",
      proposedAmountMinor: 1500000,
    });

    const recovered = await verifyAndRecoverPayment(app.paymentReference!);
    expect(recovered.success).toBe(true);
    expect(recovered.paymentStatus).toBe("confirmed");
    expect(recovered.applicationReference).toBe(app.applicationReference);
  });

  // --------------------------------------------------------------------------
  // Scenario 19: Webhook reachability test
  // --------------------------------------------------------------------------
  it("Scenario 19: Tests webhook endpoint reachability", async () => {
    const result = await testWebhookReachability("http://localhost:3000/api/webhooks/paystack");
    expect(result).toBeDefined();
    expect(typeof result.latencyMs).toBe("number");
  }, 10000);

  // --------------------------------------------------------------------------
  // Scenario 20: External URL normalization safety
  // --------------------------------------------------------------------------
  it("Scenario 20: Normalizes bare domains and rejects internal paths or unsafe schemes", () => {
    expect(normalizeExternalUrl("aurelith.com")).toBe("https://aurelith.com/");
    expect(normalizeExternalUrl("https://aurelian.community/join")).toBe(
      "https://aurelian.community/join",
    );
    expect(normalizeExternalUrl("/aurelith")).toBeNull();
    expect(normalizeExternalUrl("#section")).toBeNull();
    expect(normalizeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeExternalUrl("data:text/html,<script>")).toBeNull();
  });

  // --------------------------------------------------------------------------
  // Scenario 21: Cohort slug resolution & invalid cohort rejection
  // --------------------------------------------------------------------------
  it("Scenario 21: Resolves legacy cohort-1.0 slug cleanly and rejects non-existent cohorts with ValidationError", async () => {
    const resolved = await submitPartnershipApplication({
      cohortId: "cohort-1.0",
      partnershipType: "partner",
      contributionType: "free",
      organisationName: "Slug Resolve Ventures",
      organisationDescription: "Supports cohort 1.0 learners cleanly",
      contactName: "Ada Lovelace",
      contactEmail: "ada@slugresolve.com",
    });
    expect(resolved.applicationId).toBeDefined();
    expect(resolved.status).toBe("submitted");

    await expect(
      submitPartnershipApplication({
        cohortId: "non-existent-cohort-xyz",
        partnershipType: "partner",
        contributionType: "free",
        organisationName: "Missing Cohort Org",
        organisationDescription: "Testing non-existent cohort rejection",
        contactName: "Ada Lovelace",
        contactEmail: "ada@missing.com",
      }),
    ).rejects.toThrow(ValidationError);
  });

  // --------------------------------------------------------------------------
  // Scenario 22: Paystack network error mapping (502 instead of 500)
  // --------------------------------------------------------------------------
  it("Scenario 22: Maps Paystack fetch network failures to operational AppError (502)", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("fetch failed"));

    try {
      await expect(
        paystackAdapter.initializePayment({
          reference: "PS-NET-FAIL-01",
          email: "net@fail.com",
          amountMinor: 500000,
          callbackUrl: "https://example.com/partner-with-us/status",
        }),
      ).rejects.toMatchObject({
        statusCode: 502,
        code: "PAYMENT_GATEWAY_ERROR",
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  // --------------------------------------------------------------------------
  // Scenario 23: Public partnership submit route returns safe 400 on invalid input
  // --------------------------------------------------------------------------
  it("Scenario 23: Public submit API route returns 400 ValidationError instead of 500 for missing fields or invalid cohort", async () => {
    const badCohortReq = new Request("https://example.com/api/public/partnerships/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cohortId: "cohort-does-not-exist",
        partnershipType: "sponsor",
        contributionType: "monetary",
        organisationName: "Route Test Org",
        organisationDescription: "Testing route error handling",
        contactName: "Test User",
        contactEmail: "test@routetest.org",
        proposedAmountMinor: 500000,
      }),
    });

    const badCohortRes = await submitPartnershipRoute(badCohortReq);
    const badCohortJson = await badCohortRes.json();
    expect(badCohortRes.status).toBe(400);
    expect(badCohortJson.ok).toBe(false);
    expect(badCohortJson.code).toBe("VALIDATION_ERROR");

    const malformedReq = new Request("https://example.com/api/public/partnerships/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    const malformedRes = await submitPartnershipRoute(malformedReq);
    const malformedJson = await malformedRes.json();
    expect(malformedRes.status).toBe(400);
    expect(malformedJson.ok).toBe(false);
    expect(malformedJson.code).toBe("VALIDATION_ERROR");
  });
});
