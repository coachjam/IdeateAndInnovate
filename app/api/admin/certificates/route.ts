import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import { getIiMemoryStore } from "@modules/administration/memoryStore";
import {
  activatePublishedCertificateTemplate,
  createCertificateTemplate,
  evaluateCohortCertificateEligibility,
  getAdminCohortIssuanceOverview,
  listCertificateTemplates,
  listCohortCertificatesForAdmin,
  queueCohortCertificateIssuance,
  reissueCertificate,
  retryFailedCohortIssuanceJobs,
  revokeCertificate,
  updateOrCreateNewTemplateVersion,
} from "@modules/certificates/service";
import { createMediaAssetRecord } from "@modules/media/service";
import { requirePermission } from "@src/shared/auth/session";
import { getIiDb } from "@src/shared/db";
import {
  DEFAULT_CERTIFICATE_RENDER_CONFIG,
  type CertificateStatus,
} from "@src/shared/db/schema/iiPhase6";
import { iiMediaAssets } from "@src/shared/db/schema/iiTablesPhase5";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const textPlacementSchema = z.object({
  xPercent: z.number().min(0).max(100),
  yPercent: z.number().min(0).max(100),
  maxWidthPercent: z.number().min(10).max(100).optional(),
  fontSizeRatio: z.number().min(0.005).max(0.2),
  fontWeight: z.enum(["normal", "bold", "600", "700"]).optional(),
  fontFamily: z.string().trim().min(1).max(120).optional(),
  color: z.string().trim().min(3).max(40),
  align: z.enum(["left", "center", "right"]),
});

const renderConfigSchema = z.object({
  canvasWidth: z.number().int().min(400).max(4000).default(1920),
  canvasHeight: z.number().int().min(300).max(4000).default(1080),
  holderName: textPlacementSchema,
  certificateId: textPlacementSchema,
  issueDate: textPlacementSchema.optional(),
  cohortTitle: textPlacementSchema.optional(),
});

const adminPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_template"),
    cohortId: z.string().uuid(),
    name: z.string().trim().min(2).max(160),
    templateAssetId: z.string().uuid().optional(),
    renderConfiguration: renderConfigSchema.optional(),
    status: z.enum(["draft", "published"]).default("draft"),
    isActive: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("update_template"),
    templateId: z.string().uuid(),
    name: z.string().trim().min(2).max(160).optional(),
    templateAssetId: z.string().uuid().optional(),
    renderConfiguration: renderConfigSchema.optional(),
    publish: z.boolean().optional(),
    setActive: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("activate_template"),
    templateId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("evaluate_eligibility"),
    cohortId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("queue_issuance"),
    cohortId: z.string().uuid(),
    registrationIds: z.array(z.string().uuid()).optional(),
    generationVersion: z.number().int().positive().optional(),
    autoProcess: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("retry_jobs"),
    cohortId: z.string().uuid(),
    jobId: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal("revoke_certificate"),
    certificateRecordId: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
  }),
  z.object({
    action: z.literal("reissue_certificate"),
    certificateRecordId: z.string().uuid(),
    correctedHolderName: z.string().trim().min(2).max(160),
    reason: z.string().trim().min(3).max(500),
  }),
]);

async function listTemplateMediaAssets() {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return store.mediaAssets
      .filter(a => a.uploadPurpose === "certificate_template")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  return db
    .select()
    .from(iiMediaAssets)
    .where(eq(iiMediaAssets.uploadPurpose, "certificate_template"))
    .orderBy(desc(iiMediaAssets.createdAt));
}

