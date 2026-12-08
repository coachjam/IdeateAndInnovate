import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getCanonicalEnv } from "../../shared/config/env";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiAttendanceRecords,
  iiAttendanceSessions,
  iiCohortConfigurations,
  iiCohorts,
  iiOutboxEvents,
  iiParticipants,
  iiRegistrations,
  type CohortAttendancePolicy,
  type IiAttendanceRecord,
  type IiAttendanceSession,
  type IiCohort,
  type IiCohortConfiguration,
  type IiOutboxEvent,
} from "../../shared/db/schema/ii";
import { iiMediaAssets } from "../../shared/db/schema/iiTablesPhase5";
import type { MediaAssetRecord } from "../../shared/db/schema/iiPhase5";
import {
  iiCertificateEligibilitySnapshots,
  iiCertificateIssuanceJobs,
  iiCertificates,
  iiCertificateTemplates,
} from "../../shared/db/schema/iiTablesPhase6";
import {
  DEFAULT_CERTIFICATE_RENDER_CONFIG,
  type CertificateEligibilitySnapshotRecord,
  type CertificateIssuanceJobRecord,
  type CertificateRecord,
  type CertificateRenderConfig,
  type CertificateStatus,
  type CertificateTemplateRecord,
  type CertificateTemplateStatus,
  type PublicCertificateRetrieveDTO,
  type PublicCertificateVerificationDTO,
} from "../../shared/db/schema/iiPhase6";
import {
  NotFoundError,
  RateLimitError,
  ValidationError,
} from "../../shared/errors";
import { checkRateLimit } from "../../shared/rate-limit";
import { normalizeDisplayName } from "../../shared/validation";
import { getIiMemoryStore } from "../administration/memoryStore";
import type { AdminSessionContext } from "../administration/permissions";
import { calculateParticipantAttendanceEligibility } from "../attendance/eligibility";
import { recordAuditEvent } from "../audit";
import {
  uploadAndRecordBuffer,
} from "../media/service";
import {
  enqueueOutboxEvent,
  processOutboxEventById,
  type EmailSenderFn,
} from "../outbox/service";

export const RETRIEVAL_GENERIC_ERROR =
  "We could not match a valid certificate with those details.";

const DOWNLOAD_TOKEN_TTL_MS = 15 * 60_000;
const processFallbackSecret = crypto.randomBytes(32).toString("hex");

function getDownloadTokenSecret(): string {
  const env = getCanonicalEnv();
  return env.jwtSecret || processFallbackSecret;
}

export function normalizeHolderName(name: string): string {
  return normalizeDisplayName(name);
}

export function buildCohortCode(cohort: {
  editionLabel?: string | null;
  slug?: string | null;
}): string {
  const source = (cohort.editionLabel || cohort.slug || "COHORT").trim();
  const sanitized = source
    .replace(/[^A-Za-z0-9.]/g, "")
    .toUpperCase()
    .slice(0, 12);
  return sanitized || "COHORT";
}

export function generateCertificateId(cohortCode: string): {
  certificateId: string;
  suffix: string;
} {
  const cleanCode =
    cohortCode.replace(/[^A-Za-z0-9.]/g, "").toUpperCase().slice(0, 12) ||
    "COHORT";
  const hex10 = crypto.randomBytes(5).toString("hex").toUpperCase();
  return {
    certificateId: `II-${cleanCode}-${hex10}`,
    suffix: hex10.slice(-6),
  };
}

export function createCertificateDownloadToken(
  certificateId: string,
  now: Date = new Date(),
): string {
  const exp = now.getTime() + DOWNLOAD_TOKEN_TTL_MS;
  const payloadB64 = Buffer.from(
    JSON.stringify({ certificateId, exp }),
    "utf8",
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getDownloadTokenSecret())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

export function verifyCertificateDownloadToken(
  token: string,
  now: Date = new Date(),
): { certificateId: string } | null {
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getDownloadTokenSecret())
    .update(payloadB64)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as { certificateId?: string; exp?: number };
    if (
      !parsed.certificateId ||
      typeof parsed.exp !== "number" ||
      now.getTime() > parsed.exp
    ) {
      return null;
    }
    return { certificateId: parsed.certificateId };
  } catch {
    return null;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderCertificateSvg(input: {
  renderConfiguration: CertificateRenderConfig;
  templateAssetUrl?: string | null;
  holderName: string;
  certificateId: string;
  cohortTitle: string;
  issuedAt: Date;
}): string {
  const cfg = input.renderConfiguration ?? DEFAULT_CERTIFICATE_RENDER_CONFIG;
  const w = cfg.canvasWidth || 1920;
  const h = cfg.canvasHeight || 1080;

  const mapAnchor = (align: "left" | "center" | "right") =>
    align === "center" ? "middle" : align === "right" ? "end" : "start";

  const hnX = (cfg.holderName.xPercent / 100) * w;
  const hnY = (cfg.holderName.yPercent / 100) * h;
  const hnSize = Math.round(cfg.holderName.fontSizeRatio * w);

  const cidX = (cfg.certificateId.xPercent / 100) * w;
  const cidY = (cfg.certificateId.yPercent / 100) * h;
  const cidSize = Math.round(cfg.certificateId.fontSizeRatio * w);

  const issueDateStr = input.issuedAt.toISOString().slice(0, 10);
  const idCfg = cfg.issueDate;
  const ctCfg = cfg.cohortTitle;

  const bgLayer = input.templateAssetUrl
    ? `<image href="${escapeXml(input.templateAssetUrl)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" />`
    : `<rect width="${w}" height="${h}" fill="#020C32" />
       <rect x="44" y="44" width="${w - 88}" height="${h - 88}" fill="none" stroke="#CEDAFF" stroke-width="4" opacity="0.45" />
       <text x="${w / 2}" y="${h * 0.24}" text-anchor="middle" fill="#CEDAFF" font-size="34" font-family="sans-serif" letter-spacing="8">IDEATE &amp; INNOVATE · ORGANISED BY AURELITH</text>
       <text x="${w / 2}" y="${h * 0.34}" text-anchor="middle" fill="#FFFFFF" font-size="68" font-weight="700" font-family="sans-serif">CERTIFICATE OF COMPLETION</text>`;

  const cohortLayer = ctCfg
    ? `<text x="${(ctCfg.xPercent / 100) * w}" y="${(ctCfg.yPercent / 100) * h}" text-anchor="${mapAnchor(ctCfg.align)}" fill="${escapeXml(ctCfg.color || "#334155")}" font-size="${Math.round(ctCfg.fontSizeRatio * w)}" font-weight="${ctCfg.fontWeight || "600"}" font-family="${escapeXml(ctCfg.fontFamily || "sans-serif")}">${escapeXml(input.cohortTitle)}</text>`
    : "";

  const dateLayer = idCfg
    ? `<text x="${(idCfg.xPercent / 100) * w}" y="${(idCfg.yPercent / 100) * h}" text-anchor="${mapAnchor(idCfg.align)}" fill="${escapeXml(idCfg.color || "#64748b")}" font-size="${Math.round(idCfg.fontSizeRatio * w)}" font-family="${escapeXml(idCfg.fontFamily || "monospace")}">Issued: ${escapeXml(issueDateStr)}</text>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${bgLayer}
  <text x="${hnX}" y="${hnY}" text-anchor="${mapAnchor(cfg.holderName.align)}" fill="${escapeXml(cfg.holderName.color || "#0f172a")}" font-size="${hnSize}" font-weight="${cfg.holderName.fontWeight || "700"}" font-family="${escapeXml(cfg.holderName.fontFamily || "sans-serif")}">${escapeXml(input.holderName)}</text>
  ${cohortLayer}
  ${dateLayer}
  <text x="${cidX}" y="${cidY}" text-anchor="${mapAnchor(cfg.certificateId.align)}" fill="${escapeXml(cfg.certificateId.color || "#64748b")}" font-size="${cidSize}" font-weight="${cfg.certificateId.fontWeight || "normal"}" font-family="${escapeXml(cfg.certificateId.fontFamily || "monospace")}">ID: ${escapeXml(input.certificateId)}</text>
</svg>`;
}

export type CertificateAssetUploaderFn = (input: {
  cohortId: string;
  holderName: string;
  certificateId: string;
  svgContent: string;
  adminId?: string | null;
}) => Promise<{ publicId: string; mediaAssetId: string | null; secureUrl: string }>;

const defaultCertificateUploader: CertificateAssetUploaderFn = async input => {
  const buffer = Buffer.from(input.svgContent, "utf8");
  const asset = await uploadAndRecordBuffer({
    buffer,
    cohortId: input.cohortId,
    purpose: "certificate_generated",
    altText: `Certificate ${input.certificateId} for ${input.holderName}`,
    adminId: input.adminId ?? undefined,
  });
  return {
    publicId: asset.providerAssetId,
    mediaAssetId: asset.id,
    secureUrl: asset.secureUrl,
  };
};

function mapDbCertificate(row: typeof iiCertificates.$inferSelect): CertificateRecord {
  return {
    id: row.id,
    cohortId: row.cohortId,
    registrationId: row.registrationId,
    certificateTemplateId: row.certificateTemplateId,
    eligibilitySnapshotId: row.eligibilitySnapshotId ?? null,
    certificateId: row.certificateId,
    certificateIdSuffix: row.certificateIdSuffix,
    holderNameSnapshot: row.holderNameSnapshot,
    normalizedHolderName: row.normalizedHolderName,
    attendanceRateSnapshot:
      row.attendanceRateSnapshot !== null
        ? Number(row.attendanceRateSnapshot)
        : null,
    eligibilityPolicySnapshot: row.eligibilityPolicySnapshot ?? null,
    status: row.status,
    supersededById: row.supersededById ?? null,
    issuedAt: row.issuedAt,
    issuedBy: row.issuedBy ?? null,
    revokedAt: row.revokedAt ?? null,
    revokedBy: row.revokedBy ?? null,
    revocationReason: row.revocationReason ?? null,
    assetPublicId: row.assetPublicId ?? null,
    mediaAssetId: row.mediaAssetId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapDbEligibilitySnapshot(
  row: typeof iiCertificateEligibilitySnapshots.$inferSelect,
): CertificateEligibilitySnapshotRecord {
  return {
    id: row.id,
    cohortId: row.cohortId,
    registrationId: row.registrationId,
    attendedSessionsCount: row.attendedSessionsCount,
    totalApplicableSessions: row.totalApplicableSessions,
    attendanceRate: Number(row.attendanceRate),
    isEligible: row.isEligible,
    policySnapshot: row.policySnapshot ?? {},
    evaluatedAt: row.evaluatedAt,
    evaluatedBy: row.evaluatedBy ?? null,
  };
}

// ---------------------------------------------------------------------------
// Module #6: Certificate Studio (Templates & Immutable Versioning)
// ---------------------------------------------------------------------------

export async function listCertificateTemplates(cohortId?: string): Promise<
  Array<
    CertificateTemplateRecord & {
      templateAssetUrl: string | null;
      usedByCertificatesCount: number;
    }
  >
> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const assetMap = new Map<string, MediaAssetRecord>(
      store.mediaAssets.map(a => [a.id, a]),
    );
    return store.certificateTemplates
      .filter(t => !cohortId || t.cohortId === cohortId)
      .sort((a, b) => b.versionNumber - a.versionNumber)
      .map(t => ({
        ...t,
        templateAssetUrl: assetMap.get(t.templateAssetId)?.secureUrl ?? null,
        usedByCertificatesCount: store.certificates.filter(
          c => c.certificateTemplateId === t.id,
        ).length,
      }));
  }

  const rows = await db
    .select({
      template: iiCertificateTemplates,
      assetUrl: iiMediaAssets.secureUrl,
    })
    .from(iiCertificateTemplates)
    .leftJoin(
      iiMediaAssets,
      eq(iiCertificateTemplates.templateAssetId, iiMediaAssets.id),
    )
    .where(cohortId ? eq(iiCertificateTemplates.cohortId, cohortId) : undefined)
    .orderBy(desc(iiCertificateTemplates.versionNumber));

  const certs = cohortId
    ? await db
        .select({ templateId: iiCertificates.certificateTemplateId })
        .from(iiCertificates)
        .where(eq(iiCertificates.cohortId, cohortId))
    : await db
        .select({ templateId: iiCertificates.certificateTemplateId })
        .from(iiCertificates);

  const countByTemplate = new Map<string, number>();
  for (const c of certs) {
    countByTemplate.set(
      c.templateId,
      (countByTemplate.get(c.templateId) ?? 0) + 1,
    );
  }

  return rows.map(r => ({
    ...r.template,
    renderConfiguration: r.template.renderConfiguration,
    templateAssetUrl: r.assetUrl ?? null,
    usedByCertificatesCount: countByTemplate.get(r.template.id) ?? 0,
  }));
}

export async function createCertificateTemplate(input: {
  actor: AdminSessionContext;
  cohortId: string;
  name: string;
  templateAssetId: string;
  renderConfiguration?: CertificateRenderConfig;
  status?: CertificateTemplateStatus;
  isActive?: boolean;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CertificateTemplateRecord> {
  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    throw new ValidationError("Template name must be at least 2 characters.");
  }

  const status: CertificateTemplateStatus = input.status ?? "draft";
  const isActive = status === "published" ? Boolean(input.isActive) : false;
  const renderConfiguration =
    input.renderConfiguration ?? DEFAULT_CERTIFICATE_RENDER_CONFIG;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === input.cohortId);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const existing = store.certificateTemplates.filter(
      t => t.cohortId === input.cohortId,
    );
    const maxVersion = existing.reduce(
      (max, t) => Math.max(max, t.versionNumber),
      0,
    );

    if (isActive) {
      for (const t of existing) {
        t.isActive = false;
      }
    }

    const record: CertificateTemplateRecord = {
      id: crypto.randomUUID(),
      cohortId: input.cohortId,
      versionNumber: maxVersion + 1,
      name: cleanName,
      templateAssetId: input.templateAssetId,
      renderConfiguration,
      status,
      isActive,
      createdBy: input.actor.profileId,
      createdAt: now,
      updatedAt: now,
    };
    store.certificateTemplates.push(record);

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.created",
      entityType: "certificate_template",
      entityId: record.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        cohortId: input.cohortId,
        versionNumber: record.versionNumber,
        status: record.status,
        isActive: record.isActive,
      },
    });

    return record;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");

    const existing = await tx
      .select()
      .from(iiCertificateTemplates)
      .where(eq(iiCertificateTemplates.cohortId, input.cohortId));

    const maxVersion = existing.reduce(
      (max, t) => Math.max(max, t.versionNumber),
      0,
    );

    if (isActive) {
      await tx
        .update(iiCertificateTemplates)
        .set({ isActive: false, updatedAt: now })
        .where(eq(iiCertificateTemplates.cohortId, input.cohortId));
    }

    const [created] = await tx
      .insert(iiCertificateTemplates)
      .values({
        cohortId: input.cohortId,
        versionNumber: maxVersion + 1,
        name: cleanName,
        templateAssetId: input.templateAssetId,
        renderConfiguration,
        status,
        isActive,
        createdBy: input.actor.profileId,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.created",
      entityType: "certificate_template",
      entityId: created.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        cohortId: input.cohortId,
        versionNumber: created.versionNumber,
        status: created.status,
        isActive: created.isActive,
      },
    });

    return created;
  });
}

