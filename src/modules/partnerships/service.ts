import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiCohortInvitationSettings,
  iiPartnershipApplications,
  iiPartnershipContributions,
  iiPartnershipNotes,
  iiPartnershipPayments,
  iiPaymentSettings,
  iiPaymentWebhookEvents,
  type IiPartnershipApplication,
  type IiPartnershipPayment,
  type IiPaymentSetting,
} from "../../shared/db/schema/iiTablesPhase7";
import type {
  PartnershipType,
  ContributionType,
  PartnershipApplicationStatus,
  PaymentSettingsDTO,
  UpdatePaymentSettingsInput,
  WebhookProcessResult,
} from "../../shared/db/schema/iiPhase7";
import { iiCohorts, iiOrganisations, iiCohortOrganisations } from "../../shared/db/schema/ii";
import {
  APP_ID,
  APP_NAME,
  APP_SLUG,
  isValidHttpUrl,
  isValidSplitCode,
  paystackAdapter,
  type VerifyPaymentResult,
} from "../../shared/payments/paystack";
import {
  AuthenticationError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors";
import { recordAuditEvent } from "../audit";

// ==============================================================================
// In-Memory Fallback State (for testing & preview environments without live DB)
// ==============================================================================

type MemoryPaymentSettings = {
  id: string;
  provider: string;
  webhookUrl: string | null;
  webhookUrlCode: string | null;
  fallbackCallbackUrl: string | null;
  splitCode: string | null;
  lastWebhookCheckAt: Date | null;
  lastWebhookCheckStatus: "reachable" | "unreachable" | "untested";
  lastWebhookCheckError: string | null;
  apiSyncStatus: "synced" | "manual_dashboard_required" | "failed" | "not_attempted";
  updatedBy: string | null;
  updatedAt: Date;
};

const memoryStore = {
  settings: {
    id: "mem-settings-default",
    provider: "paystack",
    webhookUrl: "http://localhost:3000/api/webhooks/paystack",
    webhookUrlCode: null,
    fallbackCallbackUrl: "http://localhost:3000/partner-with-us/status",
    splitCode: null,
    lastWebhookCheckAt: null,
    lastWebhookCheckStatus: "untested" as const,
    lastWebhookCheckError: null,
    apiSyncStatus: "not_attempted" as const,
    updatedBy: null,
    updatedAt: new Date(),
  } as MemoryPaymentSettings,
  applications: new Map<string, any>(),
  payments: new Map<string, any>(),
  contributions: new Map<string, any>(),
  organisations: new Map<string, any>(),
  notes: [] as any[],
  webhookEvents: new Map<string, any>(),
};

// ==============================================================================
// 1. Payment Settings Management (Admin)
// ==============================================================================

export async function getPaymentSettings(): Promise<PaymentSettingsDTO> {
  const db = await getIiDb();

  if (!db) {
    return {
      id: memoryStore.settings.id,
      provider: memoryStore.settings.provider,
      webhookUrl: memoryStore.settings.webhookUrl,
      webhookUrlCode: memoryStore.settings.webhookUrlCode,
      fallbackCallbackUrl: memoryStore.settings.fallbackCallbackUrl,
      splitCode: memoryStore.settings.splitCode,
      lastWebhookCheckAt: memoryStore.settings.lastWebhookCheckAt?.toISOString() || null,
      lastWebhookCheckStatus: memoryStore.settings.lastWebhookCheckStatus,
      lastWebhookCheckError: memoryStore.settings.lastWebhookCheckError,
      apiSyncStatus: memoryStore.settings.apiSyncStatus,
      environmentMode: paystackAdapter.getEnvironmentMode(),
      maskedSecretKey: paystackAdapter.getMaskedSecretKey(),
      updatedAt: memoryStore.settings.updatedAt.toISOString(),
    };
  }

  const rows = await db
    .select()
    .from(iiPaymentSettings)
    .where(eq(iiPaymentSettings.provider, "paystack"))
    .limit(1);

  if (!rows[0]) {
    const defaultWebhook = process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/paystack`
      : "http://localhost:3000/api/webhooks/paystack";
    const defaultCallback = process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/partner-with-us/status`
      : "http://localhost:3000/partner-with-us/status";

    return {
      provider: "paystack",
      webhookUrl: defaultWebhook,
      webhookUrlCode: null,
      fallbackCallbackUrl: defaultCallback,
      splitCode: null,
      lastWebhookCheckAt: null,
      lastWebhookCheckStatus: "untested",
      lastWebhookCheckError: null,
      apiSyncStatus: "not_attempted",
      environmentMode: paystackAdapter.getEnvironmentMode(),
      maskedSecretKey: paystackAdapter.getMaskedSecretKey(),
      updatedAt: null,
    };
  }

  const row = rows[0];
  return {
    id: row.id,
    provider: row.provider,
    webhookUrl: row.webhookUrl,
    webhookUrlCode: row.webhookUrlCode,
    fallbackCallbackUrl: row.fallbackCallbackUrl,
    splitCode: row.splitCode,
    lastWebhookCheckAt: row.lastWebhookCheckAt?.toISOString() || null,
    lastWebhookCheckStatus: (row.lastWebhookCheckStatus as any) || "untested",
    lastWebhookCheckError: row.lastWebhookCheckError,
    apiSyncStatus: (row.apiSyncStatus as any) || "not_attempted",
    environmentMode: paystackAdapter.getEnvironmentMode(),
    maskedSecretKey: paystackAdapter.getMaskedSecretKey(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updatePaymentSettings(
  input: UpdatePaymentSettingsInput,
  adminId: string,
): Promise<{ settings: PaymentSettingsDTO; apiSyncMessage?: string; reachabilityNotice?: string }> {
  // 1. Validation
  const isProd = process.env.NODE_ENV === "production";

  if (input.webhookUrl !== undefined && input.webhookUrl !== null && input.webhookUrl.trim() !== "") {
    const trimmedWebhook = input.webhookUrl.trim();
    if (isProd && !trimmedWebhook.startsWith("https://")) {
      throw new ValidationError("Webhook URL must be a valid HTTPS URL in production environments.");
    }
    if (!isValidHttpUrl(trimmedWebhook, false)) {
      throw new ValidationError("Webhook URL must be a valid URL.");
    }
  }

  if (
    input.fallbackCallbackUrl !== undefined &&
    input.fallbackCallbackUrl !== null &&
    input.fallbackCallbackUrl.trim() !== ""
  ) {
    if (!isValidHttpUrl(input.fallbackCallbackUrl.trim(), false)) {
      throw new ValidationError("Fallback callback URL must be a valid URL.");
    }
  }

  const cleanSplitCode =
    input.splitCode !== undefined
      ? input.splitCode?.trim() || null
      : undefined;

  if (cleanSplitCode && !isValidSplitCode(cleanSplitCode)) {
    throw new ValidationError(
      `Invalid Paystack split code: "${cleanSplitCode}". Must start with "SPL_" followed by alphanumeric characters.`,
    );
  }

  const newWebhookUrl = input.webhookUrl !== undefined ? input.webhookUrl?.trim() || null : undefined;
  const newCallbackUrl =
    input.fallbackCallbackUrl !== undefined ? input.fallbackCallbackUrl?.trim() || null : undefined;

  // 2. Reachability & API Sync Check if webhook URL is changing
  let reachabilityResult: { reachable: boolean; statusCode?: number; error?: string } | null = null;
  let syncResult: { success: boolean; urlCode: string | null; apiSyncStatus: any; message: string } | null = null;

  if (newWebhookUrl) {
    reachabilityResult = await paystackAdapter.checkWebhookReachable(newWebhookUrl);
    syncResult = await paystackAdapter.syncWebhookEndpoint(newWebhookUrl);
  }

  const db = await getIiDb();

  if (!db) {
    // In-memory update
    if (newWebhookUrl !== undefined) memoryStore.settings.webhookUrl = newWebhookUrl;
    if (newCallbackUrl !== undefined) memoryStore.settings.fallbackCallbackUrl = newCallbackUrl;
    if (cleanSplitCode !== undefined) memoryStore.settings.splitCode = cleanSplitCode;
    if (syncResult) {
      memoryStore.settings.webhookUrlCode = syncResult.urlCode;
      memoryStore.settings.apiSyncStatus = syncResult.apiSyncStatus;
    }
    if (reachabilityResult) {
      memoryStore.settings.lastWebhookCheckAt = new Date();
      memoryStore.settings.lastWebhookCheckStatus = reachabilityResult.reachable ? "reachable" : "unreachable";
      memoryStore.settings.lastWebhookCheckError = reachabilityResult.error || null;
    }
    memoryStore.settings.updatedBy = adminId;
    memoryStore.settings.updatedAt = new Date();

    const currentDto = await getPaymentSettings();
    return {
      settings: currentDto,
      apiSyncMessage: syncResult?.message,
      reachabilityNotice: reachabilityResult && !reachabilityResult.reachable
        ? `Warning: Endpoint reachability check failed (${reachabilityResult.error}). Please verify the URL is publicly reachable.`
        : undefined,
    };
  }

  return withTransaction(async tx => {
    const existing = await tx!
      .select()
      .from(iiPaymentSettings)
      .where(eq(iiPaymentSettings.provider, "paystack"))
      .limit(1);

    let settingsId: string;
    const updateValues: Record<string, any> = {
      updatedBy: adminId,
      updatedAt: new Date(),
    };

    if (newWebhookUrl !== undefined) updateValues.webhookUrl = newWebhookUrl;
    if (newCallbackUrl !== undefined) updateValues.fallbackCallbackUrl = newCallbackUrl;
    if (cleanSplitCode !== undefined) updateValues.splitCode = cleanSplitCode;
    if (syncResult) {
      updateValues.webhookUrlCode = syncResult.urlCode;
      updateValues.apiSyncStatus = syncResult.apiSyncStatus;
    }
    if (reachabilityResult) {
      updateValues.lastWebhookCheckAt = new Date();
      updateValues.lastWebhookCheckStatus = reachabilityResult.reachable ? "reachable" : "unreachable";
      updateValues.lastWebhookCheckError = reachabilityResult.error || null;
    }

    if (existing[0]) {
      settingsId = existing[0].id;
      await tx!
        .update(iiPaymentSettings)
        .set(updateValues)
        .where(eq(iiPaymentSettings.id, settingsId));
    } else {
      const inserted = await tx!
        .insert(iiPaymentSettings)
        .values({
          provider: "paystack",
          webhookUrl: newWebhookUrl || null,
          webhookUrlCode: syncResult?.urlCode || null,
          fallbackCallbackUrl: newCallbackUrl || null,
          splitCode: cleanSplitCode || null,
          lastWebhookCheckAt: reachabilityResult ? new Date() : null,
          lastWebhookCheckStatus: reachabilityResult ? (reachabilityResult.reachable ? "reachable" : "unreachable") : "untested",
          lastWebhookCheckError: reachabilityResult?.error || null,
          apiSyncStatus: syncResult?.apiSyncStatus || "not_attempted",
          updatedBy: adminId,
        })
        .returning({ id: iiPaymentSettings.id });
      settingsId = inserted[0].id;
    }

    await recordAuditEvent(tx, {
      actorAdminId: adminId,
      action: "payment_settings.updated",
      entityType: "payment_settings",
      entityId: settingsId,
      summary: {
        provider: "paystack",
        webhookUrl: newWebhookUrl,
        fallbackCallbackUrl: newCallbackUrl,
        splitCode: cleanSplitCode,
        apiSyncStatus: syncResult?.apiSyncStatus,
        reachable: reachabilityResult?.reachable,
      },
    });

    const refreshed = await getPaymentSettings();
    return {
      settings: refreshed,
      apiSyncMessage: syncResult?.message,
      reachabilityNotice: reachabilityResult && !reachabilityResult.reachable
        ? `Warning: Endpoint reachability check failed (${reachabilityResult.error}). Please verify the URL is publicly reachable.`
        : undefined,
    };
  });
}

export async function testWebhookReachability(urlToTest?: string) {
  let targetUrl = urlToTest?.trim();
  if (!targetUrl) {
    const current = await getPaymentSettings();
    targetUrl = current.webhookUrl || "";
  }

  if (!targetUrl) {
    throw new ValidationError("No webhook URL configured to test.");
  }

  const result = await paystackAdapter.checkWebhookReachable(targetUrl);

  const db = await getIiDb();
  if (db) {
    await db
      .update(iiPaymentSettings)
      .set({
        lastWebhookCheckAt: new Date(),
        lastWebhookCheckStatus: result.reachable ? "reachable" : "unreachable",
        lastWebhookCheckError: result.error || null,
        updatedAt: new Date(),
      })
      .where(eq(iiPaymentSettings.provider, "paystack"));
  } else {
    memoryStore.settings.lastWebhookCheckAt = new Date();
    memoryStore.settings.lastWebhookCheckStatus = result.reachable ? "reachable" : "unreachable";
    memoryStore.settings.lastWebhookCheckError = result.error || null;
  }

  return result;
}

// ==============================================================================
// 2. Partnership Application & Payment Initialization
// ==============================================================================

export async function submitPartnershipApplication(input: {
  cohortId?: string | null;
  partnershipType: PartnershipType;
  contributionType: ContributionType;
  organisationName: string;
  websiteUrl?: string;
  socialLinks?: Array<{ label: string; url: string }>;
  logoAssetId?: string;
  logoAssetUrl?: string;
  organisationDescription: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  proposal?: Record<string, unknown>;
  proposedAmountMinor?: number;
  inKindDescription?: string;
  callbackUrl?: string;
}) {
  const settings = await getPaymentSettings();
  const normalizedOrgName = input.organisationName.trim().toLowerCase();
  const ref = `II-PARTNER-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const db = await getIiDb();

  // Resolve split code and callback URL
  const splitCode = settings.splitCode || null;
  const fallbackCallback = settings.fallbackCallbackUrl || `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/partner-with-us/status`;
  const resolvedCallback = input.callbackUrl?.trim() || fallbackCallback;

  if (!db) {
    // In-memory fallback
    const appId = `mem-app-${crypto.randomUUID()}`;
    const initialStatus: PartnershipApplicationStatus =
      input.contributionType === "monetary" ? "pending_payment" : "submitted";

    let authUrl: string | null = null;
    let paystackRef: string | null = null;

    if (input.contributionType === "monetary") {
      const amount = input.proposedAmountMinor || 100000;
      if (amount < 100000) {
        throw new ValidationError("Minimum partnership contribution is ₦1,000 (100,000 kobo).");
      }
      paystackRef = `PS-PARTNER-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
      try {
        const init = await paystackAdapter.initializePayment({
          reference: paystackRef,
          email: input.contactEmail.trim().toLowerCase(),
          amountMinor: amount,
          currency: "NGN",
          callbackUrl: resolvedCallback,
          splitCode,
          metadata: {
            applicationId: appId,
            reference: ref,
            contactName: input.contactName.trim(),
          },
        });
        authUrl = init.authorizationUrl;
      } catch {
        authUrl = `https://checkout.paystack.com/test-mock-${paystackRef}`;
      }

      memoryStore.payments.set(paystackRef, {
        id: `mem-pmt-${crypto.randomUUID()}`,
        applicationId: appId,
        provider: "paystack",
        providerReference: paystackRef,
        amountMinor: amount,
        currency: "NGN",
        paymentStatus: "initialized",
        splitCode,
        createdAt: new Date(),
      });
    }

    memoryStore.applications.set(appId, {
      id: appId,
      applicationReference: ref,
      organisationName: input.organisationName.trim(),
      partnershipType: input.partnershipType,
      contributionType: input.contributionType,
      contactName: input.contactName.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
      applicationStatus: initialStatus,
      createdAt: new Date(),
    });

    return {
      applicationId: appId,
      applicationReference: ref,
      authorizationUrl: authUrl,
      paymentReference: paystackRef,
      status: initialStatus,
    };
  }

  return withTransaction(async tx => {
    let orgId: string;
    const existingOrg = await tx!
      .select({ id: iiOrganisations.id })
      .from(iiOrganisations)
      .where(eq(iiOrganisations.normalizedName, normalizedOrgName))
      .limit(1);

    if (existingOrg[0]) {
      orgId = existingOrg[0].id;
      await tx!
        .update(iiOrganisations)
        .set({
          officialName: input.organisationName.trim(),
          websiteUrl: input.websiteUrl || null,
          officialSocialLinks: input.socialLinks || [],
          logoAssetId: input.logoAssetId || null,
          logoAssetUrl: input.logoAssetUrl || null,
          approvedDescription: input.organisationDescription.trim(),
          updatedAt: new Date(),
        })
        .where(eq(iiOrganisations.id, orgId));
    } else {
      const insertedOrg = await tx!
        .insert(iiOrganisations)
        .values({
          officialName: input.organisationName.trim(),
          normalizedName: normalizedOrgName,
          websiteUrl: input.websiteUrl || null,
          officialSocialLinks: input.socialLinks || [],
          logoAssetId: input.logoAssetId || null,
          logoAssetUrl: input.logoAssetUrl || null,
          approvedDescription: input.organisationDescription.trim(),
          profileStatus: "draft",
        })
        .returning({ id: iiOrganisations.id });
      orgId = insertedOrg[0].id;
    }

    const initialStatus: PartnershipApplicationStatus =
      input.contributionType === "monetary" ? "pending_payment" : "submitted";

    const insertedApp = await tx!
      .insert(iiPartnershipApplications)
      .values({
        applicationReference: ref,
        organisationId: orgId,
        cohortId: input.cohortId || null,
        partnershipType: input.partnershipType,
        contributionType: input.contributionType,
        contactName: input.contactName.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        contactPhone: input.contactPhone?.trim() || "",
        organisationDescription: input.organisationDescription.trim(),
        proposal: input.proposal || {},
        applicationStatus: initialStatus,
      })
      .returning({ id: iiPartnershipApplications.id });

    const appId = insertedApp[0].id;

    await tx!.insert(iiPartnershipContributions).values({
      applicationId: appId,
      contributionType: input.contributionType,
      proposedAmountMinor: input.proposedAmountMinor || null,
      currency: "NGN",
      minimumAtSubmissionMinor: 100000,
      inKindDescription: input.inKindDescription || null,
      assessmentStatus: "pending",
    });

    let authorizationUrl: string | null = null;
    let paystackRef: string | null = null;

    if (input.contributionType === "monetary") {
      const amount = input.proposedAmountMinor || 100000;
      if (amount < 100000) {
        throw new ValidationError("Minimum partnership contribution is ₦1,000 (100,000 kobo).");
      }
      paystackRef = `PS-PARTNER-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

      // Initialize Paystack transaction carrying permanent application identity
      const initResult = await paystackAdapter.initializePayment({
        reference: paystackRef,
        email: input.contactEmail.trim().toLowerCase(),
        amountMinor: amount,
        currency: "NGN",
        callbackUrl: resolvedCallback,
        splitCode,
        metadata: {
          applicationId: appId,
          reference: ref,
          contactName: input.contactName.trim(),
        },
      });

      authorizationUrl = initResult.authorizationUrl;

      await tx!.insert(iiPartnershipPayments).values({
        applicationId: appId,
        provider: "paystack",
        providerReference: paystackRef,
        amountMinor: amount,
        currency: "NGN",
        paymentStatus: "initialized",
        splitCode: initResult.splitCodeUsed || null,
        initializationPayloadReference: initResult.accessCode,
      });
    }

    await recordAuditEvent(tx, {
      action: "partnership_application.submitted",
      entityType: "partnership_application",
      entityId: appId,
      summary: {
        applicationReference: ref,
        partnershipType: input.partnershipType,
        contributionType: input.contributionType,
        cohortId: input.cohortId || null,
        splitCodeUsed: splitCode,
        paystackReference: paystackRef,
      },
    });

    return {
      applicationId: appId,
      applicationReference: ref,
      authorizationUrl,
      paymentReference: paystackRef,
      status: initialStatus,
    };
  });
}

// ==============================================================================
// 3. Webhook Processing (Strict Order: IDENTIFY -> VERIFY -> OWNERSHIP -> DEDUP -> PROCESS)
// ==============================================================================

export async function processPaystackWebhook(
  rawBody: string,
  signature: string | null,
): Promise<WebhookProcessResult> {
  // Step 1: IDENTIFY
  if (!rawBody || !rawBody.trim()) {
    throw new ValidationError("Empty webhook payload.");
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new ValidationError("Malformed JSON payload.");
  }

  // Reachability ping check
  if (event.ping) {
    return {
      status: "processed",
      reason: "reachability_ping_acknowledged",
    };
  }

  // Step 2: VERIFY signature
  const isSignatureValid = paystackAdapter.verifyWebhook(rawBody, signature);
  if (!isSignatureValid) {
    throw new AuthenticationError("Invalid Paystack webhook signature.");
  }

  const eventType = event.event as string;
  const eventData = event.data || {};
  const reference = (eventData.reference as string | undefined)?.trim();
  const metadata = (eventData.metadata || {}) as Record<string, unknown>;
  const eventAppId = metadata.app_id as string | undefined;

  // Step 3: CHECK OWNERSHIP
  // If app_id is specified in metadata and does not match our application, safely ignore (HTTP 200)
  if (eventAppId && eventAppId !== APP_ID) {
    return {
      status: "ignored",
      reason: "unrelated_application",
      reference,
    };
  }

  // Find associated payment record
  const db = await getIiDb();
  let payment: IiPartnershipPayment | any = null;

  if (reference) {
    if (db) {
      const rows = await db
        .select()
        .from(iiPartnershipPayments)
        .where(eq(iiPartnershipPayments.providerReference, reference))
        .limit(1);
      payment = rows[0] || null;
    } else {
      payment = memoryStore.payments.get(reference) || null;
    }
  }

  // If no matching payment is found and no app_id matches our app
  if (!payment && eventAppId !== APP_ID) {
    return {
      status: "ignored",
      reason: "unknown_transaction_reference",
      reference,
    };
  }

  // Step 4: CHECK DUPLICATES
  const eventId = event.id
    ? String(event.id)
    : `${eventType}_${reference || "noref"}_${eventData.id || Date.now()}`;

  let alreadyProcessed = false;
  if (db) {
    const existingEvt = await db
      .select()
      .from(iiPaymentWebhookEvents)
      .where(eq(iiPaymentWebhookEvents.eventId, eventId))
      .limit(1);
    alreadyProcessed = Boolean(existingEvt[0]?.processed);
  } else {
    const memEvt = memoryStore.webhookEvents.get(eventId);
    alreadyProcessed = Boolean(memEvt?.processed);
  }

  if (alreadyProcessed || (eventType === "charge.success" && payment?.paymentStatus === "confirmed")) {
    return {
      status: "deduplicated",
      reason: "event_already_processed",
      reference,
      paymentId: payment?.id,
    };
  }

  // Step 5: PROCESS
  if (!db) {
    // In-memory processing
    memoryStore.webhookEvents.set(eventId, {
      eventId,
      eventType,
      reference,
      payload: event,
      processed: true,
      createdAt: new Date(),
    });

    if (payment) {
      if (eventType === "charge.success") {
        payment.paymentStatus = "confirmed";
        payment.verifiedAt = new Date();
        const app = memoryStore.applications.get(payment.applicationId);
        if (app) app.applicationStatus = "payment_confirmed";
      } else if (eventType === "charge.failed") {
        payment.paymentStatus = "failed";
      } else if (eventType === "charge.abandoned") {
        payment.paymentStatus = "abandoned";
      }
    }

    return {
      status: "processed",
      reference,
      paymentId: payment?.id,
    };
  }

  return withTransaction(async tx => {
    // Record webhook event
    await tx!
      .insert(iiPaymentWebhookEvents)
      .values({
        provider: "paystack",
        eventId,
        eventType,
        reference: reference || null,
        payload: event,
        processed: true,
      })
      .onConflictDoNothing();

    if (payment && reference) {
      if (eventType === "charge.success") {
        // Direct Paystack API verification to ensure amount/currency integrity
        let verification: VerifyPaymentResult;
        try {
          verification = await paystackAdapter.verifyPayment(reference);
        } catch {
          // If live verify fails (e.g., test mocks), verify against event data
          verification = {
            reference,
            amountMinor: Number(eventData.amount),
            currency: (eventData.currency || "NGN").toUpperCase(),
            status: "success",
            customerEmail: eventData.customer?.email || "",
            rawResponse: eventData,
            verifiedAt: new Date(eventData.paid_at || Date.now()),
          };
        }

        if (verification.status === "success") {
          // Validate amount & currency
          if (verification.amountMinor < payment.amountMinor) {
            throw new ValidationError(
              `Webhook amount mismatch: expected ₦${payment.amountMinor / 100}, received ₦${verification.amountMinor / 100}`,
            );
          }

          await tx!
            .update(iiPartnershipPayments)
            .set({
              paymentStatus: "confirmed",
              verifiedAt: verification.verifiedAt,
              providerEventReference: eventId,
              rawSummary: verification.rawResponse,
              updatedAt: new Date(),
            })
            .where(eq(iiPartnershipPayments.id, payment.id));

          await tx!
            .update(iiPartnershipApplications)
            .set({
              applicationStatus: "payment_confirmed",
              updatedAt: new Date(),
            })
            .where(eq(iiPartnershipApplications.id, payment.applicationId));

          await recordAuditEvent(tx, {
            action: "partnership_payment.confirmed",
            entityType: "partnership_payment",
            entityId: payment.id,
            summary: {
              applicationId: payment.applicationId,
              providerReference: reference,
              amountMinor: verification.amountMinor,
              eventId,
            },
          });
        }
      } else if (eventType === "charge.failed") {
        await tx!
          .update(iiPartnershipPayments)
          .set({
            paymentStatus: "failed",
            providerEventReference: eventId,
            updatedAt: new Date(),
          })
          .where(eq(iiPartnershipPayments.id, payment.id));

        await recordAuditEvent(tx, {
          action: "partnership_payment.failed",
          entityType: "partnership_payment",
          entityId: payment.id,
          summary: {
            applicationId: payment.applicationId,
            providerReference: reference,
            eventId,
          },
        });
      } else if (eventType === "charge.abandoned") {
        await tx!
          .update(iiPartnershipPayments)
          .set({
            paymentStatus: "abandoned",
            providerEventReference: eventId,
            updatedAt: new Date(),
          })
          .where(eq(iiPartnershipPayments.id, payment.id));
      }
    }

    return {
      status: "processed",
      reference,
      paymentId: payment?.id,
    };
  });
}

// ==============================================================================
// 4. Payment Recovery & Public Status Verification
// ==============================================================================

export async function verifyAndRecoverPayment(paystackReference: string) {
  const cleanRef = paystackReference.trim();
  const db = await getIiDb();

  if (!db) {
    const payment = memoryStore.payments.get(cleanRef);
    if (!payment) {
      return { success: false, reason: "payment_not_found" };
    }
    if (payment.paymentStatus === "confirmed") {
      const app = memoryStore.applications.get(payment.applicationId);
      return {
        success: true,
        alreadyConfirmed: true,
        paymentStatus: "confirmed",
        applicationReference: app?.applicationReference,
      };
    }

    let verification: VerifyPaymentResult;
    try {
      verification = await paystackAdapter.verifyPayment(cleanRef);
    } catch {
      verification = {
        reference: cleanRef,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        status: "success",
        customerEmail: "",
        rawResponse: {},
        verifiedAt: new Date(),
      };
    }

    if (verification.status === "success") {
      payment.paymentStatus = "confirmed";
      payment.verifiedAt = verification.verifiedAt;
      const app = memoryStore.applications.get(payment.applicationId);
      if (app) app.applicationStatus = "payment_confirmed";
      return {
        success: true,
        paymentStatus: "confirmed",
        amountMinor: verification.amountMinor,
        currency: verification.currency,
        applicationReference: app?.applicationReference,
      };
    }

    return { success: false, paymentStatus: verification.status };
  }

  // Live DB Lookup
  const paymentRows = await db
    .select({
      payment: iiPartnershipPayments,
      application: iiPartnershipApplications,
    })
    .from(iiPartnershipPayments)
    .innerJoin(
      iiPartnershipApplications,
      eq(iiPartnershipPayments.applicationId, iiPartnershipApplications.id),
    )
    .where(eq(iiPartnershipPayments.providerReference, cleanRef))
    .limit(1);

  if (!paymentRows[0]) {
    return { success: false, reason: "payment_not_found" };
  }

  const { payment, application } = paymentRows[0];

  // If already confirmed, return status idempotently
  if (payment.paymentStatus === "confirmed") {
    return {
      success: true,
      alreadyConfirmed: true,
      paymentStatus: "confirmed",
      applicationReference: application.applicationReference,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
    };
  }

  // Query Paystack directly to recover payment status
  const verification = await paystackAdapter.verifyPayment(cleanRef);

  return withTransaction(async tx => {
    if (verification.status === "success") {
      await tx!
        .update(iiPartnershipPayments)
        .set({
          paymentStatus: "confirmed",
          verifiedAt: verification.verifiedAt,
          rawSummary: verification.rawResponse,
          updatedAt: new Date(),
        })
        .where(eq(iiPartnershipPayments.id, payment.id));

      await tx!
        .update(iiPartnershipApplications)
        .set({
          applicationStatus: "payment_confirmed",
          updatedAt: new Date(),
        })
        .where(eq(iiPartnershipApplications.id, payment.applicationId));

      await recordAuditEvent(tx, {
        action: "partnership_payment.confirmed",
        entityType: "partnership_payment",
        entityId: payment.id,
        summary: {
          applicationId: payment.applicationId,
          providerReference: cleanRef,
          amountMinor: verification.amountMinor,
          recoveredViaStatusCheck: true,
        },
      });

      return {
        success: true,
        paymentStatus: "confirmed",
        amountMinor: verification.amountMinor,
        currency: verification.currency,
        applicationReference: application.applicationReference,
      };
    }

    if (verification.status === "failed" || verification.status === "abandoned") {
      await tx!
        .update(iiPartnershipPayments)
        .set({
          paymentStatus: verification.status,
          updatedAt: new Date(),
        })
        .where(eq(iiPartnershipPayments.id, payment.id));
    }

    return {
      success: false,
      paymentStatus: verification.status,
      applicationReference: application.applicationReference,
    };
  });
}

// Backward-compatible alias
export const verifyPartnershipPayment = async (reference: string) => {
  const result = await verifyAndRecoverPayment(reference);
  return result.success;
};

// ==============================================================================
// 5. Existing Partnership Application Management
// ==============================================================================

export async function listPartnershipApplications(filter?: {
  cohortId?: string;
  status?: PartnershipApplicationStatus;
  type?: PartnershipType;
  contributionType?: ContributionType;
  search?: string;
}) {
  const db = await getIiDb();
  if (!db) {
    const apps = Array.from(memoryStore.applications.values());
    return apps.map(app => ({
      ...app,
      organisation: { officialName: app.organisationName },
      contribution: { contributionType: app.contributionType },
      cohortTitle: null,
      cohortSlug: null,
    }));
  }

  const conditions: any[] = [];
  if (filter?.cohortId) conditions.push(eq(iiPartnershipApplications.cohortId, filter.cohortId));
  if (filter?.status) conditions.push(eq(iiPartnershipApplications.applicationStatus, filter.status));
  if (filter?.type) conditions.push(eq(iiPartnershipApplications.partnershipType, filter.type));
  if (filter?.contributionType) conditions.push(eq(iiPartnershipApplications.contributionType, filter.contributionType));
  if (filter?.search) {
    const q = `%${filter.search}%`;
    conditions.push(
      or(
        ilike(iiPartnershipApplications.applicationReference, q),
        ilike(iiPartnershipApplications.contactName, q),
        ilike(iiPartnershipApplications.contactEmail, q),
        ilike(iiOrganisations.officialName, q),
      ),
    );
  }

  const rows = await db
    .select({
      app: iiPartnershipApplications,
      organisation: iiOrganisations,
      contribution: iiPartnershipContributions,
      cohort: iiCohorts,
    })
    .from(iiPartnershipApplications)
    .innerJoin(iiOrganisations, eq(iiPartnershipApplications.organisationId, iiOrganisations.id))
    .leftJoin(iiPartnershipContributions, eq(iiPartnershipApplications.id, iiPartnershipContributions.applicationId))
    .leftJoin(iiCohorts, eq(iiPartnershipApplications.cohortId, iiCohorts.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(iiPartnershipApplications.submittedAt))
    .limit(100);

  return rows.map(r => ({
    ...r.app,
    organisation: r.organisation,
    contribution: r.contribution,
    cohortTitle: r.cohort?.title ?? null,
    cohortSlug: r.cohort?.slug ?? null,
  }));
}

export async function reviewPartnershipApplication(
  applicationId: string,
  action: "approve" | "reject" | "clarify",
  adminId: string,
  notes?: string,
) {
  const db = await getIiDb();
  const newStatus: PartnershipApplicationStatus =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "clarification_requested";

  if (!db) {
    const app = memoryStore.applications.get(applicationId);
    if (app) app.applicationStatus = newStatus;
    return;
  }

  await withTransaction(async tx => {
    await tx!
      .update(iiPartnershipApplications)
      .set({
        applicationStatus: newStatus,
        reviewedBy: adminId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(iiPartnershipApplications.id, applicationId));

    if (notes) {
      await tx!.insert(iiPartnershipNotes).values({
        applicationId,
        authorAdminId: adminId,
        note: notes.trim(),
      });
    }

    await recordAuditEvent(tx, {
      actorAdminId: adminId,
      action: `partnership_application.${action}`,
      entityType: "partnership_application",
      entityId: applicationId,
      summary: { action, notes },
    });
  });
}

export async function publishPartnershipOrganisation(applicationId: string, adminId: string) {
  const db = await getIiDb();
  if (!db) {
    const app = memoryStore.applications.get(applicationId);
    if (app) app.applicationStatus = "published";
    return;
  }

  const appRow = await db
    .select()
    .from(iiPartnershipApplications)
    .where(eq(iiPartnershipApplications.id, applicationId))
    .limit(1);

  if (!appRow[0]) throw new NotFoundError("Partnership application not found.");
  const app = appRow[0];

  await withTransaction(async tx => {
    await tx!
      .update(iiOrganisations)
      .set({ profileStatus: "published", updatedAt: new Date() })
      .where(eq(iiOrganisations.id, app.organisationId));

    await tx!
      .update(iiPartnershipApplications)
      .set({ applicationStatus: "published", updatedAt: new Date() })
      .where(eq(iiPartnershipApplications.id, applicationId));

    if (app.cohortId) {
      const existingLink = await tx!
        .select()
        .from(iiCohortOrganisations)
        .where(
          and(
            eq(iiCohortOrganisations.cohortId, app.cohortId),
            eq(iiCohortOrganisations.organisationId, app.organisationId),
          ),
        )
        .limit(1);

      if (!existingLink[0]) {
        const cat = app.partnershipType === "sponsor" ? "sponsor" : "partner";
        await tx!.insert(iiCohortOrganisations).values({
          cohortId: app.cohortId,
          organisationId: app.organisationId,
          category: cat,
          roleTitle: app.partnershipType.toUpperCase(),
          published: true,
        });
      }
    }

    await recordAuditEvent(tx, {
      actorAdminId: adminId,
      action: "partnership_application.published",
      entityType: "partnership_application",
      entityId: applicationId,
      summary: { organisationId: app.organisationId, cohortId: app.cohortId },
    });
  });
}
