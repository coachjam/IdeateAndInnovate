import crypto from "node:crypto";
import { and, asc, eq, lte, or } from "drizzle-orm";
import { getIiDb, type IiTxOrDb } from "../../shared/db";
import {
  iiOutboxEvents,
  type IiOutboxEvent,
} from "../../shared/db/schema/ii";
import { logStructuredEvent } from "../../shared/logging";
import { formatInCohortTimezone } from "../../shared/validation/timezone";
import { getIiMemoryStore } from "../administration/memoryStore";
import { sendConfiguredEmail } from "../../../server/mailer";
import {
  DEFAULT_HTML,
  escapeHtml,
  textToEmailHtml,
} from "../../../server/email";

export type RegistrationOutboxEventType =
  | "registration.accepted"
  | "registration.submitted"
  | "registration.rejected"
  | "registration.waitlisted"
  | "registration.withdrawn";

export type RegistrationOutboxPayload = {
  registrationId: string;
  registrationReference: string;
  cohortId: string;
  cohortSlug: string;
  cohortTitle: string;
  cohortTimezone: string;
  startsAtIso: string | null;
  participantName: string;
  participantEmail: string;
  status: string;
  reviewNote?: string;
  officialGroupLink?: string | null;
  officialChannelLink?: string | null;
};

export type EnqueueOutboxInput = {
  eventType: RegistrationOutboxEventType | string;
  payloadVersion?: number;
  payload: Record<string, unknown>;
  idempotencyKey: string;
};

export type EmailSenderFn = (input: {
  category: string;
  idempotencyKey: string;
  recipient: string;
  subject: string;
  body: string;
  html: string;
}) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;