/**
 * Enforces immutability rule (`phase6.md` §2.1):
 * If the template is `published` or has already been used to issue any certificate,
 * edits create `versionNumber + 1` instead of mutating the historic template record.
 */
export async function updateOrCreateNewTemplateVersion(input: {
  actor: AdminSessionContext;
  templateId: string;
  name?: string;
  templateAssetId?: string;
  renderConfiguration?: CertificateRenderConfig;
  publish?: boolean;
  setActive?: boolean;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CertificateTemplateRecord> {
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const existing = store.certificateTemplates.find(
      t => t.id === input.templateId,
    );
    if (!existing) throw new NotFoundError("Certificate template not found.");

    const isUsed = store.certificates.some(
      c => c.certificateTemplateId === existing.id,
    );
    const mustForkNewVersion = existing.status === "published" || isUsed;

    if (mustForkNewVersion) {
      const cohortTemplates = store.certificateTemplates.filter(
        t => t.cohortId === existing.cohortId,
      );
      const maxVersion = cohortTemplates.reduce(
        (m, t) => Math.max(m, t.versionNumber),
        0,
      );
      const nextStatus: CertificateTemplateStatus = input.publish
        ? "published"
        : "draft";
      const nextActive = nextStatus === "published" && Boolean(input.setActive ?? true);

      if (nextActive) {
        for (const t of cohortTemplates) t.isActive = false;
      }

      const cloned: CertificateTemplateRecord = {
        id: crypto.randomUUID(),
        cohortId: existing.cohortId,
        versionNumber: maxVersion + 1,
        name: input.name?.trim() || existing.name,
        templateAssetId: input.templateAssetId || existing.templateAssetId,
        renderConfiguration:
          input.renderConfiguration || existing.renderConfiguration,
        status: nextStatus,
        isActive: nextActive,
        createdBy: input.actor.profileId,
        createdAt: now,
        updatedAt: now,
      };
      store.certificateTemplates.push(cloned);

      await recordAuditEvent(null, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "certificate_template.version_created",
        entityType: "certificate_template",
        entityId: cloned.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: {
          priorTemplateId: existing.id,
          versionNumber: cloned.versionNumber,
          status: cloned.status,
        },
      });
      return cloned;
    }

    if (input.name !== undefined) existing.name = input.name.trim();
    if (input.templateAssetId !== undefined) {
      existing.templateAssetId = input.templateAssetId;
    }
    if (input.renderConfiguration !== undefined) {
      existing.renderConfiguration = input.renderConfiguration;
    }
    if (input.publish) {
      existing.status = "published";
      if (input.setActive ?? true) {
        for (const t of store.certificateTemplates) {
          if (t.cohortId === existing.cohortId) t.isActive = false;
        }
        existing.isActive = true;
      }
    }
    existing.updatedAt = now;

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.updated",
      entityType: "certificate_template",
      entityId: existing.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { status: existing.status, isActive: existing.isActive },
    });
    return existing;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");

    const [existing] = await tx
      .select()
      .from(iiCertificateTemplates)
      .where(eq(iiCertificateTemplates.id, input.templateId))
      .limit(1);
    if (!existing) throw new NotFoundError("Certificate template not found.");

    const [usedCert] = await tx
      .select({ id: iiCertificates.id })
      .from(iiCertificates)
      .where(eq(iiCertificates.certificateTemplateId, existing.id))
      .limit(1);

    const mustForkNewVersion = existing.status === "published" || Boolean(usedCert);

    if (mustForkNewVersion) {
      const cohortTemplates = await tx
        .select({ versionNumber: iiCertificateTemplates.versionNumber })
        .from(iiCertificateTemplates)
        .where(eq(iiCertificateTemplates.cohortId, existing.cohortId));
      const maxVersion = cohortTemplates.reduce(
        (m, t) => Math.max(m, t.versionNumber),
        0,
      );
      const nextStatus: CertificateTemplateStatus = input.publish
        ? "published"
        : "draft";
      const nextActive = nextStatus === "published" && Boolean(input.setActive ?? true);

      if (nextActive) {
        await tx
          .update(iiCertificateTemplates)
          .set({ isActive: false, updatedAt: now })
          .where(eq(iiCertificateTemplates.cohortId, existing.cohortId));
      }

      const [cloned] = await tx
        .insert(iiCertificateTemplates)
        .values({
          cohortId: existing.cohortId,
          versionNumber: maxVersion + 1,
          name: input.name?.trim() || existing.name,
          templateAssetId: input.templateAssetId || existing.templateAssetId,
          renderConfiguration:
            input.renderConfiguration || existing.renderConfiguration,
          status: nextStatus,
          isActive: nextActive,
          createdBy: input.actor.profileId,
        })
        .returning();

      await recordAuditEvent(tx, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "certificate_template.version_created",
        entityType: "certificate_template",
        entityId: cloned.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: {
          priorTemplateId: existing.id,
          versionNumber: cloned.versionNumber,
          status: cloned.status,
        },
      });
      return cloned;
    }

    const nextStatus = input.publish ? "published" : existing.status;
    let nextActive = existing.isActive;
    if (input.publish && (input.setActive ?? true)) {
      await tx
        .update(iiCertificateTemplates)
        .set({ isActive: false, updatedAt: now })
        .where(eq(iiCertificateTemplates.cohortId, existing.cohortId));
      nextActive = true;
    }

    const [updated] = await tx
      .update(iiCertificateTemplates)
      .set({
        name: input.name !== undefined ? input.name.trim() : existing.name,
        templateAssetId: input.templateAssetId ?? existing.templateAssetId,
        renderConfiguration:
          input.renderConfiguration ?? existing.renderConfiguration,
        status: nextStatus,
        isActive: nextActive,
        updatedAt: now,
      })
      .where(eq(iiCertificateTemplates.id, existing.id))
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.updated",
      entityType: "certificate_template",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { status: updated.status, isActive: updated.isActive },
    });
    return updated;
  });
}

export async function activatePublishedCertificateTemplate(input: {
  actor: AdminSessionContext;
  templateId: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CertificateTemplateRecord> {
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const target = store.certificateTemplates.find(
      t => t.id === input.templateId,
    );
    if (!target) throw new NotFoundError("Certificate template not found.");

    for (const t of store.certificateTemplates) {
      if (t.cohortId === target.cohortId) {
        t.isActive = t.id === target.id;
      }
    }
    target.status = "published";
    target.isActive = true;
    target.updatedAt = now;

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.activated",
      entityType: "certificate_template",
      entityId: target.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: target.cohortId, versionNumber: target.versionNumber },
    });
    return target;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [target] = await tx
      .select()
      .from(iiCertificateTemplates)
      .where(eq(iiCertificateTemplates.id, input.templateId))
      .limit(1);
    if (!target) throw new NotFoundError("Certificate template not found.");

    await tx
      .update(iiCertificateTemplates)
      .set({ isActive: false, updatedAt: now })
      .where(eq(iiCertificateTemplates.cohortId, target.cohortId));

    const [updated] = await tx
      .update(iiCertificateTemplates)
      .set({ status: "published", isActive: true, updatedAt: now })
      .where(eq(iiCertificateTemplates.id, target.id))
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate_template.activated",
      entityType: "certificate_template",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: updated.cohortId, versionNumber: updated.versionNumber },
    });

    return updated;
  });
}

// ---------------------------------------------------------------------------
// Module #7: Eligibility Evaluation & Retry-Safe Certificate Issuance
// ---------------------------------------------------------------------------

export type AdminEligibilityCandidate = {
  snapshot: CertificateEligibilitySnapshotRecord;
  registrationId: string;
  registrationReference: string;
  fullName: string;
  email: string;
  activeCertificate: CertificateRecord | null;
  latestJob: CertificateIssuanceJobRecord | null;
};