async function ensureBuiltinTemplateAssetId(adminId: string): Promise<string> {
  const db = await getIiDb();
  const providerAssetId = "ii/system/certificates/default-aurelith-canvas";

  if (!db) {
    const store = getIiMemoryStore();
    const existing = store.mediaAssets.find(
      a => a.providerAssetId === providerAssetId,
    );
    if (existing) return existing.id;
  } else {
    const [existing] = await db
      .select()
      .from(iiMediaAssets)
      .where(eq(iiMediaAssets.providerAssetId, providerAssetId))
      .limit(1);
    if (existing) return existing.id;
  }

  const created = await createMediaAssetRecord({
    providerAssetId,
    secureUrl: "",
    resourceType: "image",
    format: "svg",
    width: 1920,
    height: 1080,
    bytes: 0,
    altText: "Default I&I x Aurelith Vector Canvas",
    uploadPurpose: "certificate_template",
    uploadedByAdminId: adminId,
  });
  return created.id;
}

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.CERTIFICATES_READ);
    const url = new URL(request.url);
    const cohortId = url.searchParams.get("cohortId") || undefined;
    const statusParam = url.searchParams.get("status") || undefined;
    const search = url.searchParams.get("search") || undefined;

    const status =
      statusParam === "issued" ||
      statusParam === "revoked" ||
      statusParam === "superseded"
        ? (statusParam as CertificateStatus)
        : undefined;

    const [templates, mediaAssets, certificates, issuanceOverview] =
      await Promise.all([
        listCertificateTemplates(cohortId),
        listTemplateMediaAssets(),
        listCohortCertificatesForAdmin({ cohortId, status, search }),
        cohortId
          ? getAdminCohortIssuanceOverview(cohortId)
          : Promise.resolve({
              activeTemplate: null,
              candidates: [],
              jobs: [],
            }),
      ]);

    return NextResponse.json({
      ok: true,
      templates,
      mediaAssets,
      activeTemplate: issuanceOverview.activeTemplate,
      candidates: issuanceOverview.candidates,
      jobs: issuanceOverview.jobs,
      certificates,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const rawBody = await request.json().catch(() => null);
    const parsed = adminPostSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ||
          "Invalid certificate administration payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const data = parsed.data;

    if (data.action === "revoke_certificate") {
      const actor = await requirePermission(PERMISSIONS.CERTIFICATES_REVOKE);
      const certificate = await revokeCertificate({
        actor,
        certificateRecordId: data.certificateRecordId,
        reason: data.reason,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, certificate });
    }

    const actor = await requirePermission(PERMISSIONS.CERTIFICATES_ISSUE);

    if (data.action === "create_template") {
      const templateAssetId =
        data.templateAssetId ||
        (await ensureBuiltinTemplateAssetId(actor.profileId));
      const template = await createCertificateTemplate({
        actor,
        cohortId: data.cohortId,
        name: data.name,
        templateAssetId,
        renderConfiguration:
          data.renderConfiguration ?? DEFAULT_CERTIFICATE_RENDER_CONFIG,
        status: data.status,
        isActive: data.isActive,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, template }, { status: 201 });
    }

    if (data.action === "update_template") {
      const template = await updateOrCreateNewTemplateVersion({
        actor,
        templateId: data.templateId,
        name: data.name,
        templateAssetId: data.templateAssetId,
        renderConfiguration: data.renderConfiguration,
        publish: data.publish,
        setActive: data.setActive,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, template });
    }

    if (data.action === "activate_template") {
      const template = await activatePublishedCertificateTemplate({
        actor,
        templateId: data.templateId,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, template });
    }

    if (data.action === "evaluate_eligibility") {
      const result = await evaluateCohortCertificateEligibility({
        actor,
        cohortId: data.cohortId,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "queue_issuance") {
      const result = await queueCohortCertificateIssuance({
        actor,
        cohortId: data.cohortId,
        registrationIds: data.registrationIds,
        generationVersion: data.generationVersion,
        autoProcess: data.autoProcess ?? true,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "retry_jobs") {
      const result = await retryFailedCohortIssuanceJobs({
        actor,
        cohortId: data.cohortId,
        jobId: data.jobId,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    const certificate = await reissueCertificate({
      actor,
      certificateRecordId: data.certificateRecordId,
      correctedHolderName: data.correctedHolderName,
      reason: data.reason,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, certificate });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "certificates",
      action: "certificate.admin_post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