const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [30_000, 120_000, 600_000, 1_800_000, 3_600_000];

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function buildRegistrationEmailContent(
  eventType: string,
  payload: RegistrationOutboxPayload,
): {
  category: string;
  subject: string;
  text: string;
  html: string;
} {
  const safeName = escapeHtml(payload.participantName || "Participant");
  const safeTitle = escapeHtml(payload.cohortTitle || "IDEATE & INNOVATE");
  const safeRef = escapeHtml(payload.registrationReference);
  const scheduleDisplay = payload.startsAtIso
    ? formatInCohortTimezone(payload.startsAtIso, payload.cohortTimezone || "Africa/Lagos")
    : "Schedule to be announced";
  const safeSchedule = escapeHtml(scheduleDisplay);
  const safeNote = payload.reviewNote ? escapeHtml(payload.reviewNote) : "";
  const groupUrl = safeHttpUrl(payload.officialGroupLink);
  const channelUrl = safeHttpUrl(payload.officialChannelLink);

  if (eventType === "registration.accepted") {
    const linksText = [
      groupUrl ? `Official Cohort Group: ${groupUrl}` : "",
      channelUrl ? `Official Cohort Channel: ${channelUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const text = [
      `Hello ${payload.participantName || "Participant"},`,
      ``,
      `Your registration for ${payload.cohortTitle} is confirmed.`,
      `Registration Reference: ${payload.registrationReference}`,
      `Status: Accepted`,
      `Cohort Schedule: ${scheduleDisplay} (${payload.cohortTimezone})`,
      linksText ? `\n${linksText}` : "",
      payload.reviewNote ? `\nReviewer Note: ${payload.reviewNote}` : "",
      ``,
      `Welcome to IDEATE & INNOVATE — organised by Aurelith.`,
    ]
      .filter(Boolean)
      .join("\n");

    const linksHtml =
      groupUrl || channelUrl
        ? `<div style="margin:20px 0;padding:16px;background:#0a1120;border:1px solid #263650;border-radius:10px">` +
          `<p style="margin:0 0 10px;font-weight:600;color:#cedaff">Official Cohort Channels</p>` +
          (groupUrl
            ? `<p style="margin:0 0 8px"><a href="${escapeHtml(groupUrl)}" style="color:#93c5fd">Join Official Cohort Group</a></p>`
            : "") +
          (channelUrl
            ? `<p style="margin:0"><a href="${escapeHtml(channelUrl)}" style="color:#93c5fd">Join Official Cohort Channel</a></p>`
            : "") +
          `</div>`
        : "";

    const bodyHtml =
      `<h2 style="margin:0 0 12px;color:#ffffff">You're Confirmed for ${safeTitle}</h2>` +
      `<p style="margin:0 0 16px;line-height:1.65">Hello ${safeName}, your spot in <strong>${safeTitle}</strong> has been accepted.</p>` +
      `<p style="margin:0 0 8px"><strong>Registration Reference:</strong> <code>${safeRef}</code></p>` +
      `<p style="margin:0 0 8px"><strong>Status:</strong> Accepted</p>` +
      `<p style="margin:0 0 16px"><strong>Schedule:</strong> ${safeSchedule} (${escapeHtml(payload.cohortTimezone)})</p>` +
      (safeNote
        ? `<p style="margin:0 0 16px;color:#cbd5e1"><strong>Note from team:</strong> ${safeNote}</p>`
        : "") +
      linksHtml +
      `<p style="margin:16px 0 0;color:#94a3b8;font-size:13px">IDEATE &amp; INNOVATE — Organised by Aurelith.</p>`;

    return {
      category: "ACCEPTANCE",
      subject: `Confirmed: ${payload.cohortTitle} (${payload.registrationReference})`,
      text,
      html: DEFAULT_HTML(bodyHtml),
    };
  }

  if (eventType === "registration.submitted") {
    const text = [
      `Hello ${payload.participantName || "Participant"},`,
      ``,
      `We have received your registration for ${payload.cohortTitle}.`,
      `Registration Reference: ${payload.registrationReference}`,
      `Status: Pending Review`,
      ``,
      `Our cohort team will review your submission and send an update by email.`,
      `IDEATE & INNOVATE — organised by Aurelith.`,
    ].join("\n");

    const bodyHtml =
      `<h2 style="margin:0 0 12px;color:#ffffff">Registration Received</h2>` +
      `<p style="margin:0 0 16px;line-height:1.65">Hello ${safeName}, thank you for registering for <strong>${safeTitle}</strong>.</p>` +
      `<p style="margin:0 0 8px"><strong>Registration Reference:</strong> <code>${safeRef}</code></p>` +
      `<p style="margin:0 0 16px"><strong>Status:</strong> Pending Review</p>` +
      `<p style="margin:0 0 16px;line-height:1.65">You will receive another email as soon as our team reviews your application.</p>` +
      `<p style="margin:16px 0 0;color:#94a3b8;font-size:13px">IDEATE &amp; INNOVATE — Organised by Aurelith.</p>`;

    return {
      category: "CONFIRMATION",
      subject: `Registration Received: ${payload.cohortTitle} (${payload.registrationReference})`,
      text,
      html: DEFAULT_HTML(bodyHtml),
    };
  }

  const friendlyStatus =
    eventType === "registration.waitlisted"
      ? "Waitlisted"
      : eventType === "registration.withdrawn"
        ? "Withdrawn"
        : "Not Selected";

  const text = [
    `Hello ${payload.participantName || "Participant"},`,
    ``,
    `There is an update on your registration for ${payload.cohortTitle}.`,
    `Registration Reference: ${payload.registrationReference}`,
    `Status: ${friendlyStatus}`,
    payload.reviewNote ? `Note: ${payload.reviewNote}` : "",
    ``,
    `IDEATE & INNOVATE — organised by Aurelith.`,
  ]
    .filter(Boolean)
    .join("\n");

  const bodyHtml = textToEmailHtml(text);

  return {
    category: "DECISION",
    subject: `Registration Update: ${payload.cohortTitle} (${payload.registrationReference})`,
    text,
    html: DEFAULT_HTML(bodyHtml),
  };
}

export async function enqueueOutboxEvent(
  txOrNull: IiTxOrDb | null,
  input: EnqueueOutboxInput,
): Promise<IiOutboxEvent> {
  const now = new Date();
  const payloadVersion = input.payloadVersion ?? 1;

  if (!txOrNull) {
    const store = getIiMemoryStore();
    const existing = store.outboxEvents.find(
      ev => ev.idempotencyKey === input.idempotencyKey,
    );
    if (existing) return existing;

    const record: IiOutboxEvent = {
      id: crypto.randomUUID(),
      eventType: input.eventType,
      payloadVersion,
      payload: input.payload,
      idempotencyKey: input.idempotencyKey,
      status: "pending",
      attemptCount: 0,
      nextAttemptAt: now,
      claimedBy: null,
      claimedAt: null,
      lastError: null,
      createdAt: now,
      completedAt: null,
    };
    store.outboxEvents.push(record);
    return record;
  }

  const [existing] = await txOrNull
    .select()
    .from(iiOutboxEvents)
    .where(eq(iiOutboxEvents.idempotencyKey, input.idempotencyKey))
    .limit(1);
  if (existing) return existing;

  const [inserted] = await txOrNull
    .insert(iiOutboxEvents)
    .values({
      eventType: input.eventType,
      payloadVersion,
      payload: input.payload,
      idempotencyKey: input.idempotencyKey,
      status: "pending",
      attemptCount: 0,
      nextAttemptAt: now,
    })
    .returning();

  return inserted;
}

const defaultEmailSender: EmailSenderFn = async input =>
  sendConfiguredEmail({
    category: input.category,
    idempotencyKey: input.idempotencyKey,
    recipient: input.recipient,
    subject: input.subject,
    body: input.body,
    html: input.html,
  });

export type CertificateOutboxPayload = {
  certificateRecordId: string;
  certificateId: string;
  cohortId: string;
  cohortSlug: string;
  cohortTitle: string;
  participantName: string;
  participantEmail: string;
  retrievalPath: string;
  verifyPath: string;
  reason?: string;
};

export function buildCertificateEmailContent(
  eventType: string,
  payload: CertificateOutboxPayload,
): {
  category: string;
  subject: string;
  text: string;
  html: string;
} {
  const safeName = escapeHtml(payload.participantName || "Participant");
  const safeTitle = escapeHtml(payload.cohortTitle || "IDEATE & INNOVATE");
  const safeCertId = escapeHtml(payload.certificateId);
  const isReissue = eventType === "certificate.reissued";
  const heading = isReissue
    ? `Updated Certificate Issued — ${safeTitle}`
    : `Your Certificate for ${safeTitle} Is Ready`;

  const text = [
    `Hello ${payload.participantName || "Participant"},`,
    ``,
    isReissue
      ? `Your corrected certificate for ${payload.cohortTitle} has been reissued and replaces any previous version.`
      : `Congratulations on completing ${payload.cohortTitle}! Your official certificate has been issued.`,
    `Unique Certificate ID: ${payload.certificateId}`,
    `Retrieve Certificate: ${payload.retrievalPath}`,
    `Verify Certificate: ${payload.verifyPath}`,
    isReissue && payload.reason ? `Correction Note: ${payload.reason}` : "",
    ``,
    `Keep your Unique Certificate ID safe — both your full name and Certificate ID are required to download your certificate.`,
    `IDEATE & INNOVATE — organised by Aurelith.`,
  ]
    .filter(Boolean)
    .join("\n");

  const bodyHtml =
    `<h2 style="margin:0 0 12px;color:#ffffff">${heading}</h2>` +
    `<p style="margin:0 0 16px;line-height:1.65">Hello ${safeName}, ${
      isReissue
        ? `a corrected official certificate for <strong>${safeTitle}</strong> has been issued (your prior record has been superseded).`
        : `your official certificate for <strong>${safeTitle}</strong> has been issued.`
    }</p>` +
    `<div style="margin:20px 0;padding:16px;background:#0a1120;border:1px solid #263650;border-radius:10px">` +
    `<p style="margin:0 0 8px;color:#cedaff;font-weight:600">Unique Certificate ID</p>` +
    `<p style="margin:0;font-size:18px;font-family:monospace;color:#ffffff"><strong>${safeCertId}</strong></p>` +
    `</div>` +
    `<p style="margin:0 0 8px;line-height:1.65">To retrieve your certificate after release, visit <strong>${escapeHtml(payload.retrievalPath)}</strong> and enter your Full Name alongside your Unique Certificate ID.</p>` +
    `<p style="margin:16px 0 0;color:#94a3b8;font-size:13px">IDEATE &amp; INNOVATE — Organised by Aurelith.</p>`;

  return {
    category: isReissue ? "CERTIFICATE_REISSUED" : "CERTIFICATE_ISSUED",
    subject: isReissue
      ? `Updated Certificate Issued: ${payload.cohortTitle} (${payload.certificateId})`
      : `Your Certificate ID: ${payload.cohortTitle} (${payload.certificateId})`,
    text,
    html: DEFAULT_HTML(bodyHtml),
  };
}

async function executeOutboxDelivery(
  event: IiOutboxEvent,
  sender: EmailSenderFn = defaultEmailSender,
): Promise<{ status: "completed" | "failed" | "dead_letter"; error?: string }> {
  const rawPayload = event.payload as Record<string, unknown> | null;
  const recipientEmail =
    typeof rawPayload?.participantEmail === "string"
      ? rawPayload.participantEmail
      : "";
  if (!rawPayload || !recipientEmail) {
    return {
      status: "dead_letter",
      error: "Missing participant recipient email in outbox payload.",
    };
  }

  const emailContent = event.eventType.startsWith("certificate.")
    ? buildCertificateEmailContent(
        event.eventType,
        rawPayload as unknown as CertificateOutboxPayload,
      )
    : buildRegistrationEmailContent(
        event.eventType,
        rawPayload as unknown as RegistrationOutboxPayload,
      );
  const result = await sender({
    category: emailContent.category,
    idempotencyKey: event.idempotencyKey,
    recipient: recipientEmail,
    subject: emailContent.subject,
    body: emailContent.text,
    html: emailContent.html,
  });

  if (result.ok) {
    return { status: "completed" };
  }

  const nextAttemptNumber = event.attemptCount + 1;
  return {
    status: nextAttemptNumber >= MAX_ATTEMPTS ? "dead_letter" : "failed",
    error: result.error,
  };
}

export async function processOutboxEventById(
  eventId: string,
  options?: { workerId?: string; sender?: EmailSenderFn },
): Promise<IiOutboxEvent | null> {
  const workerId = options?.workerId ?? `inline-${process.pid}`;
  const sender = options?.sender ?? defaultEmailSender;
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const event = store.outboxEvents.find(ev => ev.id === eventId);
    if (!event) return null;
    if (event.status === "completed" || event.status === "dead_letter") {
      return event;
    }

    event.status = "processing";
    event.claimedBy = workerId;
    event.claimedAt = now;

    const outcome = await executeOutboxDelivery(event, sender);
    event.attemptCount += 1;

    if (outcome.status === "completed") {
      event.status = "completed";
      event.completedAt = new Date();
      event.lastError = null;
    } else {
      event.status = outcome.status;
      event.lastError = outcome.error ?? "Delivery failed";
      const delayMs =
        BACKOFF_MS[Math.min(event.attemptCount - 1, BACKOFF_MS.length - 1)] ??
        3_600_000;
      event.nextAttemptAt = new Date(Date.now() + delayMs);
    }
    return event;
  }

  const [claimed] = await db
    .update(iiOutboxEvents)
    .set({
      status: "processing",
      claimedBy: workerId,
      claimedAt: now,
    })
    .where(
      and(
        eq(iiOutboxEvents.id, eventId),
        or(
          eq(iiOutboxEvents.status, "pending"),
          eq(iiOutboxEvents.status, "failed"),
        ),
      ),
    )
    .returning();

  if (!claimed) {
    const [existing] = await db
      .select()
      .from(iiOutboxEvents)
      .where(eq(iiOutboxEvents.id, eventId))
      .limit(1);
    return existing ?? null;
  }

  const outcome = await executeOutboxDelivery(claimed, sender);
  const nextAttemptCount = claimed.attemptCount + 1;

  if (outcome.status === "completed") {
    const [done] = await db
      .update(iiOutboxEvents)
      .set({
        status: "completed",
        attemptCount: nextAttemptCount,
        completedAt: new Date(),
        lastError: null,
      })
      .where(eq(iiOutboxEvents.id, claimed.id))
      .returning();
    return done;
  }

  const delayMs =
    BACKOFF_MS[Math.min(nextAttemptCount - 1, BACKOFF_MS.length - 1)] ??
    3_600_000;
  const [failed] = await db
    .update(iiOutboxEvents)
    .set({
      status: outcome.status,
      attemptCount: nextAttemptCount,
      nextAttemptAt: new Date(Date.now() + delayMs),
      lastError: outcome.error ?? "Delivery failed",
    })
    .where(eq(iiOutboxEvents.id, claimed.id))
    .returning();

  logStructuredEvent({
    severity: "warn",
    module: "outbox",
    action: "outbox.delivery_retry_scheduled",
    entityRef: `${claimed.eventType}:${claimed.id}`,
    meta: {
      eventId: claimed.id,
      eventType: claimed.eventType,
      status: outcome.status,
      attemptCount: nextAttemptCount,
    },
  });

  return failed;
}