export async function evaluateCohortCertificateEligibility(input: {
  actor?: AdminSessionContext | null;
  cohortId: string;
  now?: Date;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<{
  evaluatedAt: string;
  summary: { total: number; eligibleCount: number; ineligibleCount: number };
  candidates: AdminEligibilityCandidate[];
}> {
  const now = input.now ?? new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === input.cohortId);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const cfg = store.cohortConfigurations.find(
      c => c.cohortId === cohort.id,
    );
    const policy: CohortAttendancePolicy = {
      minimumCheckInsRequired: cfg?.attendancePolicy?.minimumCheckInsRequired ?? 1,
      allowSelfCheckIn: cfg?.attendancePolicy?.allowSelfCheckIn ?? true,
      lateCountsAsPresent: cfg?.attendancePolicy?.lateCountsAsPresent ?? true,
      excusedCountsAsPresent:
        cfg?.attendancePolicy?.excusedCountsAsPresent ?? true,
    };

    const sessions = store.attendanceSessions.filter(
      s => s.cohortId === cohort.id,
    );
    const records = store.attendanceRecords.filter(
      r => r.cohortId === cohort.id,
    );
    const acceptedRegs = store.registrations.filter(
      r => r.cohortId === cohort.id && r.status === "accepted",
    );
    const participantMap = new Map(store.participants.map(p => [p.id, p]));

    const candidates: AdminEligibilityCandidate[] = [];
    for (const reg of acceptedRegs) {
      const p = participantMap.get(reg.participantId);
      if (!p) continue;
      const regRecords = records.filter(r => r.registrationId === reg.id);
      const eligibility = calculateParticipantAttendanceEligibility({
        sessions,
        records: regRecords,
        policy,
      });

      const snapshot: CertificateEligibilitySnapshotRecord = {
        id: crypto.randomUUID(),
        cohortId: cohort.id,
        registrationId: reg.id,
        attendedSessionsCount: eligibility.attendedCount,
        totalApplicableSessions: eligibility.totalApplicableSessions,
        attendanceRate: Number(eligibility.rawPercentage.toFixed(2)),
        isEligible: eligibility.isEligible,
        policySnapshot: {
          ...policy,
          thresholdPercent: 60,
          rule: "strictly_greater_than_60",
        },
        evaluatedAt: now,
        evaluatedBy: input.actor?.profileId ?? null,
      };
      store.certificateEligibilitySnapshots.push(snapshot);

      const activeCert =
        store.certificates.find(
          c =>
            c.cohortId === cohort.id &&
            c.registrationId === reg.id &&
            c.status === "issued",
        ) ?? null;

      const latestJob =
        store.certificateIssuanceJobs
          .filter(
            j => j.cohortId === cohort.id && j.registrationId === reg.id,
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ??
        null;

      candidates.push({
        snapshot,
        registrationId: reg.id,
        registrationReference: reg.registrationReference,
        fullName: p.fullName,
        email: p.email,
        activeCertificate: activeCert,
        latestJob,
      });
    }

    await recordAuditEvent(null, {
      actorAdminId: input.actor?.profileId ?? null,
      actorEmailSnapshot: input.actor?.email ?? "system",
      action: "certificate.eligibility_evaluated",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        total: candidates.length,
        eligibleCount: candidates.filter(c => c.snapshot.isEligible).length,
      },
    });

    return {
      evaluatedAt: now.toISOString(),
      summary: {
        total: candidates.length,
        eligibleCount: candidates.filter(c => c.snapshot.isEligible).length,
        ineligibleCount: candidates.filter(c => !c.snapshot.isEligible).length,
      },
      candidates,
    };
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");

    const [cohort] = await tx
      .select()
      .from(iiCohorts)
      .where(eq(iiCohorts.id, input.cohortId))
      .limit(1);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const [[cfg], sessions, records, acceptedRegs, existingCerts, existingJobs] =
      await Promise.all([
        tx
          .select()
          .from(iiCohortConfigurations)
          .where(eq(iiCohortConfigurations.cohortId, cohort.id))
          .limit(1),
        tx
          .select()
          .from(iiAttendanceSessions)
          .where(eq(iiAttendanceSessions.cohortId, cohort.id)),
        tx
          .select()
          .from(iiAttendanceRecords)
          .where(eq(iiAttendanceRecords.cohortId, cohort.id)),
        tx
          .select({
            registrationId: iiRegistrations.id,
            registrationReference: iiRegistrations.registrationReference,
            fullName: iiParticipants.fullName,
            email: iiParticipants.email,
          })
          .from(iiRegistrations)
          .innerJoin(
            iiParticipants,
            eq(iiRegistrations.participantId, iiParticipants.id),
          )
          .where(
            and(
              eq(iiRegistrations.cohortId, cohort.id),
              eq(iiRegistrations.status, "accepted"),
            ),
          ),
        tx
          .select()
          .from(iiCertificates)
          .where(
            and(
              eq(iiCertificates.cohortId, cohort.id),
              eq(iiCertificates.status, "issued"),
            ),
          ),
        tx
          .select()
          .from(iiCertificateIssuanceJobs)
          .where(eq(iiCertificateIssuanceJobs.cohortId, cohort.id))
          .orderBy(desc(iiCertificateIssuanceJobs.createdAt)),
      ]);

    const policy: CohortAttendancePolicy = {
      minimumCheckInsRequired: cfg?.attendancePolicy?.minimumCheckInsRequired ?? 1,
      allowSelfCheckIn: cfg?.attendancePolicy?.allowSelfCheckIn ?? true,
      lateCountsAsPresent: cfg?.attendancePolicy?.lateCountsAsPresent ?? true,
      excusedCountsAsPresent:
        cfg?.attendancePolicy?.excusedCountsAsPresent ?? true,
    };

    const certByReg = new Map(
      existingCerts.map(c => [c.registrationId, mapDbCertificate(c)]),
    );
    const jobByReg = new Map<string, CertificateIssuanceJobRecord>();
    for (const job of existingJobs) {
      if (!jobByReg.has(job.registrationId)) {
        jobByReg.set(job.registrationId, job);
      }
    }

    const candidates: AdminEligibilityCandidate[] = [];
    for (const reg of acceptedRegs) {
      const regRecords = records.filter(
        r => r.registrationId === reg.registrationId,
      );
      const eligibility = calculateParticipantAttendanceEligibility({
        sessions,
        records: regRecords,
        policy,
      });

      const [inserted] = await tx
        .insert(iiCertificateEligibilitySnapshots)
        .values({
          cohortId: cohort.id,
          registrationId: reg.registrationId,
          attendedSessionsCount: eligibility.attendedCount,
          totalApplicableSessions: eligibility.totalApplicableSessions,
          attendanceRate: eligibility.rawPercentage.toFixed(2),
          isEligible: eligibility.isEligible,
          policySnapshot: {
            ...policy,
            thresholdPercent: 60,
            rule: "strictly_greater_than_60",
          },
          evaluatedAt: now,
          evaluatedBy: input.actor?.profileId ?? null,
        })
        .returning();

      candidates.push({
        snapshot: mapDbEligibilitySnapshot(inserted),
        registrationId: reg.registrationId,
        registrationReference: reg.registrationReference,
        fullName: reg.fullName,
        email: reg.email,
        activeCertificate: certByReg.get(reg.registrationId) ?? null,
        latestJob: jobByReg.get(reg.registrationId) ?? null,
      });
    }

    await recordAuditEvent(tx, {
      actorAdminId: input.actor?.profileId ?? null,
      actorEmailSnapshot: input.actor?.email ?? "system",
      action: "certificate.eligibility_evaluated",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        total: candidates.length,
        eligibleCount: candidates.filter(c => c.snapshot.isEligible).length,
      },
    });

    return {
      evaluatedAt: now.toISOString(),
      summary: {
        total: candidates.length,
        eligibleCount: candidates.filter(c => c.snapshot.isEligible).length,
        ineligibleCount: candidates.filter(c => !c.snapshot.isEligible).length,
      },
      candidates,
    };
  });
}

export async function getAdminCohortIssuanceOverview(cohortId: string): Promise<{
  activeTemplate: CertificateTemplateRecord | null;
  candidates: AdminEligibilityCandidate[];
  jobs: CertificateIssuanceJobRecord[];
}> {
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const activeTemplate =
      store.certificateTemplates.find(
        t =>
          t.cohortId === cohortId && t.isActive && t.status === "published",
      ) ?? null;
    const acceptedRegs = store.registrations.filter(
      r => r.cohortId === cohortId && r.status === "accepted",
    );
    const participantMap = new Map(store.participants.map(p => [p.id, p]));
    const jobs = store.certificateIssuanceJobs
      .filter(j => j.cohortId === cohortId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const candidates: AdminEligibilityCandidate[] = [];
    for (const reg of acceptedRegs) {
      const p = participantMap.get(reg.participantId);
      if (!p) continue;
      const latestSnapshot = store.certificateEligibilitySnapshots
        .filter(s => s.cohortId === cohortId && s.registrationId === reg.id)
        .sort((a, b) => b.evaluatedAt.getTime() - a.evaluatedAt.getTime())[0];

      if (!latestSnapshot) continue;
      const activeCertificate =
        store.certificates.find(
          c =>
            c.cohortId === cohortId &&
            c.registrationId === reg.id &&
            c.status === "issued",
        ) ?? null;
      const latestJob =
        jobs.find(j => j.registrationId === reg.id) ?? null;

      candidates.push({
        snapshot: latestSnapshot,
        registrationId: reg.id,
        registrationReference: reg.registrationReference,
        fullName: p.fullName,
        email: p.email,
        activeCertificate,
        latestJob,
      });
    }

    return { activeTemplate, candidates, jobs };
  }

  const [[activeTemplate], snapshots, acceptedRegs, activeCerts, jobs] =
    await Promise.all([
      db
        .select()
        .from(iiCertificateTemplates)
        .where(
          and(
            eq(iiCertificateTemplates.cohortId, cohortId),
            eq(iiCertificateTemplates.isActive, true),
            eq(iiCertificateTemplates.status, "published"),
          ),
        )
        .limit(1),
      db
        .select()
        .from(iiCertificateEligibilitySnapshots)
        .where(eq(iiCertificateEligibilitySnapshots.cohortId, cohortId))
        .orderBy(desc(iiCertificateEligibilitySnapshots.evaluatedAt)),
      db
        .select({
          registrationId: iiRegistrations.id,
          registrationReference: iiRegistrations.registrationReference,
          fullName: iiParticipants.fullName,
          email: iiParticipants.email,
        })
        .from(iiRegistrations)
        .innerJoin(
          iiParticipants,
          eq(iiRegistrations.participantId, iiParticipants.id),
        )
        .where(
          and(
            eq(iiRegistrations.cohortId, cohortId),
            eq(iiRegistrations.status, "accepted"),
          ),
        ),
      db
        .select()
        .from(iiCertificates)
        .where(
          and(
            eq(iiCertificates.cohortId, cohortId),
            eq(iiCertificates.status, "issued"),
          ),
        ),
      db
        .select()
        .from(iiCertificateIssuanceJobs)
        .where(eq(iiCertificateIssuanceJobs.cohortId, cohortId))
        .orderBy(desc(iiCertificateIssuanceJobs.createdAt)),
    ]);

  const latestSnapshotByReg = new Map<
    string,
    CertificateEligibilitySnapshotRecord
  >();
  for (const s of snapshots) {
    if (!latestSnapshotByReg.has(s.registrationId)) {
      latestSnapshotByReg.set(s.registrationId, mapDbEligibilitySnapshot(s));
    }
  }
  const certByReg = new Map(
    activeCerts.map(c => [c.registrationId, mapDbCertificate(c)]),
  );
  const jobByReg = new Map<string, CertificateIssuanceJobRecord>();
  for (const j of jobs) {
    if (!jobByReg.has(j.registrationId)) {
      jobByReg.set(j.registrationId, j);
    }
  }

  const candidates: AdminEligibilityCandidate[] = [];
  for (const reg of acceptedRegs) {
    const snap = latestSnapshotByReg.get(reg.registrationId);
    if (!snap) continue;
    candidates.push({
      snapshot: snap,
      registrationId: reg.registrationId,
      registrationReference: reg.registrationReference,
      fullName: reg.fullName,
      email: reg.email,
      activeCertificate: certByReg.get(reg.registrationId) ?? null,
      latestJob: jobByReg.get(reg.registrationId) ?? null,
    });
  }

  return {
    activeTemplate: activeTemplate ?? null,
    candidates,
    jobs,
  };
}

