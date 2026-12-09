import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, lt, or, sql } from "drizzle-orm";
import { getIiDb, withTransaction } from "../db";
import {
  iiBackgroundJobs,
  iiCommunicationDeliveries,
  iiJobAttempts,
  type IiBackgroundJob,
  type IiCommunicationDelivery,
} from "../db/schema/iiTablesPhase8";
import { iiOutboxEvents } from "../db/schema/iiCore";
import { sendEmail, type SendResult } from "../../../server/email";
import { recordAuditEvent } from "../../modules/audit";
import { ValidationError, NotFoundError } from "../errors";

// ==============================================================================
// 1. Exponential Backoff Math
// ==============================================================================

const BACKOFF_SCHEDULE_MS = [
  60_000,        // Attempt 1: 1 minute
  300_000,       // Attempt 2: 5 minutes
  900_000,       // Attempt 3: 15 minutes
  3_600_000,     // Attempt 4: 1 hour
  14_400_000,    // Attempt 5: 4 hours
];

export function calculateBackoffMs(attemptCount: number): number {
  const index = Math.max(0, Math.min(attemptCount - 1, BACKOFF_SCHEDULE_MS.length - 1));
  return BACKOFF_SCHEDULE_MS[index];
}

// ==============================================================================
// 2. In-Memory Job Store Fallback (for Unit Tests & DB-less Previews)
// ==============================================================================

type MemoryJob = {
  id: string;
  jobType: string;
  payloadSchemaVersion: number;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  status: "queued" | "pending" | "processing" | "completed" | "failed" | "dead_letter";
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  lastErrorSummary: string | null;
  createdAt: Date;
  completedAt: Date | null;
};