export async function dispatchPendingOutboxEvents(options?: {
  limit?: number;
  workerId?: string;
  sender?: EmailSenderFn;
}): Promise<{ processed: number; completed: number; failed: number }> {
  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 100);
  const db = await getIiDb();
  const now = new Date();
  let candidateIds: string[] = [];

  if (!db) {
    const store = getIiMemoryStore();
    candidateIds = store.outboxEvents
      .filter(
        ev =>
          (ev.status === "pending" || ev.status === "failed") &&
          ev.nextAttemptAt.getTime() <= now.getTime(),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit)
      .map(ev => ev.id);
  } else {
    const rows = await db
      .select({ id: iiOutboxEvents.id })
      .from(iiOutboxEvents)
      .where(
        and(
          or(
            eq(iiOutboxEvents.status, "pending"),
            eq(iiOutboxEvents.status, "failed"),
          ),
          lte(iiOutboxEvents.nextAttemptAt, now),
        ),
      )
      .orderBy(asc(iiOutboxEvents.createdAt))
      .limit(limit);
    candidateIds = rows.map(r => r.id);
  }

  let completed = 0;
  let failed = 0;

  for (const id of candidateIds) {
    const res = await processOutboxEventById(id, options);
    if (res?.status === "completed") completed += 1;
    else if (res) failed += 1;
  }

  return {
    processed: candidateIds.length,
    completed,
    failed,
  };
}