export async function queueCohortCertificateIssuance(input: {
  actor?: AdminSessionContext | null;
  cohortId: string;
  registrationIds?: string[];
  generationVersion?: number;
  autoProcess?: boolean;
  uploader?: CertificateAssetUploaderFn;
  emailSender?: EmailSenderFn;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<{
  queuedCount: number;
  skippedIneligible: number;
  alreadyIssuedCount: number;
  jobs: CertificateIssuanceJobRecord[];
}> {
  const generationVersion = Math.max(1, input.generationVersion ?? 1);
  const autoProcess = input.autoProcess ?? true;
  const now = new Date();
  const db = await getIiDb();

  const targetRegistrationIds: string[] = [];
  let skippedIneligible = 0;
  let alreadyIssuedCount = 0;
  const queuedJobs: CertificateIssuanceJobRecord[] = [];

  if (!db) {
    const store = getIiMemoryStore();
    const activeTemplate = store.certificateTemplates.find(
      t =>
        t.cohortId === input.cohortId &&
        t.isActive &&
        t.status === "published",
    );
    if (!activeTemplate) {
      throw new ValidationError(
        "No active published certificate template found for this cohort.",
      );
    }

    const cohortSnapshots = store.certificateEligibilitySnapshots.filter(
      s => s.cohortId === input.cohortId,
    );
    if (cohortSnapshots.length === 0) {
      await evaluateCohortCertificateEligibility({
        actor: input.actor,
        cohortId: input.cohortId,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
      });
    }

    const acceptedRegs = store.registrations.filter(
      r => r.cohortId === input.cohortId && r.status === "accepted",
    );
    const filterSet = input.registrationIds
      ? new Set(input.registrationIds)
      : null;

    for (const reg of acceptedRegs) {
      if (filterSet && !filterSet.has(reg.id)) continue;

      const latestSnapshot = store.certificateEligibilitySnapshots
        .filter(
          s => s.cohortId === input.cohortId && s.registrationId === reg.id,
        )
        .sort((a, b) => b.evaluatedAt.getTime() - a.evaluatedAt.getTime())[0];

      if (!latestSnapshot || !latestSnapshot.isEligible) {
        skippedIneligible += 1;
        continue;
      }

      const activeCert = store.certificates.find(
        c =>
          c.cohortId === input.cohortId &&
          c.registrationId === reg.id &&
          c.status === "issued",
      );
      if (activeCert) {
        alreadyIssuedCount += 1;
        continue;
      }

      const idempotencyKey = `cert:${input.cohortId}:${reg.id}:gen:${generationVersion}`;
      const existingJob = store.certificateIssuanceJobs.find(
        j => j.idempotencyKey === idempotencyKey,
      );
      if (existingJob) {
        queuedJobs.push(existingJob);
        continue;
      }

      const job: CertificateIssuanceJobRecord = {
        id: crypto.randomUUID(),
        cohortId: input.cohortId,
        registrationId: reg.id,
        certificateIdFk: null,
        status: "queued",
        attemptCount: 0,
        lastError: null,
        idempotencyKey,
        triggeredBy: input.actor?.profileId ?? null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      store.certificateIssuanceJobs.push(job);
      queuedJobs.push(job);
      targetRegistrationIds.push(reg.id);
    }
  } else {
    const [activeTemplate] = await db
      .select()
      .from(iiCertificateTemplates)
      .where(
        and(
          eq(iiCertificateTemplates.cohortId, input.cohortId),
          eq(iiCertificateTemplates.isActive, true),
          eq(iiCertificateTemplates.status, "published"),
        ),
      )
      .limit(1);

    if (!activeTemplate) {
      throw new ValidationError(
        "No active published certificate template found for this cohort.",
      );
    }

    const existingSnapshots = await db
      .select()
      .from(iiCertificateEligibilitySnapshots)
      .where(eq(iiCertificateEligibilitySnapshots.cohortId, input.cohortId))
      .limit(1);

    if (existingSnapshots.length === 0) {
      await evaluateCohortCertificateEligibility({
        actor: input.actor,
        cohortId: input.cohortId,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
      });
    }

    const [snapshots, acceptedRegs, activeCerts] = await Promise.all([
      db
        .select()
        .from(iiCertificateEligibilitySnapshots)
        .where(eq(iiCertificateEligibilitySnapshots.cohortId, input.cohortId))
        .orderBy(desc(iiCertificateEligibilitySnapshots.evaluatedAt)),
      db
        .select({ id: iiRegistrations.id })
        .from(iiRegistrations)
        .where(
          and(
            eq(iiRegistrations.cohortId, input.cohortId),
            eq(iiRegistrations.status, "accepted"),
          ),
        ),
      db
        .select({ registrationId: iiCertificates.registrationId })
        .from(iiCertificates)
        .where(
          and(
            eq(iiCertificates.cohortId, input.cohortId),
            eq(iiCertificates.status, "issued"),
          ),
        ),
    ]);

    const latestByReg = new Map<string, CertificateEligibilitySnapshotRecord>();
    for (const s of snapshots) {
      if (!latestByReg.has(s.registrationId)) {
        latestByReg.set(s.registrationId, mapDbEligibilitySnapshot(s));
      }
    }
    const issuedRegSet = new Set(activeCerts.map(c => c.registrationId));
    const filterSet = input.registrationIds
      ? new Set(input.registrationIds)
      : null;

    for (const reg of acceptedRegs) {
      if (filterSet && !filterSet.has(reg.id)) continue;
      const snap = latestByReg.get(reg.id);
      if (!snap || !snap.isEligible) {
        skippedIneligible += 1;
        continue;
      }
      if (issuedRegSet.has(reg.id)) {
        alreadyIssuedCount += 1;
        continue;
      }

      const idempotencyKey = `cert:${input.cohortId}:${reg.id}:gen:${generationVersion}`;
      const [existingJob] = await db
        .select()
        .from(iiCertificateIssuanceJobs)
        .where(eq(iiCertificateIssuanceJobs.idempotencyKey, idempotencyKey))
        .limit(1);

      if (existingJob) {
        queuedJobs.push(existingJob);
        continue;
      }

      const [job] = await db
        .insert(iiCertificateIssuanceJobs)
        .values({
          cohortId: input.cohortId,
          registrationId: reg.id,
          status: "queued",
          attemptCount: 0,
          idempotencyKey,
          triggeredBy: input.actor?.profileId ?? null,
        })
        .returning();
      queuedJobs.push(job);
      targetRegistrationIds.push(reg.id);
    }
  }

  if (autoProcess) {
    const processed: CertificateIssuanceJobRecord[] = [];
    for (const job of queuedJobs) {
      if (job.status === "completed") {
        processed.push(job);
        continue;
      }
      const res = await processCertificateIssuanceJob(job.id, {
        actor: input.actor,
        uploader: input.uploader,
        emailSender: input.emailSender,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
      });
      processed.push(res);
    }
    return {
      queuedCount: targetRegistrationIds.length,
      skippedIneligible,
      alreadyIssuedCount,
      jobs: processed,
    };
  }

  return {
    queuedCount: targetRegistrationIds.length,
    skippedIneligible,
    alreadyIssuedCount,
    jobs: queuedJobs,
  };
}

export async function processCertificateIssuanceJob(
  jobId: string,
  options?: {
    actor?: AdminSessionContext | null;
    uploader?: CertificateAssetUploaderFn;
    emailSender?: EmailSenderFn;
    correlationId?: string;
    ipHash?: string | null;
  },
): Promise<CertificateIssuanceJobRecord> {
  const uploader = options?.uploader ?? defaultCertificateUploader;
  const now = new Date();
  const db = await getIiDb();

  // Step A: Claim job & verify invariant + load context
  let jobCohortId = "";
  let jobRegistrationId = "";
  let cohortTitle = "";
  let cohortSlug = "";
  let cohortCode = "";
  let holderName = "";
  let participantEmail = "";
  let activeTemplate: CertificateTemplateRecord | null = null;
  let templateAssetUrl: string | null = null;
  let latestSnapshot: CertificateEligibilitySnapshotRecord | null = null;
  let existingActiveCertId: string | null = null;

  if (!db) {
    const store = getIiMemoryStore();
    const job = store.certificateIssuanceJobs.find(j => j.id === jobId);
    if (!job) throw new NotFoundError("Issuance job not found.");
    if (job.status === "completed") return job;

    const existingActive = store.certificates.find(
      c =>
        c.cohortId === job.cohortId &&
        c.registrationId === job.registrationId &&
        c.status === "issued",
    );
    if (existingActive) {
      job.status = "completed";
      job.certificateIdFk = existingActive.id;
      job.completedAt = now;
      job.updatedAt = now;
      job.lastError = null;
      return job;
    }

    job.status = "processing";
    job.attemptCount += 1;
    job.updatedAt = now;

    const cohort = store.cohorts.find(c => c.id === job.cohortId);
    const reg = store.registrations.find(r => r.id === job.registrationId);
    const participant = reg
      ? store.participants.find(p => p.id === reg.participantId)
      : undefined;
    const template = store.certificateTemplates.find(
      t => t.cohortId === job.cohortId && t.isActive && t.status === "published",
    );
    if (!cohort || !reg || !participant || !template) {
      job.status = "failed";
      job.lastError =
        "Missing cohort, registration, participant, or active published template.";
      job.updatedAt = new Date();
      return job;
    }

    const templateAsset = store.mediaAssets.find(
      m => m.id === template.templateAssetId,
    );
    latestSnapshot =
      store.certificateEligibilitySnapshots
        .filter(
          s =>
            s.cohortId === job.cohortId &&
            s.registrationId === job.registrationId,
        )
        .sort((a, b) => b.evaluatedAt.getTime() - a.evaluatedAt.getTime())[0] ??
      null;

    if (!latestSnapshot || !latestSnapshot.isEligible) {
      job.status = "failed";
      job.lastError = "Participant is not eligible (> 60% attendance required).";
      job.updatedAt = new Date();
      return job;
    }

    jobCohortId = cohort.id;
    jobRegistrationId = reg.id;
    cohortTitle = cohort.title;
    cohortSlug = cohort.slug;
    cohortCode = buildCohortCode(cohort);
    holderName = participant.fullName;
    participantEmail = participant.email;
    activeTemplate = template;
    templateAssetUrl = templateAsset?.secureUrl ?? null;
  } else {
    const claimResult = await withTransaction(async tx => {
      if (!tx) throw new Error("Transaction unavailable");

      const [job] = await tx
        .select()
        .from(iiCertificateIssuanceJobs)
        .where(eq(iiCertificateIssuanceJobs.id, jobId))
        .limit(1);
      if (!job) throw new NotFoundError("Issuance job not found.");
      if (job.status === "completed") {
        return { doneJob: job };
      }

      const [existingActive] = await tx
        .select()
        .from(iiCertificates)
        .where(
          and(
            eq(iiCertificates.cohortId, job.cohortId),
            eq(iiCertificates.registrationId, job.registrationId),
            eq(iiCertificates.status, "issued"),
          ),
        )
        .limit(1);

      if (existingActive) {
        const [completed] = await tx
          .update(iiCertificateIssuanceJobs)
          .set({
            status: "completed",
            certificateIdFk: existingActive.id,
            completedAt: now,
            updatedAt: now,
            lastError: null,
          })
          .where(eq(iiCertificateIssuanceJobs.id, job.id))
          .returning();
        return { doneJob: completed };
      }

      await tx
        .update(iiCertificateIssuanceJobs)
        .set({
          status: "processing",
          attemptCount: job.attemptCount + 1,
          updatedAt: now,
        })
        .where(eq(iiCertificateIssuanceJobs.id, job.id));

      const [[cohort], [regRow], [templateRow], [snapRow]] = await Promise.all([
        tx
          .select()
          .from(iiCohorts)
          .where(eq(iiCohorts.id, job.cohortId))
          .limit(1),
        tx
          .select({
            id: iiRegistrations.id,
            fullName: iiParticipants.fullName,
            email: iiParticipants.email,
          })
          .from(iiRegistrations)
          .innerJoin(
            iiParticipants,
            eq(iiRegistrations.participantId, iiParticipants.id),
          )
          .where(eq(iiRegistrations.id, job.registrationId))
          .limit(1),
        tx
          .select({
            template: iiCertificateTemplates,
            assetUrl: iiMediaAssets.secureUrl,
          })
          .from(iiCertificateTemplates)
          .leftJoin(
            iiMediaAssets,
            eq(iiCertificateTemplates.templateAssetId, iiMediaAssets.id),
          )
          .where(
            and(
              eq(iiCertificateTemplates.cohortId, job.cohortId),
              eq(iiCertificateTemplates.isActive, true),
              eq(iiCertificateTemplates.status, "published"),
            ),
          )
          .limit(1),
        tx
          .select()
          .from(iiCertificateEligibilitySnapshots)
          .where(
            and(
              eq(iiCertificateEligibilitySnapshots.cohortId, job.cohortId),
              eq(
                iiCertificateEligibilitySnapshots.registrationId,
                job.registrationId,
              ),
            ),
          )
          .orderBy(desc(iiCertificateEligibilitySnapshots.evaluatedAt))
          .limit(1),
      ]);

      return {
        doneJob: null,
        job,
        cohort,
        regRow,
        templateRow,
        snapRow,
      };
    });

    if (claimResult.doneJob) return claimResult.doneJob;
    if (
      !claimResult.cohort ||
      !claimResult.regRow ||
      !claimResult.templateRow ||
      !claimResult.snapRow ||
      !claimResult.snapRow.isEligible
    ) {
      const errMsg = !claimResult.snapRow?.isEligible
        ? "Participant is not eligible (> 60% attendance required)."
        : "Missing cohort, registration, participant, or active published template.";
      const [failed] = await db
        .update(iiCertificateIssuanceJobs)
        .set({
          status: "failed",
          lastError: errMsg,
          updatedAt: new Date(),
        })
        .where(eq(iiCertificateIssuanceJobs.id, jobId))
        .returning();
      return failed;
    }

    jobCohortId = claimResult.cohort.id;
    jobRegistrationId = claimResult.regRow.id;
    cohortTitle = claimResult.cohort.title;
    cohortSlug = claimResult.cohort.slug;
    cohortCode = buildCohortCode(claimResult.cohort);
    holderName = claimResult.regRow.fullName;
    participantEmail = claimResult.regRow.email;
    activeTemplate = claimResult.templateRow.template;
    templateAssetUrl = claimResult.templateRow.assetUrl ?? null;
    latestSnapshot = mapDbEligibilitySnapshot(claimResult.snapRow);
  }

  // Step B: Render & Upload Outside Transaction
  const { certificateId, suffix } = generateCertificateId(cohortCode);
  let uploaded: {
    publicId: string;
    mediaAssetId: string | null;
    secureUrl: string;
  };

  try {
    const svgContent = renderCertificateSvg({
      renderConfiguration: activeTemplate.renderConfiguration,
      templateAssetUrl,
      holderName,
      certificateId,
      cohortTitle,
      issuedAt: now,
    });
    uploaded = await uploader({
      cohortId: jobCohortId,
      holderName,
      certificateId,
      svgContent,
      adminId: options?.actor?.profileId ?? null,
    });
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : "Certificate rendering/upload failed.";
    if (!db) {
      const store = getIiMemoryStore();
      const job = store.certificateIssuanceJobs.find(j => j.id === jobId)!;
      job.status = "failed";
      job.lastError = errorMsg;
      job.updatedAt = new Date();
      return job;
    }
    const [failed] = await db
      .update(iiCertificateIssuanceJobs)
      .set({
        status: "failed",
        lastError: errorMsg,
        updatedAt: new Date(),
      })
      .where(eq(iiCertificateIssuanceJobs.id, jobId))
      .returning();
    return failed;
  }

  // Step C: Commit Certificate, Job Completion, Audit & Outbox Event inside short transaction
  const retrievalPath =
    cohortSlug === "1.0"
      ? "/1.0/certificate"
      : `/cohorts/${cohortSlug}/certificate`;
  const verifyPath = "/verify-certificate";
  let outboxEventId: string | null = null;

  if (!db) {
    const store = getIiMemoryStore();
    const job = store.certificateIssuanceJobs.find(j => j.id === jobId)!;
    const dupActive = store.certificates.find(
      c =>
        c.cohortId === jobCohortId &&
        c.registrationId === jobRegistrationId &&
        c.status === "issued",
    );
    if (dupActive) {
      job.status = "completed";
      job.certificateIdFk = dupActive.id;
      job.completedAt = now;
      job.updatedAt = now;
      job.lastError = null;
      return job;
    }

    const certRecord: CertificateRecord = {
      id: crypto.randomUUID(),
      cohortId: jobCohortId,
      registrationId: jobRegistrationId,
      certificateTemplateId: activeTemplate.id,
      eligibilitySnapshotId: latestSnapshot?.id ?? null,
      certificateId,
      certificateIdSuffix: suffix,
      holderNameSnapshot: holderName,
      normalizedHolderName: normalizeHolderName(holderName),
      attendanceRateSnapshot: latestSnapshot?.attendanceRate ?? null,
      eligibilityPolicySnapshot: latestSnapshot?.policySnapshot ?? null,
      status: "issued",
      supersededById: null,
      issuedAt: now,
      issuedBy: options?.actor?.profileId ?? null,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
      assetPublicId: uploaded.publicId,
      mediaAssetId: uploaded.mediaAssetId,
      createdAt: now,
      updatedAt: now,
    };
    store.certificates.push(certRecord);
    existingActiveCertId = certRecord.id;

    job.status = "completed";
    job.certificateIdFk = certRecord.id;
    job.completedAt = now;
    job.updatedAt = now;
    job.lastError = null;

    await recordAuditEvent(null, {
      actorAdminId: options?.actor?.profileId ?? null,
      actorEmailSnapshot: options?.actor?.email ?? "system",
      action: "certificate.issued",
      entityType: "certificate",
      entityId: certRecord.id,
      correlationId: options?.correlationId,
      ipHash: options?.ipHash,
      summary: {
        cohortId: jobCohortId,
        registrationId: jobRegistrationId,
        certificateId: certRecord.certificateId,
      },
    });

    const outbox = await enqueueOutboxEvent(null, {
      eventType: "certificate.issued",
      payloadVersion: 1,
      idempotencyKey: `cert-issued:${certRecord.id}`,
      payload: {
        certificateRecordId: certRecord.id,
        certificateId: certRecord.certificateId,
        cohortId: jobCohortId,
        cohortSlug,
        cohortTitle,
        participantName: holderName,
        participantEmail,
        retrievalPath,
        verifyPath,
      },
    });
    outboxEventId = outbox.id;
  } else {
    const commitResult = await withTransaction(async tx => {
      if (!tx) throw new Error("Transaction unavailable");

      const [dupActive] = await tx
        .select()
        .from(iiCertificates)
        .where(
          and(
            eq(iiCertificates.cohortId, jobCohortId),
            eq(iiCertificates.registrationId, jobRegistrationId),
            eq(iiCertificates.status, "issued"),
          ),
        )
        .limit(1);

      if (dupActive) {
        const [doneJob] = await tx
          .update(iiCertificateIssuanceJobs)
          .set({
            status: "completed",
            certificateIdFk: dupActive.id,
            completedAt: now,
            updatedAt: now,
            lastError: null,
          })
          .where(eq(iiCertificateIssuanceJobs.id, jobId))
          .returning();
        return { job: doneJob, outboxId: null as string | null };
      }

      const [insertedCert] = await tx
        .insert(iiCertificates)
        .values({
          cohortId: jobCohortId,
          registrationId: jobRegistrationId,
          certificateTemplateId: activeTemplate!.id,
          eligibilitySnapshotId: latestSnapshot?.id ?? null,
          certificateId,
          certificateIdSuffix: suffix,
          holderNameSnapshot: holderName,
          normalizedHolderName: normalizeHolderName(holderName),
          attendanceRateSnapshot:
            latestSnapshot?.attendanceRate !== undefined
              ? latestSnapshot.attendanceRate.toFixed(2)
              : null,
          eligibilityPolicySnapshot: latestSnapshot?.policySnapshot ?? null,
          status: "issued",
          issuedAt: now,
          issuedBy: options?.actor?.profileId ?? null,
          assetPublicId: uploaded.publicId,
          mediaAssetId: uploaded.mediaAssetId,
        })
        .returning();

      const [doneJob] = await tx
        .update(iiCertificateIssuanceJobs)
        .set({
          status: "completed",
          certificateIdFk: insertedCert.id,
          completedAt: now,
          updatedAt: now,
          lastError: null,
        })
        .where(eq(iiCertificateIssuanceJobs.id, jobId))
        .returning();

      await recordAuditEvent(tx, {
        actorAdminId: options?.actor?.profileId ?? null,
        actorEmailSnapshot: options?.actor?.email ?? "system",
        action: "certificate.issued",
        entityType: "certificate",
        entityId: insertedCert.id,
        correlationId: options?.correlationId,
        ipHash: options?.ipHash,
        summary: {
          cohortId: jobCohortId,
          registrationId: jobRegistrationId,
          certificateId: insertedCert.certificateId,
        },
      });

      const outbox = await enqueueOutboxEvent(tx, {
        eventType: "certificate.issued",
        payloadVersion: 1,
        idempotencyKey: `cert-issued:${insertedCert.id}`,
        payload: {
          certificateRecordId: insertedCert.id,
          certificateId: insertedCert.certificateId,
          cohortId: jobCohortId,
          cohortSlug,
          cohortTitle,
          participantName: holderName,
          participantEmail,
          retrievalPath,
          verifyPath,
        },
      });

      return { job: doneJob, outboxId: outbox.id };
    });

    outboxEventId = commitResult.outboxId;
    if (!outboxEventId) {
      return commitResult.job;
    }
    existingActiveCertId = commitResult.job.certificateIdFk;
  }

  if (outboxEventId) {
    try {
      await processOutboxEventById(outboxEventId, {
        sender: options?.emailSender,
      });
    } catch {
      // Non-fatal: outbox event remains queued/failed for scheduled retry
    }
  }

  if (!db) {
    return getIiMemoryStore().certificateIssuanceJobs.find(
      j => j.id === jobId,
    )!;
  }
  const [finalJob] = await db
    .select()
    .from(iiCertificateIssuanceJobs)
    .where(eq(iiCertificateIssuanceJobs.id, jobId))
    .limit(1);
  return finalJob;
}

export async function retryFailedCohortIssuanceJobs(input: {
  actor?: AdminSessionContext | null;
  cohortId: string;
  jobId?: string;
  uploader?: CertificateAssetUploaderFn;
  emailSender?: EmailSenderFn;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<{ retriedCount: number; jobs: CertificateIssuanceJobRecord[] }> {
  const db = await getIiDb();
  let targetJobIds: string[] = [];

  if (!db) {
    const store = getIiMemoryStore();
    targetJobIds = store.certificateIssuanceJobs
      .filter(
        j =>
          j.cohortId === input.cohortId &&
          (!input.jobId || j.id === input.jobId) &&
          (j.status === "failed" || j.status === "queued"),
      )
      .map(j => j.id);
  } else {
    const rows = await db
      .select({ id: iiCertificateIssuanceJobs.id })
      .from(iiCertificateIssuanceJobs)
      .where(
        and(
          eq(iiCertificateIssuanceJobs.cohortId, input.cohortId),
          ...(input.jobId ? [eq(iiCertificateIssuanceJobs.id, input.jobId)] : []),
        ),
      );
    const full = await db
      .select()
      .from(iiCertificateIssuanceJobs)
      .where(
        rows.length
          ? inArray(
              iiCertificateIssuanceJobs.id,
              rows.map(r => r.id),
            )
          : eq(iiCertificateIssuanceJobs.cohortId, input.cohortId),
      );
    targetJobIds = full
      .filter(j => j.status === "failed" || j.status === "queued")
      .map(j => j.id);
  }

  const jobs: CertificateIssuanceJobRecord[] = [];
  for (const id of targetJobIds) {
    const processed = await processCertificateIssuanceJob(id, {
      actor: input.actor,
      uploader: input.uploader,
      emailSender: input.emailSender,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
    });
    jobs.push(processed);
  }

  return { retriedCount: jobs.length, jobs };
}

export async function triggerAutomaticCohortIssuanceIfReady(
  cohortId: string,
  options?: {
    uploader?: CertificateAssetUploaderFn;
    emailSender?: EmailSenderFn;
  },
) {
  const db = await getIiDb();
  let cohortStatus: IiCohort["status"] | undefined;
  let issuanceMode: "automatic" | "manual" = "manual";
  let hasActiveTemplate = false;

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === cohortId);
    const cfg = store.cohortConfigurations.find(c => c.cohortId === cohortId);
    cohortStatus = cohort?.status;
    issuanceMode = cfg?.certificateIssuanceMode ?? "manual";
    hasActiveTemplate = store.certificateTemplates.some(
      t => t.cohortId === cohortId && t.isActive && t.status === "published",
    );
  } else {
    const [[cohort], [cfg], [tpl]] = await Promise.all([
      db.select().from(iiCohorts).where(eq(iiCohorts.id, cohortId)).limit(1),
      db
        .select()
        .from(iiCohortConfigurations)
        .where(eq(iiCohortConfigurations.cohortId, cohortId))
        .limit(1),
      db
        .select({ id: iiCertificateTemplates.id })
        .from(iiCertificateTemplates)
        .where(
          and(
            eq(iiCertificateTemplates.cohortId, cohortId),
            eq(iiCertificateTemplates.isActive, true),
            eq(iiCertificateTemplates.status, "published"),
          ),
        )
        .limit(1),
    ]);
    cohortStatus = cohort?.status;
    issuanceMode = cfg?.certificateIssuanceMode ?? "manual";
    hasActiveTemplate = Boolean(tpl);
  }

  if (
    cohortStatus !== "completed" ||
    issuanceMode !== "automatic" ||
    !hasActiveTemplate
  ) {
    return null;
  }

  return queueCohortCertificateIssuance({
    cohortId,
    autoProcess: true,
    uploader: options?.uploader,
    emailSender: options?.emailSender,
  });
}

// ---------------------------------------------------------------------------
// Module #8: Certificate Records (Search, Controlled Reissue & Revocation)
// ---------------------------------------------------------------------------

export type OutboxDeliveryStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "dead_letter";

export type AdminCertificateListItem = CertificateRecord & {
  participantEmail: string;
  registrationReference: string;
  outboxStatus: OutboxDeliveryStatus | "not_queued";
  outboxLastError: string | null;
};

export async function listCohortCertificatesForAdmin(filter: {
  cohortId?: string;
  status?: CertificateStatus;
  search?: string;
}): Promise<AdminCertificateListItem[]> {
  const db = await getIiDb();
  const cleanSearch = filter.search?.trim().toLowerCase() || "";

  if (!db) {
    const store = getIiMemoryStore();
    const regMap = new Map(store.registrations.map(r => [r.id, r]));
    const participantMap = new Map(store.participants.map(p => [p.id, p]));

    return store.certificates
      .filter(c => {
        if (filter.cohortId && c.cohortId !== filter.cohortId) return false;
        if (filter.status && c.status !== filter.status) return false;
        return true;
      })
      .map(c => {
        const reg = regMap.get(c.registrationId);
        const participant = reg
          ? participantMap.get(reg.participantId)
          : undefined;
        const outbox = store.outboxEvents.find(
          ev =>
            ev.idempotencyKey === `cert-issued:${c.id}` ||
            ev.idempotencyKey === `cert-reissued:${c.id}`,
        );
        return {
          ...c,
          participantEmail: participant?.email ?? "",
          registrationReference: reg?.registrationReference ?? "",
          outboxStatus: (outbox?.status ??
            "not_queued") as OutboxDeliveryStatus | "not_queued",
          outboxLastError: outbox?.lastError ?? null,
        };
      })
      .filter(item => {
        if (!cleanSearch) return true;
        return (
          item.certificateId.toLowerCase().includes(cleanSearch) ||
          item.holderNameSnapshot.toLowerCase().includes(cleanSearch) ||
          item.participantEmail.toLowerCase().includes(cleanSearch) ||
          item.registrationReference.toLowerCase().includes(cleanSearch)
        );
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  const rows = await db
    .select({
      cert: iiCertificates,
      email: iiParticipants.email,
      registrationReference: iiRegistrations.registrationReference,
    })
    .from(iiCertificates)
    .innerJoin(
      iiRegistrations,
      eq(iiCertificates.registrationId, iiRegistrations.id),
    )
    .innerJoin(
      iiParticipants,
      eq(iiRegistrations.participantId, iiParticipants.id),
    )
    .where(
      filter.cohortId
        ? eq(iiCertificates.cohortId, filter.cohortId)
        : undefined,
    )
    .orderBy(desc(iiCertificates.createdAt));

  const idempKeys = rows.flatMap(r => [
    `cert-issued:${r.cert.id}`,
    `cert-reissued:${r.cert.id}`,
  ]);

  const outboxRows = idempKeys.length
    ? await db
        .select()
        .from(iiOutboxEvents)
        .where(inArray(iiOutboxEvents.idempotencyKey, idempKeys))
    : [];
  const outboxMap = new Map(outboxRows.map(ev => [ev.idempotencyKey, ev]));

  return rows
    .filter(r => !filter.status || r.cert.status === filter.status)
    .map(r => {
      const mapped = mapDbCertificate(r.cert);
      const outbox =
        outboxMap.get(`cert-reissued:${r.cert.id}`) ??
        outboxMap.get(`cert-issued:${r.cert.id}`);
      return {
        ...mapped,
        participantEmail: r.email,
        registrationReference: r.registrationReference,
        outboxStatus: (outbox?.status ??
          "not_queued") as OutboxDeliveryStatus | "not_queued",
        outboxLastError: outbox?.lastError ?? null,
      };
    })
    .filter(item => {
      if (!cleanSearch) return true;
      return (
        item.certificateId.toLowerCase().includes(cleanSearch) ||
        item.holderNameSnapshot.toLowerCase().includes(cleanSearch) ||
        item.participantEmail.toLowerCase().includes(cleanSearch) ||
        item.registrationReference.toLowerCase().includes(cleanSearch)
      );
    });
}

export async function revokeCertificate(input: {
  actor: AdminSessionContext;
  certificateRecordId: string;
  reason: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CertificateRecord> {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 3) {
    throw new ValidationError(
      "A revocation reason (at least 3 characters) is required.",
    );
  }

  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cert = store.certificates.find(
      c => c.id === input.certificateRecordId,
    );
    if (!cert) throw new NotFoundError("Certificate record not found.");
    if (cert.status === "superseded") {
      throw new ValidationError(
        "Superseded certificates cannot be directly revoked.",
      );
    }

    cert.status = "revoked";
    cert.revokedAt = now;
    cert.revokedBy = input.actor.profileId;
    cert.revocationReason = cleanReason;
    cert.updatedAt = now;

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate.revoked",
      entityType: "certificate",
      entityId: cert.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        certificateId: cert.certificateId,
        reason: cleanReason,
      },
    });
    return cert;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [existing] = await tx
      .select()
      .from(iiCertificates)
      .where(eq(iiCertificates.id, input.certificateRecordId))
      .limit(1);
    if (!existing) throw new NotFoundError("Certificate record not found.");
    if (existing.status === "superseded") {
      throw new ValidationError(
        "Superseded certificates cannot be directly revoked.",
      );
    }

    const [updated] = await tx
      .update(iiCertificates)
      .set({
        status: "revoked",
        revokedAt: now,
        revokedBy: input.actor.profileId,
        revocationReason: cleanReason,
        updatedAt: now,
      })
      .where(eq(iiCertificates.id, existing.id))
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate.revoked",
      entityType: "certificate",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        certificateId: updated.certificateId,
        reason: cleanReason,
      },
    });

    return mapDbCertificate(updated);
  });
}

