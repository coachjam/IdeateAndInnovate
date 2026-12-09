export type CommDeliveryState =
  | "queued"
  | "accepted_by_provider"
  | "delivered"
  | "soft_bounced"
  | "hard_bounced"
  | "blocked"
  | "failed";

export type BackgroundJobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "dead_letter";

export type JobAttemptOutcome = "success" | "retryable_error" | "fatal_error";

export type CommunicationTemplateDTO = {
  id: string;
  templateKey: string;
  name: string;
  channel: string;
  version: number;
  subjectTemplate: string;
  textTemplate: string;
  htmlTemplate: string | null;
  allowedVariables: string[];
  isActive: boolean;
  updatedAt: string;
};

export type CommunicationDeliveryDTO = {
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
  deliveryState: CommDeliveryState;
  attemptCount: number;
  lastError: string | null;
  idempotencyKey: string;
  sentAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
};

export type BackgroundJobDTO = {
  id: string;
  jobType: string;
  payloadSchemaVersion: number;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  status: BackgroundJobStatus;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string;
  leaseOwner: string | null;
  leaseExpiresAt: string | null;
  lastErrorSummary: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type CommunicationsHealthTelemetry = {
  totalDeliveries: number;
  acceptedByProvider: number;
  deliveredCount: number;
  bouncedCount: number;
  failedCount: number;
  deliverySuccessRate: number;
  pendingJobsCount: number;
  deadLetterJobsCount: number;
  totalDelivered?: number;
  totalQueued?: number;
  totalFailed?: number;
  deadLetterJobs?: number;
  averageProviderLatencyMs?: number;
};

