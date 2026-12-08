export type PartnershipType = "partner" | "sponsor" | "affiliate";
export type ContributionType = "free" | "monetary" | "in_kind";
export type PartnershipApplicationStatus =
  | "submitted"
  | "pending_payment"
  | "payment_confirmed"
  | "pending_review"
  | "clarification_requested"
  | "approved"
  | "rejected"
  | "published"
  | "withdrawn"
  | "refunded_or_cancelled";
export type InviteStatus = "not_sent" | "queued" | "sent" | "failed";
export type AssessmentStatus = "pending" | "verified" | "declined";
export type PaymentStatus =
  | "initialized"
  | "pending"
  | "confirmed"
  | "failed"
  | "abandoned"
  | "refunded";

export type PartnershipProposalDTO = {
  whyCollaborate?: string;
  expectedValue?: string;
  freeJustification?: string;
  inKindDescription?: string;
  customFields?: Record<string, unknown>;
};

export type PaymentSettingsDTO = {
  id?: string;
  provider: string;
  webhookUrl: string | null;
  webhookUrlCode: string | null;
  fallbackCallbackUrl: string | null;
  splitCode: string | null;
  lastWebhookCheckAt: string | null;
  lastWebhookCheckStatus: "reachable" | "unreachable" | "untested";
  lastWebhookCheckError: string | null;
  apiSyncStatus: "synced" | "manual_dashboard_required" | "failed" | "not_attempted";
  environmentMode: "test" | "live";
  maskedSecretKey: string;
  updatedAt: string | null;
};

export type UpdatePaymentSettingsInput = {
  webhookUrl?: string | null;
  fallbackCallbackUrl?: string | null;
  splitCode?: string | null;
};

export type WebhookProcessResult = {
  status: "processed" | "deduplicated" | "ignored" | "rejected";
  reason?: string;
  reference?: string;
  paymentId?: string;
};