export async function reissueCertificate(input: {
  actor: AdminSessionContext;
  certificateRecordId: string;
  correctedHolderName: string;
  reason: string;
  uploader?: CertificateAssetUploaderFn;
  emailSender?: EmailSenderFn;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CertificateRecord> {
  const cleanName = input.correctedHolderName.trim().replace(/\s+/g, " ");
  const cleanReason = input.reason.trim();
  if (cleanName.length < 2) {
    throw new ValidationError("Corrected holder name is too short.");
  }
  if (cleanReason.length < 3) {
    throw new ValidationError("A correction/reissue reason is required.");
  }

  const uploader = input.uploader ?? defaultCertificateUploader;
  const now = new Date();
  const db = await getIiDb();

  let oldCert: CertificateRecord;
  let cohort: IiCohort;
  let template: CertificateTemplateRecord;
  let templateAssetUrl: string | null = null;
  let participantEmail = "";

  if (!db) {
    const store = getIiMemoryStore();
    const foundCert = store.certificates.find(
      c => c.id === input.certificateRecordId,
    );
    if (!foundCert) throw new NotFoundError("Certificate record not found.");
    if (foundCert.status === "superseded") {
      throw new ValidationError(
        "This certificate has already been superseded by a newer issuance.",
      );
    }

    const foundCohort = store.cohorts.find(c => c.id === foundCert.cohortId);
    const foundReg = store.registrations.find(
      r => r.id === foundCert.registrationId,
    );
    const foundParticipant = foundReg
      ? store.participants.find(p => p.id === foundReg.participantId)
      : undefined;
    const activeTpl =
      store.certificateTemplates.find(
        t =>
          t.cohortId === foundCert.cohortId &&
          t.isActive &&
          t.status === "published",
      ) ??
      store.certificateTemplates.find(
        t => t.id === foundCert.certificateTemplateId,
      );

    if (!foundCohort || !foundParticipant || !activeTpl) {
      throw new NotFoundError("Related cohort, participant, or template missing.");
    }

    oldCert = foundCert;
    cohort = foundCohort;
    template = activeTpl;
    templateAssetUrl =
      store.mediaAssets.find(m => m.id === activeTpl.templateAssetId)
        ?.secureUrl ?? null;
    participantEmail = foundParticipant.email;
  } else {
    const [foundCert] = await db
      .select()
      .from(iiCertificates)
      .where(eq(iiCertificates.id, input.certificateRecordId))
      .limit(1);
    if (!foundCert) throw new NotFoundError("Certificate record not found.");
    if (foundCert.status === "superseded") {
      throw new ValidationError(
        "This certificate has already been superseded by a newer issuance.",
      );
    }

    const [[foundCohort], [regRow], [activeTplRow]] = await Promise.all([
      db
        .select()
        .from(iiCohorts)
        .where(eq(iiCohorts.id, foundCert.cohortId))
        .limit(1),
      db
        .select({ email: iiParticipants.email })
        .from(iiRegistrations)
        .innerJoin(
          iiParticipants,
          eq(iiRegistrations.participantId, iiParticipants.id),
        )
        .where(eq(iiRegistrations.id, foundCert.registrationId))
        .limit(1),
      db
        .select({
          template: iiCertificateTemplates,
          assetUrl: iiMediaAssets.secureUrl,
        })
        .from(iiCertificateTemplates)
        .leftJoin(
          iiMediaAssets,
          eq(iiCertificateTemplates.templateAssetId, iiMediaAssets.id),
        )
        .where(
          and(
            eq(iiCertificateTemplates.cohortId, foundCert.cohortId),
            eq(iiCertificateTemplates.isActive, true),
            eq(iiCertificateTemplates.status, "published"),
          ),
        )
        .limit(1),
    ]);

    let tplRow = activeTplRow;
    if (!tplRow) {
      const [fallbackTpl] = await db
        .select({
          template: iiCertificateTemplates,
          assetUrl: iiMediaAssets.secureUrl,
        })
        .from(iiCertificateTemplates)
        .leftJoin(
          iiMediaAssets,
          eq(iiCertificateTemplates.templateAssetId, iiMediaAssets.id),
        )
        .where(eq(iiCertificateTemplates.id, foundCert.certificateTemplateId))
        .limit(1);
      tplRow = fallbackTpl;
    }

    if (!foundCohort || !regRow || !tplRow) {
      throw new NotFoundError("Related cohort, participant, or template missing.");
    }

    oldCert = mapDbCertificate(foundCert);
    cohort = foundCohort;
    template = tplRow.template;
    templateAssetUrl = tplRow.assetUrl ?? null;
    participantEmail = regRow.email;
  }

  const cohortCode = buildCohortCode(cohort);
  const { certificateId, suffix } = generateCertificateId(cohortCode);
  const svgContent = renderCertificateSvg({
    renderConfiguration: template.renderConfiguration,
    templateAssetUrl,
    holderName: cleanName,
    certificateId,
    cohortTitle: cohort.title,
    issuedAt: now,
  });

  const uploaded = await uploader({
    cohortId: cohort.id,
    holderName: cleanName,
    certificateId,
    svgContent,
    adminId: input.actor.profileId,
  });

  const retrievalPath =
    cohort.slug === "1.0"
      ? "/1.0/certificate"
      : `/cohorts/${cohort.slug}/certificate`;
  const verifyPath = "/verify-certificate";

  let newCert: CertificateRecord;
  let outboxEventId: string;

  if (!db) {
    const store = getIiMemoryStore();
    const newId = crypto.randomUUID();
    oldCert.status = "superseded";
    oldCert.supersededById = newId;
    oldCert.updatedAt = now;

    newCert = {
      id: newId,
      cohortId: cohort.id,
      registrationId: oldCert.registrationId,
      certificateTemplateId: template.id,
      eligibilitySnapshotId: oldCert.eligibilitySnapshotId,
      certificateId,
      certificateIdSuffix: suffix,
      holderNameSnapshot: cleanName,
      normalizedHolderName: normalizeHolderName(cleanName),
      attendanceRateSnapshot: oldCert.attendanceRateSnapshot,
      eligibilityPolicySnapshot: oldCert.eligibilityPolicySnapshot,
      status: "issued",
      supersededById: null,
      issuedAt: now,
      issuedBy: input.actor.profileId,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
      assetPublicId: uploaded.publicId,
      mediaAssetId: uploaded.mediaAssetId,
      createdAt: now,
      updatedAt: now,
    };
    store.certificates.push(newCert);

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "certificate.reissued",
      entityType: "certificate",
      entityId: newCert.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        previousCertificateRecordId: oldCert.id,
        previousCertificateId: oldCert.certificateId,
        newCertificateId: newCert.certificateId,
        reason: cleanReason,
      },
    });

    const outbox = await enqueueOutboxEvent(null, {
      eventType: "certificate.reissued",
      payloadVersion: 1,
      idempotencyKey: `cert-reissued:${newCert.id}`,
      payload: {
        certificateRecordId: newCert.id,
        certificateId: newCert.certificateId,
        cohortId: cohort.id,
        cohortSlug: cohort.slug,
        cohortTitle: cohort.title,
        participantName: cleanName,
        participantEmail,
        retrievalPath,
        verifyPath,
        reason: cleanReason,
      },
    });
    outboxEventId = outbox.id;
  } else {
    const committed = await withTransaction(async tx => {
      if (!tx) throw new Error("Transaction unavailable");

      const newId = crypto.randomUUID();

      // Mark prior certificate superseded first so uq_ii_certificates_active allows new issued row
      await tx
        .update(iiCertificates)
        .set({
          status: "superseded",
          supersededById: newId,
          updatedAt: now,
        })
        .where(eq(iiCertificates.id, oldCert.id));

      const [inserted] = await tx
        .insert(iiCertificates)
        .values({
          id: newId,
          cohortId: cohort.id,
          registrationId: oldCert.registrationId,
          certificateTemplateId: template.id,
          eligibilitySnapshotId: oldCert.eligibilitySnapshotId,
          certificateId,
          certificateIdSuffix: suffix,
          holderNameSnapshot: cleanName,
          normalizedHolderName: normalizeHolderName(cleanName),
          attendanceRateSnapshot:
            oldCert.attendanceRateSnapshot !== null
              ? oldCert.attendanceRateSnapshot.toFixed(2)
              : null,
          eligibilityPolicySnapshot: oldCert.eligibilityPolicySnapshot,
          status: "issued",
          issuedAt: now,
          issuedBy: input.actor.profileId,
          assetPublicId: uploaded.publicId,
          mediaAssetId: uploaded.mediaAssetId,
        })
        .returning();

      await recordAuditEvent(tx, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "certificate.reissued",
        entityType: "certificate",
        entityId: inserted.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: {
          previousCertificateRecordId: oldCert.id,
          previousCertificateId: oldCert.certificateId,
          newCertificateId: inserted.certificateId,
          reason: cleanReason,
        },
      });

      const outbox = await enqueueOutboxEvent(tx, {
        eventType: "certificate.reissued",
        payloadVersion: 1,
        idempotencyKey: `cert-reissued:${inserted.id}`,
        payload: {
          certificateRecordId: inserted.id,
          certificateId: inserted.certificateId,
          cohortId: cohort.id,
          cohortSlug: cohort.slug,
          cohortTitle: cohort.title,
          participantName: cleanName,
          participantEmail,
          retrievalPath,
          verifyPath,
          reason: cleanReason,
        },
      });

      return { cert: mapDbCertificate(inserted), outboxId: outbox.id };
    });

    newCert = committed.cert;
    outboxEventId = committed.outboxId;
  }

  try {
    await processOutboxEventById(outboxEventId, {
      sender: input.emailSender,
    });
  } catch {
    // Non-fatal
  }

  return newCert;
}

