export type TextPlacement = {
  xPercent: number; // 0 to 100
  yPercent: number; // 0 to 100
  maxWidthPercent?: number;
  fontSizeRatio: number; // relative to canvas width, e.g. 0.04
  fontWeight?: "normal" | "bold" | "600" | "700";
  fontFamily?: string;
  color: string; // hex or rgb
  align: "left" | "center" | "right";
};

export type CertificateRenderConfig = {
  canvasWidth: number;
  canvasHeight: number;
  holderName: TextPlacement;
  certificateId: TextPlacement;
  issueDate?: TextPlacement;
  cohortTitle?: TextPlacement;
};

export const DEFAULT_CERTIFICATE_RENDER_CONFIG: CertificateRenderConfig = {
  canvasWidth: 1920,
  canvasHeight: 1080,
  holderName: {
    xPercent: 50,
    yPercent: 48,
    maxWidthPercent: 75,
    fontSizeRatio: 0.042,
    fontWeight: "700",
    fontFamily: "Inter, sans-serif",
    color: "#0f172a",
    align: "center",
  },
  certificateId: {
    xPercent: 50,
    yPercent: 88,
    maxWidthPercent: 50,
    fontSizeRatio: 0.016,
    fontWeight: "normal",
    fontFamily: "Courier, monospace",
    color: "#64748b",
    align: "center",
  },
  issueDate: {
    xPercent: 20,
    yPercent: 88,
    fontSizeRatio: 0.015,
    color: "#64748b",
    align: "left",
  },
  cohortTitle: {
    xPercent: 50,
    yPercent: 60,
    fontSizeRatio: 0.022,
    fontWeight: "600",
    color: "#334155",
    align: "center",
  },
};

export type CertificateTemplateStatus = "draft" | "published" | "archived";
export type CertificateStatus = "issued" | "revoked" | "superseded";
export type CertificateJobStatus = "queued" | "processing" | "completed" | "failed";

export type CertificateTemplateRecord = {
  id: string;
  cohortId: string;
  versionNumber: number;
  name: string;
  templateAssetId: string;
  renderConfiguration: CertificateRenderConfig;
  status: CertificateTemplateStatus;
  isActive: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CertificateEligibilitySnapshotRecord = {
  id: string;
  cohortId: string;
  registrationId: string;
  attendedSessionsCount: number;
  totalApplicableSessions: number;
  attendanceRate: number; // e.g. 75.00
  isEligible: boolean; // attendanceRate > 60
  policySnapshot: Record<string, unknown>;
  evaluatedAt: Date;
  evaluatedBy: string | null;
};

export type CertificateRecord = {
  id: string;
  cohortId: string;
  registrationId: string;
  certificateTemplateId: string;
  eligibilitySnapshotId: string | null;
  certificateId: string; // High-entropy format e.g. II-1.0-4A9B2C1D0E
  certificateIdSuffix: string; // e.g. 2C1D0E (last 6 chars)
  holderNameSnapshot: string;
  normalizedHolderName: string;
  attendanceRateSnapshot: number | null;
  eligibilityPolicySnapshot: Record<string, unknown> | null;
  status: CertificateStatus;
  supersededById: string | null;
  issuedAt: Date;
  issuedBy: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  revocationReason: string | null;
  assetPublicId: string | null;
  mediaAssetId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CertificateIssuanceJobRecord = {
  id: string;
  cohortId: string;
  registrationId: string;
  certificateIdFk: string | null;
  status: CertificateJobStatus;
  attemptCount: number;
  lastError: string | null;
  idempotencyKey: string;
  triggeredBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
};

export type PublicCertificateVerificationDTO = {
  certificateId: string;
  holderName: string;
  cohortTitle: string;
  cohortEdition: string;
  cohortSlug: string;
  status: CertificateStatus;
  issuedAt: string;
  revokedAt?: string | null;
  revocationReason?: string | null;
};

export type PublicCertificateRetrieveDTO = {
  certificateId: string;
  holderName: string;
  cohortTitle: string;
  cohortSlug: string;
  issuedAt: string;
  downloadUrl: string;
};