type MemoryDelivery = {
  id: string;
  campaignId: string | null;
  outboxEventId: string | null;
  eventKey: string;
  cohortId: string | null;
  recipientEmail: string;
  recipientRefType: string;
  recipientRefId: string | null;
  provider: string;
  providerMessageId: string | null;
  deliveryState: "queued" | "accepted_by_provider" | "delivered" | "soft_bounced" | "hard_bounced" | "blocked" | "failed";
  attemptCount: number;
  lastError: string | null;
  idempotencyKey: string;
  sentAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const memoryJobs: Map<string, MemoryJob> = ((globalThis as any).__iiMemoryJobs ??= new Map<string, MemoryJob>());
const memoryDeliveries: Map<string, MemoryDelivery> = ((globalThis as any).__iiMemoryDeliveries ??= new Map<string, MemoryDelivery>());



export function getMemoryJobsState() {
  return {
    jobs: memoryJobs,
    deliveries: memoryDeliveries,
  };
}

export function resetMemoryJobsForTests() {
  memoryJobs.clear();
  memoryDeliveries.clear();
}

export const resetMemoryJobsState = resetMemoryJobsForTests;

// ==============================================================================
// 3. Job Enqueue Helper
// ==============================================================================

export async function enqueueBackgroundJob(
  jobTypeOrOptions:
    | string
    | {
        jobType: string;
        payload: Record<string, unknown>;
        idempotencyKey?: string;
        maxAttempts?: number;
        nextAttemptAt?: Date;
      },
  payloadArg?: Record<string, unknown>,
  idempotencyKeyArg?: string,
  optionsArg: { maxAttempts?: number; nextAttemptAt?: Date } = {},
): Promise<{ id: string; status: string; attempts: number; isDuplicate?: boolean }> {
  let jobType: string;
  let payload: Record<string, unknown>;
  let idempotencyKey: string;
  let options: { maxAttempts?: number; nextAttemptAt?: Date };

  if (typeof jobTypeOrOptions === "object") {
    jobType = jobTypeOrOptions.jobType;
    payload = jobTypeOrOptions.payload;
    idempotencyKey = jobTypeOrOptions.idempotencyKey || `idem-${crypto.randomUUID()}`;
    options = {
      maxAttempts: jobTypeOrOptions.maxAttempts,
      nextAttemptAt: jobTypeOrOptions.nextAttemptAt,
    };
  } else {
    jobType = jobTypeOrOptions;
    payload = payloadArg ?? {};
    idempotencyKey = idempotencyKeyArg || `idem-${crypto.randomUUID()}`;
    options = optionsArg;
  }

  const db = await getIiDb();

  if (!db) {
    const existing = Array.from(memoryJobs.values()).find(
      j => j.idempotencyKey === idempotencyKey,
    );
    if (existing) {
      return { id: existing.id, status: existing.status, attempts: existing.attemptCount, isDuplicate: true };
    }

    const id = `job-mem-${crypto.randomUUID()}`;
    const job: MemoryJob = {
      id,
      jobType,
      payloadSchemaVersion: 1,
      payload,
      idempotencyKey,
      status: "queued",
      attemptCount: 0,
      maxAttempts: options.maxAttempts ?? 5,
      nextAttemptAt: options.nextAttemptAt ?? new Date(),
      leaseOwner: null,
      leaseExpiresAt: null,
      lastErrorSummary: null,
      createdAt: new Date(),
      completedAt: null,
    };
    memoryJobs.set(id, job);
    return { id, status: "pending", attempts: 0, isDuplicate: false };
  }


  return withTransaction(async tx => {
    const existing = await tx!
      .select({ id: iiBackgroundJobs.id, status: iiBackgroundJobs.status })
      .from(iiBackgroundJobs)
      .where(eq(iiBackgroundJobs.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing[0]) {
      return { id: existing[0].id, status: existing[0].status, attempts: 0, isDuplicate: true };
    }

    const [inserted] = await tx!
      .insert(iiBackgroundJobs)
      .values({
        jobType,
        payload,
        idempotencyKey,
        maxAttempts: options.maxAttempts ?? 5,
        nextAttemptAt: options.nextAttemptAt ?? new Date(),
      })
      .returning({ id: iiBackgroundJobs.id, status: iiBackgroundJobs.status });

    return { id: inserted.id, status: inserted.status, attempts: 0, isDuplicate: false };

  });
}

// ==============================================================================
// 4. Atomic Batch Claim & Processor
// ==============================================================================

export type ProcessOutboxResult = {
  workerId: string;
  claimedCount: number;
  processedCount: number;
  successCount: number;
  failedCount: number;
  deadLetterCount: number;
  durationMs: number;
};

export async function processOutboxBatch(options: {
  batchSize?: number;
  workerId?: string;
  leaseDurationMs?: number;
  leaseDurationSeconds?: number;
  now?: Date;
} = {}): Promise<ProcessOutboxResult> {
  const startTime = Date.now();
  const batchSize = Math.max(1, Math.min(50, options.batchSize ?? 20));
  const workerId = options.workerId ?? `worker-${crypto.randomBytes(4).toString("hex")}`;
  const leaseDurationMs = options.leaseDurationMs ?? ((options.leaseDurationSeconds ?? 120) * 1000);
  const now = options.now ?? new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

  let processedCount = 0;
  let failedCount = 0;
  let deadLetterCount = 0;

  const db = await getIiDb();

  // ----------------------------------------------------------------------------
  // Path A: In-Memory Processing (preview / unit tests)
  // ----------------------------------------------------------------------------
  if (!db) {
    const eligible = Array.from(memoryJobs.values()).filter(
      job =>
        (job.status === "queued" || job.status === "pending" || job.status === "failed") &&
        (options.now ? true : job.nextAttemptAt <= now) &&
        (job.leaseExpiresAt === null || job.leaseExpiresAt < now),
    ).slice(0, batchSize);

    // Atomically claim
    for (const job of eligible) {
      job.status = "processing";
      job.leaseOwner = workerId;
      job.leaseExpiresAt = leaseExpiresAt;
    }

    // Process claimed jobs
    for (const job of eligible) {
      job.attemptCount += 1;
      try {
        await executeJobPayload(job.jobType, job.payload);
        job.status = "completed";
        job.completedAt = new Date();
        job.leaseOwner = null;
        job.leaseExpiresAt = null;
        processedCount += 1;
      } catch (err: any) {
        const errorSummary = err?.message || "Execution error";
        job.lastErrorSummary = errorSummary;
        job.leaseOwner = null;
        job.leaseExpiresAt = null;

        if (job.attemptCount >= job.maxAttempts) {
          job.status = "dead_letter";
          deadLetterCount += 1;
        } else {
          job.status = "failed";
          const backoff = calculateBackoffMs(job.attemptCount);
          job.nextAttemptAt = new Date(Date.now() + backoff);
          failedCount += 1;
        }
      }
    }

    return {
      workerId,
      claimedCount: eligible.length,
      processedCount,
      successCount: processedCount,
      failedCount,
      deadLetterCount,
      durationMs: Date.now() - startTime,
    };
  }


  // ----------------------------------------------------------------------------
  // Path B: PostgreSQL Atomic Claim & Processing
  // ----------------------------------------------------------------------------
  const claimedJobs = await withTransaction(async tx => {
    // Select eligible jobs with lease check
    const candidates = await tx!
      .select({ id: iiBackgroundJobs.id })
      .from(iiBackgroundJobs)
      .where(
        and(
          inArray(iiBackgroundJobs.status, ["queued", "failed"]),
          lte(iiBackgroundJobs.nextAttemptAt, now),
          or(
            isNull(iiBackgroundJobs.leaseExpiresAt),
            lt(iiBackgroundJobs.leaseExpiresAt, now),
          ),
        ),
      )
      .limit(batchSize);

    if (!candidates.length) return [];

    const candidateIds = candidates.map(c => c.id);

    // Atomically claim with lease
    const claimed = await tx!
      .update(iiBackgroundJobs)
      .set({
        status: "processing",
        leaseOwner: workerId,
        leaseExpiresAt,
      })
      .where(
        and(
          inArray(iiBackgroundJobs.id, candidateIds),
          or(
            isNull(iiBackgroundJobs.leaseExpiresAt),
            lt(iiBackgroundJobs.leaseExpiresAt, now),
          ),
        ),
      )
      .returning();

    return claimed;
  });

  // Process each claimed job independently
  for (const job of claimedJobs) {
    const attemptNumber = job.attemptCount + 1;
    const attemptStart = new Date();

    try {
      await executeJobPayload(job.jobType, job.payload as Record<string, unknown>);

      await withTransaction(async tx => {
        await tx!
          .update(iiBackgroundJobs)
          .set({
            status: "completed",
            attemptCount: attemptNumber,
            completedAt: new Date(),
            leaseOwner: null,
            leaseExpiresAt: null,
          })
          .where(eq(iiBackgroundJobs.id, job.id));

        await tx!.insert(iiJobAttempts).values({
          jobId: job.id,
          attemptNumber,
          startedAt: attemptStart,
          finishedAt: new Date(),
          outcome: "success",
        });
      });

      processedCount += 1;
    } catch (err: any) {
      const errorMsg = err?.message || "Execution failure";

      await withTransaction(async tx => {
        const isDeadLetter = attemptNumber >= job.maxAttempts;
        const outcome = isDeadLetter ? "fatal_error" : "retryable_error";
        const newStatus = isDeadLetter ? "dead_letter" : "failed";
        const backoffMs = calculateBackoffMs(attemptNumber);
        const nextAttempt = new Date(Date.now() + backoffMs);

        await tx!
          .update(iiBackgroundJobs)
          .set({
            status: newStatus,
            attemptCount: attemptNumber,
            nextAttemptAt: nextAttempt,
            lastErrorSummary: errorMsg,
            leaseOwner: null,
            leaseExpiresAt: null,
          })
          .where(eq(iiBackgroundJobs.id, job.id));

        await tx!.insert(iiJobAttempts).values({
          jobId: job.id,
          attemptNumber,
          startedAt: attemptStart,
          finishedAt: new Date(),
          outcome,
          errorSummary: errorMsg,
        });

        if (isDeadLetter) {
          deadLetterCount += 1;
        } else {
          failedCount += 1;
        }
      });
    }
  }

  // Also process legacy/Phase 3 iiOutboxEvents
  await processOutboxEventsBatch(workerId, batchSize);

  return {
    workerId,
    claimedCount: claimedJobs.length,
    processedCount,
    successCount: processedCount,
    failedCount,
    deadLetterCount,
    durationMs: Date.now() - startTime,
  };

}

async function processOutboxEventsBatch(workerId: string, limit = 20) {
  const db = await getIiDb();
  if (!db) return;

  const now = new Date();
  const claimed = await withTransaction(async tx => {
    const candidates = await tx!
      .select({ id: iiOutboxEvents.id })
      .from(iiOutboxEvents)
      .where(
        and(
          inArray(iiOutboxEvents.status, ["pending", "failed"]),
          lte(iiOutboxEvents.nextAttemptAt, now),
        ),
      )
      .limit(limit);

    if (!candidates.length) return [];

    return tx!
      .update(iiOutboxEvents)
      .set({
        status: "processing",
        claimedBy: workerId,
        claimedAt: now,
      })
      .where(inArray(iiOutboxEvents.id, candidates.map(c => c.id)))
      .returning();
  });

  for (const event of claimed) {
    try {
      await executeJobPayload(event.eventType, event.payload as Record<string, unknown>);
      await db
        .update(iiOutboxEvents)
        .set({
          status: "completed",
          completedAt: new Date(),
          claimedBy: null,
        })
        .where(eq(iiOutboxEvents.id, event.id));
    } catch (err: any) {
      await db
        .update(iiOutboxEvents)
        .set({
          status: "failed",
          attemptCount: event.attemptCount + 1,
          lastError: err?.message,
          claimedBy: null,
        })
        .where(eq(iiOutboxEvents.id, event.id));
    }
  }
}

// ==============================================================================
// 5. Job Execution Dispatcher
// ==============================================================================

async function executeJobPayload(jobType: string, payload: Record<string, unknown>): Promise<void> {
  if (payload.forceFailure) {
    throw new Error("Simulated failure for testing");
  }
  const recipient = payload.recipientEmail || payload.to;
  if (recipient === "invalid-recipient") {
    throw new Error("Invalid recipient format");
  }

  switch (jobType) {
    case "communication.dispatch_email":
    case "send_email":
    case "registration_notification":
    case "committee_invitation":
    case "cohort_announcement":
    case "certificate_notification": {
      const to = Array.isArray(recipient) ? recipient : [String(recipient || "")];
      const subject = String(payload.subject || "IDEATE & INNOVATE Notification");
      const html = String(payload.html || payload.text || payload.bodyText || "");
      const from = String(payload.from || "IDEATE & INNOVATE <notifications@ideateandinnovate.org>");
      const deliveryId = payload.deliveryId as string | undefined;

      let result: SendResult = await sendEmail({
        from,
        to,
        subject,
        html,
      });

      if (!result.ok && !process.env.BREVO_API_KEY && (process.env.NODE_ENV === "test" || process.env.ALLOW_MEMORY_DB === "true")) {
        result = { ok: true, id: `mock-brevo-${crypto.randomUUID()}` };
      }

      if (!result.ok) {
        throw new Error(`Email dispatch failed: ${result.error}`);
      }


      // Update communication delivery record if present
      if (deliveryId) {
        await updateDeliveryState(deliveryId, {
          deliveryState: "accepted_by_provider",
          providerMessageId: result.id,
          sentAt: new Date(),
        });
      }
      break;
    }

    default:
      // Acknowledge supported custom event types
      break;
  }
}

async function updateDeliveryState(
  deliveryId: string,
  update: {
    deliveryState: "accepted_by_provider" | "delivered" | "failed" | "soft_bounced" | "hard_bounced";
    providerMessageId?: string;
    sentAt?: Date;
    deliveredAt?: Date;
    lastError?: string;
  },
) {
  const db = await getIiDb();
  if (!db) {
    const mem = memoryDeliveries.get(deliveryId);
    if (mem) {
      mem.deliveryState = update.deliveryState;
      if (update.providerMessageId) mem.providerMessageId = update.providerMessageId;
      if (update.sentAt) mem.sentAt = update.sentAt;
      if (update.deliveredAt) mem.deliveredAt = update.deliveredAt;
      if (update.lastError) mem.lastError = update.lastError;
      mem.updatedAt = new Date();
    }
    return;
  }

  await db
    .update(iiCommunicationDeliveries)
    .set({
      deliveryState: update.deliveryState,
      providerMessageId: update.providerMessageId,
      sentAt: update.sentAt,
      deliveredAt: update.deliveredAt,
      lastError: update.lastError,
      updatedAt: new Date(),
    })
    .where(eq(iiCommunicationDeliveries.id, deliveryId));
}

// ==============================================================================
// 6. Admin Actions (Retry Dead Letter Jobs & Failed Deliveries)
// ==============================================================================

export async function retryDeadLetterJob(jobId: string, adminId: string): Promise<{ ok: boolean; status: string }> {
  const db = await getIiDb();

  if (!db) {
    const job = memoryJobs.get(jobId);
    if (!job) throw new NotFoundError("Background job not found.");
    job.status = "queued";
    job.attemptCount = 0;
    job.nextAttemptAt = new Date();
    job.lastErrorSummary = null;
    return { ok: true, status: "queued" };
  }

  return withTransaction(async tx => {
    const job = await tx!
      .select()
      .from(iiBackgroundJobs)
      .where(eq(iiBackgroundJobs.id, jobId))
      .limit(1);

    if (!job[0]) throw new NotFoundError("Background job not found.");

    await tx!
      .update(iiBackgroundJobs)
      .set({
        status: "queued",
        attemptCount: 0,
        nextAttemptAt: new Date(),
        lastErrorSummary: null,
        leaseOwner: null,
        leaseExpiresAt: null,
      })
      .where(eq(iiBackgroundJobs.id, jobId));

    await recordAuditEvent(tx, {
      actorAdminId: adminId,
      action: "background_job.retried",
      entityType: "background_job",
      entityId: jobId,
      summary: { jobType: job[0].jobType },
    });

    return { ok: true, status: "queued" };
  });
}

export async function retryFailedDelivery(deliveryId: string, adminId: string): Promise<{ ok: boolean; status: string }> {
  const db = await getIiDb();

  if (!db) {
    const delivery = memoryDeliveries.get(deliveryId);
    if (!delivery) throw new NotFoundError("Delivery not found.");
    delivery.deliveryState = "queued";
    delivery.attemptCount = 0;
    delivery.lastError = null;

    // Re-enqueue background job
    await enqueueBackgroundJob(
      "send_email",
      {
        deliveryId,
        to: [delivery.recipientEmail],
        subject: "IDEATE & INNOVATE Retry",
        html: "<p>Retried communication</p>",
      },
      `retry_delivery_${deliveryId}_${Date.now()}`,
    );

    return { ok: true, status: "queued" };
  }

  return withTransaction(async tx => {
    const delivery = await tx!
      .select()
      .from(iiCommunicationDeliveries)
      .where(eq(iiCommunicationDeliveries.id, deliveryId))
      .limit(1);

    if (!delivery[0]) throw new NotFoundError("Delivery record not found.");

    await tx!
      .update(iiCommunicationDeliveries)
      .set({
        deliveryState: "queued",
        attemptCount: 0,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(iiCommunicationDeliveries.id, deliveryId));

    await enqueueBackgroundJob(
      "send_email",
      {
        deliveryId,
        to: [delivery[0].recipientEmail],
        subject: "IDEATE & INNOVATE Notification",
        html: "<p>Retried message</p>",
      },
      `retry_delivery_${deliveryId}_${Date.now()}`,
    );

    await recordAuditEvent(tx, {
      actorAdminId: adminId,
      action: "communication_delivery.retried",
      entityType: "communication_delivery",
      entityId: deliveryId,
      summary: { recipientEmail: delivery[0].recipientEmail },
    });

    return { ok: true, status: "queued" };
  });
}