// ---------------------------------------------------------------------------
// Public Flows: Retrieval, Download Streaming & Verification
// ---------------------------------------------------------------------------

export async function getPublicCohortCertificatePortal(
  slug: string,
  now: Date = new Date(),
): Promise<{
  cohort: {
    id: string;
    slug: string;
    title: string;
    editionLabel: string;
  };
  released: boolean;
  releaseAt: string | null;
} | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;
  const db = await getIiDb();

  let cohort: IiCohort | undefined;
  let config: IiCohortConfiguration | undefined;

  if (!db) {
    const store = getIiMemoryStore();
    cohort = store.cohorts.find(
      c =>
        c.slug.toLowerCase() === cleanSlug &&
        c.status !== "draft" &&
        c.publishedAt !== null,
    );
    if (!cohort) return null;
    config = store.cohortConfigurations.find(c => c.cohortId === cohort!.id);
  } else {
    const [cohortRow] = await db
      .select()
      .from(iiCohorts)
      .where(eq(iiCohorts.slug, cleanSlug))
      .limit(1);
    if (
      !cohortRow ||
      cohortRow.status === "draft" ||
      cohortRow.publishedAt === null
    ) {
      return null;
    }
    cohort = cohortRow;
    const [cfgRow] = await db
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, cohort.id))
      .limit(1);
    config = cfgRow;
  }

  const releaseAt = config?.certificateReleaseAt ?? null;
  const released = Boolean(
    releaseAt && now.getTime() >= new Date(releaseAt).getTime(),
  );

  return {
    cohort: {
      id: cohort.id,
      slug: cohort.slug,
      title: cohort.title,
      editionLabel: cohort.editionLabel,
    },
    released,
    releaseAt: releaseAt ? new Date(releaseAt).toISOString() : null,
  };
}

export async function listPublicVerificationCohorts(): Promise<
  Array<{ id: string; slug: string; title: string; editionLabel: string }>
> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return store.cohorts
      .filter(c => c.status !== "draft" && c.publishedAt !== null)
      .map(c => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        editionLabel: c.editionLabel,
      }));
  }

  const rows = await db
    .select({
      id: iiCohorts.id,
      slug: iiCohorts.slug,
      title: iiCohorts.title,
      editionLabel: iiCohorts.editionLabel,
    })
    .from(iiCohorts)
    .where(eq(iiCohorts.status, "completed"));

  if (rows.length > 0) return rows;

  const published = await db
    .select({
      id: iiCohorts.id,
      slug: iiCohorts.slug,
      title: iiCohorts.title,
      editionLabel: iiCohorts.editionLabel,
      status: iiCohorts.status,
      publishedAt: iiCohorts.publishedAt,
    })
    .from(iiCohorts);

  return published
    .filter(c => c.status !== "draft" && c.publishedAt !== null)
    .map(c => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      editionLabel: c.editionLabel,
    }));
}

export async function retrieveParticipantCertificate(input: {
  fullName: string;
  certificateId: string;
  cohortSlug?: string;
  ipHash?: string | null;
  now?: Date;
}): Promise<PublicCertificateRetrieveDTO> {
  const now = input.now ?? new Date();
  const ipLimit = checkRateLimit(
    `cert-retrieve:ip:${input.ipHash || "anon"}`,
    { limit: 15, windowMs: 60_000, now: now.getTime() },
  );
  if (!ipLimit.allowed) {
    throw new RateLimitError(
      "Too many retrieval attempts. Please wait a minute and try again.",
    );
  }

  const cleanNormName = normalizeHolderName(input.fullName || "");
  const cleanCertId = (input.certificateId || "").trim().toUpperCase();

  // Reject name-only or incomplete retrieval immediately with generic copy
  if (cleanNormName.length < 2 || cleanCertId.length < 6) {
    throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
  }

  const db = await getIiDb();
  let cert: CertificateRecord | null = null;
  let cohort: IiCohort | null = null;
  let config: IiCohortConfiguration | null = null;

  if (!db) {
    const store = getIiMemoryStore();
    const foundCert = store.certificates.find(
      c => c.certificateId.toUpperCase() === cleanCertId,
    );
    if (!foundCert) throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
    const foundCohort = store.cohorts.find(c => c.id === foundCert.cohortId);
    if (!foundCohort) throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
    const foundCfg =
      store.cohortConfigurations.find(c => c.cohortId === foundCohort.id) ??
      null;
    cert = foundCert;
    cohort = foundCohort;
    config = foundCfg;
  } else {
    const [foundCert] = await db
      .select()
      .from(iiCertificates)
      .where(eq(iiCertificates.certificateId, cleanCertId))
      .limit(1);
    if (!foundCert) throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
    const [[foundCohort], [foundCfg]] = await Promise.all([
      db
        .select()
        .from(iiCohorts)
        .where(eq(iiCohorts.id, foundCert.cohortId))
        .limit(1),
      db
        .select()
        .from(iiCohortConfigurations)
        .where(eq(iiCohortConfigurations.cohortId, foundCert.cohortId))
        .limit(1),
    ]);
    if (!foundCohort) throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
    cert = mapDbCertificate(foundCert);
    cohort = foundCohort;
    config = foundCfg ?? null;
  }

  if (
    input.cohortSlug?.trim() &&
    cohort.slug.toLowerCase() !== input.cohortSlug.trim().toLowerCase()
  ) {
    throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
  }

  if (cohort.status === "draft" || cohort.publishedAt === null) {
    throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
  }

  const releaseAt = config?.certificateReleaseAt ?? null;
  if (!releaseAt || now.getTime() < new Date(releaseAt).getTime()) {
    throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
  }

  if (cert.status !== "issued" || cert.normalizedHolderName !== cleanNormName) {
    throw new NotFoundError(RETRIEVAL_GENERIC_ERROR);
  }

  const token = createCertificateDownloadToken(cert.certificateId, now);

  return {
    certificateId: cert.certificateId,
    holderName: cert.holderNameSnapshot,
    cohortTitle: cohort.title,
    cohortSlug: cohort.slug,
    issuedAt: cert.issuedAt.toISOString(),
    downloadUrl: `/api/public/certificates/download?token=${encodeURIComponent(token)}`,
  };
}

export async function renderCertificateDownloadByToken(
  token: string,
  now: Date = new Date(),
): Promise<{
  filename: string;
  mimeType: string;
  content: Buffer;
}> {
  const verified = verifyCertificateDownloadToken(token, now);
  if (!verified) {
    throw new NotFoundError("Certificate download link is invalid or expired.");
  }

  const db = await getIiDb();
  let cert: CertificateRecord | null = null;
  let cohort: IiCohort | null = null;
  let config: IiCohortConfiguration | null = null;
  let template: CertificateTemplateRecord | null = null;
  let templateAssetUrl: string | null = null;

  if (!db) {
    const store = getIiMemoryStore();
    cert =
      store.certificates.find(
        c => c.certificateId === verified.certificateId,
      ) ?? null;
    if (!cert) throw new NotFoundError("Certificate not found.");
    cohort = store.cohorts.find(c => c.id === cert!.cohortId) ?? null;
    config =
      store.cohortConfigurations.find(c => c.cohortId === cert!.cohortId) ??
      null;
    template =
      store.certificateTemplates.find(
        t => t.id === cert!.certificateTemplateId,
      ) ?? null;
    templateAssetUrl = template
      ? store.mediaAssets.find(m => m.id === template!.templateAssetId)
          ?.secureUrl ?? null
      : null;
  } else {
    const [certRow] = await db
      .select()
      .from(iiCertificates)
      .where(eq(iiCertificates.certificateId, verified.certificateId))
      .limit(1);
    if (!certRow) throw new NotFoundError("Certificate not found.");
    cert = mapDbCertificate(certRow);
    const [[cohortRow], [cfgRow], [tplRow]] = await Promise.all([
      db
        .select()
        .from(iiCohorts)
        .where(eq(iiCohorts.id, cert.cohortId))
        .limit(1),
      db
        .select()
        .from(iiCohortConfigurations)
        .where(eq(iiCohortConfigurations.cohortId, cert.cohortId))
        .limit(1),
      db
        .select({
          template: iiCertificateTemplates,
          assetUrl: iiMediaAssets.secureUrl,
        })
        .from(iiCertificateTemplates)
        .leftJoin(
          iiMediaAssets,
          eq(iiCertificateTemplates.templateAssetId, iiMediaAssets.id),
        )
        .where(eq(iiCertificateTemplates.id, cert.certificateTemplateId))
        .limit(1),
    ]);
    cohort = cohortRow ?? null;
    config = cfgRow ?? null;
    template = tplRow?.template ?? null;
    templateAssetUrl = tplRow?.assetUrl ?? null;
  }

  // Enforce active issued status AND certificateReleaseAt gate even on signed tokens
  if (
    !cert ||
    !cohort ||
    cert.status !== "issued" ||
    !config?.certificateReleaseAt ||
    now.getTime() < new Date(config.certificateReleaseAt).getTime()
  ) {
    throw new NotFoundError(
      "This certificate is no longer available for download.",
    );
  }

  const svg = renderCertificateSvg({
    renderConfiguration:
      template?.renderConfiguration ?? DEFAULT_CERTIFICATE_RENDER_CONFIG,
    templateAssetUrl,
    holderName: cert.holderNameSnapshot,
    certificateId: cert.certificateId,
    cohortTitle: cohort.title,
    issuedAt: cert.issuedAt,
  });

  const safeFileSlug = cert.certificateId.replace(/[^A-Za-z0-9._-]/g, "_");
  return {
    filename: `${safeFileSlug}.svg`,
    mimeType: "image/svg+xml",
    content: Buffer.from(svg, "utf8"),
  };
}

export async function verifyCertificatePublic(input: {
  mode: "cohort_suffix" | "full_id";
  cohortSlugOrId?: string;
  suffix?: string;
  certificateId?: string;
  ipHash?: string | null;
  now?: Date;
}): Promise<{
  found: boolean;
  certificate: PublicCertificateVerificationDTO | null;
}> {
  const now = input.now ?? new Date();
  const ipLimit = checkRateLimit(
    `cert-verify:ip:${input.ipHash || "anon"}`,
    { limit: 25, windowMs: 60_000, now: now.getTime() },
  );
  if (!ipLimit.allowed) {
    throw new RateLimitError(
      "Too many verification requests. Please wait a minute and try again.",
    );
  }

  const db = await getIiDb();

  if (input.mode === "cohort_suffix") {
    const cleanCohortKey = (input.cohortSlugOrId || "").trim();
    const cleanSuffix = (input.suffix || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9.-]/g, "");

    if (!cleanCohortKey || cleanSuffix.length < 6) {
      return { found: false, certificate: null };
    }

    if (!db) {
      const store = getIiMemoryStore();
      const cohort = store.cohorts.find(
        c =>
          (c.id === cleanCohortKey ||
            c.slug.toLowerCase() === cleanCohortKey.toLowerCase()) &&
          c.status !== "draft" &&
          c.publishedAt !== null,
      );
      if (!cohort) return { found: false, certificate: null };

      const matches = store.certificates.filter(
        c =>
          c.cohortId === cohort.id &&
          c.status !== "superseded" &&
          (c.certificateId.toUpperCase().endsWith(cleanSuffix) ||
            c.certificateIdSuffix.toUpperCase() === cleanSuffix),
      );

      // Ambiguity guard: resolve ONLY if matching exactly 1 record
      if (matches.length !== 1) {
        return { found: false, certificate: null };
      }

      const cert = matches[0];
      return {
        found: true,
        certificate: {
          certificateId: cert.certificateId,
          holderName: cert.holderNameSnapshot,
          cohortTitle: cohort.title,
          cohortEdition: cohort.editionLabel,
          cohortSlug: cohort.slug,
          status: cert.status,
          issuedAt: cert.issuedAt.toISOString(),
          revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
          revocationReason: null,
        },
      };
    }

    const allCohorts = await db.select().from(iiCohorts);
    const cohort = allCohorts.find(
      c =>
        (c.id === cleanCohortKey ||
          c.slug.toLowerCase() === cleanCohortKey.toLowerCase()) &&
        c.status !== "draft" &&
        c.publishedAt !== null,
    );
    if (!cohort) return { found: false, certificate: null };

    const cohortCerts = await db
      .select()
      .from(iiCertificates)
      .where(eq(iiCertificates.cohortId, cohort.id));

    const matches = cohortCerts.filter(
      c =>
        c.status !== "superseded" &&
        (c.certificateId.toUpperCase().endsWith(cleanSuffix) ||
          c.certificateIdSuffix.toUpperCase() === cleanSuffix),
    );

    if (matches.length !== 1) {
      return { found: false, certificate: null };
    }

    const cert = matches[0];
    return {
      found: true,
      certificate: {
        certificateId: cert.certificateId,
        holderName: cert.holderNameSnapshot,
        cohortTitle: cohort.title,
        cohortEdition: cohort.editionLabel,
        cohortSlug: cohort.slug,
        status: cert.status,
        issuedAt: cert.issuedAt.toISOString(),
        revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
        revocationReason: null,
      },
    };
  }

  // Method B — Full Certificate ID
  const cleanFullId = (input.certificateId || "").trim().toUpperCase();
  if (cleanFullId.length < 6) {
    return { found: false, certificate: null };
  }

  if (!db) {
    const store = getIiMemoryStore();
    const cert = store.certificates.find(
      c => c.certificateId.toUpperCase() === cleanFullId,
    );
    if (!cert) return { found: false, certificate: null };
    const cohort = store.cohorts.find(c => c.id === cert.cohortId);
    if (!cohort || cohort.status === "draft" || cohort.publishedAt === null) {
      return { found: false, certificate: null };
    }

    return {
      found: true,
      certificate: {
        certificateId: cert.certificateId,
        holderName: cert.holderNameSnapshot,
        cohortTitle: cohort.title,
        cohortEdition: cohort.editionLabel,
        cohortSlug: cohort.slug,
        status: cert.status,
        issuedAt: cert.issuedAt.toISOString(),
        revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
        revocationReason: null,
      },
    };
  }

  const [cert] = await db
    .select()
    .from(iiCertificates)
    .where(eq(iiCertificates.certificateId, cleanFullId))
    .limit(1);
  if (!cert) return { found: false, certificate: null };

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.id, cert.cohortId))
    .limit(1);
  if (!cohort || cohort.status === "draft" || cohort.publishedAt === null) {
    return { found: false, certificate: null };
  }

  return {
    found: true,
    certificate: {
      certificateId: cert.certificateId,
      holderName: cert.holderNameSnapshot,
      cohortTitle: cohort.title,
      cohortEdition: cohort.editionLabel,
      cohortSlug: cohort.slug,
      status: cert.status,
      issuedAt: cert.issuedAt.toISOString(),
      revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
      revocationReason: null,
    },
  };
}
