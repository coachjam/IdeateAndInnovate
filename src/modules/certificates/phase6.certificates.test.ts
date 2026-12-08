import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  getIiMemoryStore,
  resetIiMemoryStoreForTests,
} from "../administration/memoryStore";
import {
  ROLE_KEYS,
  ROLE_PERMISSION_MAP,
  type AdminSessionContext,
} from "../administration/permissions";
import { createMediaAssetRecord } from "../media/service";
import {
  iiCertificateEligibilitySnapshots,
  iiCertificateIssuanceJobs,
  iiCertificates,
  iiCertificateTemplates,
} from "../../shared/db/schema/iiTablesPhase6";
import { DEFAULT_CERTIFICATE_RENDER_CONFIG } from "../../shared/db/schema/iiPhase6";
import {
  RETRIEVAL_GENERIC_ERROR,
  createCertificateDownloadToken,
  createCertificateTemplate,
  evaluateCohortCertificateEligibility,
  generateCertificateId,
  normalizeHolderName,
  queueCohortCertificateIssuance,
  reissueCertificate,
  renderCertificateDownloadByToken,
  renderCertificateSvg,
  retrieveParticipantCertificate,
  retryFailedCohortIssuanceJobs,
  revokeCertificate,
  updateOrCreateNewTemplateVersion,
  verifyCertificateDownloadToken,
  verifyCertificatePublic,
  type CertificateAssetUploaderFn,
} from "./service";

function makeActor(
  overrides: Partial<AdminSessionContext> = {},
): AdminSessionContext {
  return {
    profileId: overrides.profileId ?? "11111111-1111-4111-8111-111111111111",
    authUserId: null,
    legacyUserId: 1,
    email: overrides.email ?? "cert.admin@aurelith.dev",
    normalizedEmail: "cert.admin@aurelith.dev",
    fullName: "Certificate Manager",
    status: "active",
    authSource: "legacy-bridge",
    roles: overrides.roles ?? [
      {
        id: "role-super",
        key: ROLE_KEYS.SUPER_ADMIN,
        name: "Super Administrator",
      },
    ],
    permissions: overrides.permissions ?? [...ROLE_PERMISSION_MAP.super_admin],
  };
}

function seedCohortWithParticipants(options?: {
  released?: boolean;
  attendanceRates?: Array<{
    fullName: string;
    email: string;
    attendedCount: number;
    totalSessions: number;
  }>;
}) {
  const store = getIiMemoryStore();
  const now = new Date();
  const cohortId = "c6000000-0000-4000-8000-000000000001";
  const releaseAt =
    options?.released === false
      ? new Date(now.getTime() + 86_400_000)
      : new Date(now.getTime() - 3_600_000);

  store.cohorts.push({
    id: cohortId,
    slug: "1.0-cert-test",
    title: "Ideate & Innovate 1.0",
    editionLabel: "1.0",
    status: "completed",
    summary: "Cohort summary",
    description: "Cohort description",
    objectives: [],
    audience: [],
    eligibility: [],
    theme: "Innovate",
    deliveryMode: "Virtual",
    timezone: "Africa/Lagos",
    startsAt: new Date(now.getTime() - 10 * 86_400_000),
    endsAt: new Date(now.getTime() - 86_400_000),
    registrationOpensAt: null,
    registrationClosesAt: null,
      coverImageUrl: null,
      seoTitle: "",
      seoDescription: "",
      publishedAt: new Date(now.getTime() - 14 * 86_400_000),
      createdBy: null,
      updatedBy: null,
      createdAt: now,
      updatedAt: now,
    });

    store.cohortConfigurations.push({
      cohortId,
      registrationMode: "manual",
      pageSections: [],
      participantServices: {
        registrationEnabled: false,
        registrationLabel: "Closed",
        attendanceVisible: true,
        dpVisible: true,
        certificateVisible: true,
        galleryVisible: true,
      },
      attendanceEnabled: true,
      dpEnabled: true,
      dpAccessPolicy: "open",
      certificateIssuanceMode: "manual",
      certificateReleaseAt: releaseAt,
      galleryEnabled: true,
      partnershipEnabled: false,
      officialGroupLink: null,
      officialChannelLink: null,
      attendancePolicy: {
        minimumCheckInsRequired: 1,
        allowSelfCheckIn: true,
        lateCountsAsPresent: true,
        excusedCountsAsPresent: true,
      },
      certificatePolicy: { requireRegistration: true, minimumAttendanceCount: 1 },
      createdAt: now,
      updatedAt: now,
    });

    const rows = options?.attendanceRates ?? [
      {
        fullName: "Adaobi Grace Okafor",
        email: "adaobi@example.com",
        attendedCount: 4,
        totalSessions: 5,
      },
      {
        fullName: "Tunde Samuel Bello",
        email: "tunde@example.com",
        attendedCount: 3,
        totalSessions: 5,
      },
    ];

    const maxSessions = Math.max(...rows.map(r => r.totalSessions), 5);
    const sessionIds: string[] = [];
    for (let i = 0; i < maxSessions; i++) {
      const sid = `s6000000-0000-4000-8000-00000000000${i + 1}`;
      sessionIds.push(sid);
      store.attendanceSessions.push({
        id: sid,
        cohortId,
        name: `Session ${i + 1}`,
        sessionDate: "2026-11-01",
        opensAt: new Date(now.getTime() - (10 - i) * 86_400_000),
        closesAt: new Date(now.getTime() - (10 - i) * 86_400_000 + 7200_000),
        lateCutoffAt: null,
        status: "closed",
        isApplicable: true,
        displayOrder: i,
        createdBy: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const regIds: string[] = [];
    rows.forEach((row, idx) => {
      const pid = `p6000000-0000-4000-8000-00000000000${idx + 1}`;
      const rid = `r6000000-0000-4000-8000-00000000000${idx + 1}`;
      regIds.push(rid);
      store.participants.push({
        id: pid,
        email: row.email,
        normalizedEmail: row.email.toLowerCase(),
        fullName: row.fullName,
        normalizedName: normalizeHolderName(row.fullName),
        phone: "+2348000000000",
        normalizedPhone: "+2348000000000",
        location: "Nigeria",
        createdAt: now,
        updatedAt: now,
      });
      store.registrations.push({
        id: rid,
        cohortId,
        participantId: pid,
        formVersionId: "f6000000-0000-4000-8000-000000000001",
        registrationReference: `II-REG-00${idx + 1}`,
        status: "accepted",
        source: "web",
        submittedAt: now,
        reviewedAt: now,
        reviewedBy: null,
        reviewNote: "",
        consentVersion: "2026-01",
        consentAcceptedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      for (let s = 0; s < row.attendedCount; s++) {
        store.attendanceRecords.push({
          id: crypto.randomUUID(),
          cohortId,
          sessionId: sessionIds[s],
          registrationId: rid,
          attendanceStatus: "present",
          verificationMethod: "email_otp",
          markedAt: now,
          overrideBy: null,
          overrideReason: null,
          createdAt: now,
        });
      }
    });

    return { cohortId, regIds };
}

describe("Phase 6 — Certificate Studio, Issuance, Retrieval & Verification", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
  });

  it("isolates Phase 6 Drizzle tables inside PostgreSQL schema 'ii' and migration 0006 includes RLS + partial active unique index", () => {
    expect(getTableConfig(iiCertificateTemplates).schema).toBe("ii");
    expect(getTableConfig(iiCertificateEligibilitySnapshots).schema).toBe("ii");
    expect(getTableConfig(iiCertificates).schema).toBe("ii");
    expect(getTableConfig(iiCertificateIssuanceJobs).schema).toBe("ii");

    const migrationPath = path.resolve(
      process.cwd(),
      "supabase/migrations/0006_phase6_ii_certificates.sql",
    );
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sqlText = fs.readFileSync(migrationPath, "utf8");
    expect(sqlText).toContain("CREATE TABLE IF NOT EXISTS ii.certificates");
    expect(sqlText).toContain("uq_ii_certificates_active");
    expect(sqlText).toContain("WHERE status = 'issued'");
    expect(sqlText).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("generates high-entropy, non-sequential Certificate IDs and normalizes holder names consistently", () => {
    expect(normalizeHolderName("  Adaobi   Grace  OKAFOR ")).toBe(
      "adaobi grace okafor",
    );

    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const { certificateId, suffix } = generateCertificateId("1.0");
      expect(certificateId).toMatch(/^II-1\.0-[0-9A-F]{10}$/);
      expect(suffix).toHaveLength(6);
      expect(certificateId.endsWith(suffix)).toBe(true);
      seen.add(certificateId);
    }
    expect(seen.size).toBe(500);
  });

  it("evaluates strict >60% attendance eligibility (60.00% ineligible vs 80.00% eligible) and persists immutable snapshots", async () => {
    const actor = makeActor();
    const { cohortId, regIds } = seedCohortWithParticipants();

    const evalResult = await evaluateCohortCertificateEligibility({
      actor,
      cohortId,
    });

    expect(evalResult.summary.total).toBe(2);
    expect(evalResult.summary.eligibleCount).toBe(1);
    expect(evalResult.summary.ineligibleCount).toBe(1);

    const ada = evalResult.candidates.find(c => c.registrationId === regIds[0]);
    const tunde = evalResult.candidates.find(c => c.registrationId === regIds[1]);

    expect(ada?.snapshot.attendanceRate).toBe(80);
    expect(ada?.snapshot.isEligible).toBe(true);
    expect(tunde?.snapshot.attendanceRate).toBe(60);
    expect(tunde?.snapshot.isEligible).toBe(false);
    expect(getIiMemoryStore().certificateEligibilitySnapshots).toHaveLength(2);
  });

  it("enforces immutable template versioning when editing a published template", async () => {
    const actor = makeActor();
    const { cohortId } = seedCohortWithParticipants();

    const asset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/certificates/templates/test-bg",
      secureUrl: "",
      uploadPurpose: "certificate_template",
    });

    const v1 = await createCertificateTemplate({
      actor,
      cohortId,
      name: "V1 Draft",
      templateAssetId: asset.id,
      status: "draft",
      isActive: false,
    });
    expect(v1.versionNumber).toBe(1);

    // Draft update stays in v1
    const v1Published = await updateOrCreateNewTemplateVersion({
      actor,
      templateId: v1.id,
      name: "V1 Official",
      publish: true,
      setActive: true,
    });
    expect(v1Published.id).toBe(v1.id);
    expect(v1Published.versionNumber).toBe(1);
    expect(v1Published.status).toBe("published");
    expect(v1Published.isActive).toBe(true);

    // Editing a published template creates immutable v2
    const v2 = await updateOrCreateNewTemplateVersion({
      actor,
      templateId: v1.id,
      name: "V2 Updated Layout",
      publish: true,
      setActive: true,
    });
    expect(v2.id).not.toBe(v1.id);
    expect(v2.versionNumber).toBe(2);
    expect(v2.isActive).toBe(true);
    expect(
      getIiMemoryStore().certificateTemplates.find(t => t.id === v1.id)?.isActive,
    ).toBe(false);
  });

  it("executes retry-safe idempotent issuance, handles upload failures without duplicates, and queues Brevo emails", async () => {
    const actor = makeActor();
    const { cohortId } = seedCohortWithParticipants();

    const asset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/certificates/templates/v1",
      secureUrl: "",
      uploadPurpose: "certificate_template",
    });
    await createCertificateTemplate({
      actor,
      cohortId,
      name: "Official Template",
      templateAssetId: asset.id,
      renderConfiguration: DEFAULT_CERTIFICATE_RENDER_CONFIG,
      status: "published",
      isActive: true,
    });

    const sentEmails: Array<{ recipient: string; subject: string }> = [];
    const mockEmailSender = async (msg: {
      recipient: string;
      subject: string;
    }) => {
      sentEmails.push({ recipient: msg.recipient, subject: msg.subject });
      return { ok: true as const, id: "brevo-test-1" };
    };

    const failingUploader: CertificateAssetUploaderFn = async () => {
      throw new Error("Simulated Cloudinary timeout");
    };

    // First attempt fails during upload
    const firstPass = await queueCohortCertificateIssuance({
      actor,
      cohortId,
      uploader: failingUploader,
      emailSender: mockEmailSender,
    });
    expect(firstPass.queuedCount).toBe(1);
    expect(firstPass.skippedIneligible).toBe(1);
    expect(firstPass.jobs[0].status).toBe("failed");
    expect(firstPass.jobs[0].attemptCount).toBe(1);
    expect(getIiMemoryStore().certificates).toHaveLength(0);

    // Retry succeeds and sends email
    const succeedingUploader: CertificateAssetUploaderFn = async ({
      certificateId,
    }) => ({
      publicId: `ii/dev/certificates/cohorts/${cohortId}/${certificateId}`,
      mediaAssetId: null,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/${certificateId}.svg`,
    });

    const retryPass = await retryFailedCohortIssuanceJobs({
      actor,
      cohortId,
      uploader: succeedingUploader,
      emailSender: mockEmailSender,
    });
    expect(retryPass.retriedCount).toBe(1);
    expect(retryPass.jobs[0].status).toBe("completed");
    expect(retryPass.jobs[0].attemptCount).toBe(2);
    expect(getIiMemoryStore().certificates).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].recipient).toBe("adaobi@example.com");

    // Re-running issuance does not issue a second active certificate
    const secondPass = await queueCohortCertificateIssuance({
      actor,
      cohortId,
      uploader: succeedingUploader,
      emailSender: mockEmailSender,
    });
    expect(secondPass.alreadyIssuedCount).toBe(1);
    expect(getIiMemoryStore().certificates).toHaveLength(1);
  });

  it("enforces release-date gating, strict name+ID retrieval, signed download tokens, and immediate download block on revocation", async () => {
    const actor = makeActor();
    const { cohortId } = seedCohortWithParticipants({ released: false });

    const asset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/certificates/templates/v1",
      secureUrl: "",
      uploadPurpose: "certificate_template",
    });
    await createCertificateTemplate({
      actor,
      cohortId,
      name: "Official Template",
      templateAssetId: asset.id,
      status: "published",
      isActive: true,
    });

    const uploader: CertificateAssetUploaderFn = async ({ certificateId }) => ({
      publicId: `ii/dev/${certificateId}`,
      mediaAssetId: null,
      secureUrl: "https://res.cloudinary.com/demo/image/upload/cert.svg",
    });

    await queueCohortCertificateIssuance({
      actor,
      cohortId,
      uploader,
      emailSender: async () => ({ ok: true as const, id: "m1" }),
    });

    const issuedCert = getIiMemoryStore().certificates[0];

    // Before releaseAt: identical generic error
    await expect(
      retrieveParticipantCertificate({
        fullName: "Adaobi Grace Okafor",
        certificateId: issuedCert.certificateId,
      }),
    ).rejects.toThrow(RETRIEVAL_GENERIC_ERROR);

    // Move release window into the past
    const cohortCfg = getIiMemoryStore().cohortConfigurations.find(
      c => c.cohortId === cohortId,
    )!;
    cohortCfg.certificateReleaseAt = new Date(Date.now() - 60_000);

    // Name-only / missing ID rejected with same generic error
    await expect(
      retrieveParticipantCertificate({
        fullName: "Adaobi Grace Okafor",
        certificateId: "",
      }),
    ).rejects.toThrow(RETRIEVAL_GENERIC_ERROR);

    // Mismatched name rejected with same generic error
    await expect(
      retrieveParticipantCertificate({
        fullName: "Wrong Name",
        certificateId: issuedCert.certificateId,
      }),
    ).rejects.toThrow(RETRIEVAL_GENERIC_ERROR);

    // Valid retrieval returns signed token + download URL
    const dto = await retrieveParticipantCertificate({
      fullName: "  ADAOBI   grace  okafor ",
      certificateId: issuedCert.certificateId,
    });
    expect(dto.certificateId).toBe(issuedCert.certificateId);
    expect(dto.holderName).toBe("Adaobi Grace Okafor");

    const token = createCertificateDownloadToken(issuedCert.certificateId);
    expect(verifyCertificateDownloadToken(token)?.certificateId).toBe(
      issuedCert.certificateId,
    );

    const downloaded = await renderCertificateDownloadByToken(token);
    expect(downloaded.mimeType).toBe("image/svg+xml");
    expect(downloaded.content.toString("utf8")).toContain("Adaobi Grace Okafor");
    expect(downloaded.content.toString("utf8")).toContain(
      issuedCert.certificateId,
    );

    // Revoke immediately blocks even an existing non-expired signed download token
    await revokeCertificate({
      actor,
      certificateRecordId: issuedCert.id,
      reason: "Private administrative audit reason",
    });

    await expect(renderCertificateDownloadByToken(token)).rejects.toThrow(
      "no longer available",
    );
  });

  it("supports controlled reissue (superseding prior certificate) and public Cohort+Suffix ambiguity guard without leaking PII or private revocation reasons", async () => {
    const actor = makeActor();
    const { cohortId } = seedCohortWithParticipants({
      released: true,
      attendanceRates: [
        {
          fullName: "Adaobi Okafor",
          email: "adaobi@example.com",
          attendedCount: 5,
          totalSessions: 5,
        },
        {
          fullName: "Chidi Eze",
          email: "chidi@example.com",
          attendedCount: 5,
          totalSessions: 5,
        },
      ],
    });

    const asset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/certificates/templates/v1",
      secureUrl: "",
      uploadPurpose: "certificate_template",
    });
    await createCertificateTemplate({
      actor,
      cohortId,
      name: "Official Template",
      templateAssetId: asset.id,
      status: "published",
      isActive: true,
    });

    const uploader: CertificateAssetUploaderFn = async ({ certificateId }) => ({
      publicId: `ii/dev/${certificateId}`,
      mediaAssetId: null,
      secureUrl: "https://res.cloudinary.com/demo/image/upload/cert.svg",
    });

    const sentSubjects: string[] = [];
    await queueCohortCertificateIssuance({
      actor,
      cohortId,
      uploader,
      emailSender: async msg => {
        sentSubjects.push(msg.subject);
        return { ok: true as const, id: "m-init" };
      },
    });

    const [cert1, cert2] = getIiMemoryStore().certificates;

    // Force an identical 6-char suffix on both certificates to test the ambiguity guard
    cert1.certificateId = "II-1.0-AAAA112233";
    cert1.certificateIdSuffix = "112233";
    cert2.certificateId = "II-1.0-BBBB112233";
    cert2.certificateIdSuffix = "112233";

    const ambiguousVerify = await verifyCertificatePublic({
      mode: "cohort_suffix",
      cohortSlugOrId: "1.0-cert-test",
      suffix: "112233",
    });
    expect(ambiguousVerify.found).toBe(false);
    expect(ambiguousVerify.certificate).toBeNull();

    // Unique full ID lookup succeeds and exposes zero PII or scores
    const validVerify = await verifyCertificatePublic({
      mode: "full_id",
      certificateId: cert1.certificateId,
    });
    expect(validVerify.found).toBe(true);
    expect(validVerify.certificate?.status).toBe("issued");
    expect((validVerify.certificate as any).id).toBeUndefined();
    expect((validVerify.certificate as any).email).toBeUndefined();
    expect((validVerify.certificate as any).attendanceRateSnapshot).toBeUndefined();

    // Controlled Reissue updates name & supersedes old certificate
    const reissued = await reissueCertificate({
      actor,
      certificateRecordId: cert1.id,
      correctedHolderName: "Adaobi Grace Okafor",
      reason: "Participant middle name correction",
      uploader,
      emailSender: async msg => {
        sentSubjects.push(msg.subject);
        return { ok: true as const, id: "m-reissue" };
      },
    });

    expect(cert1.status).toBe("superseded");
    expect(cert1.supersededById).toBe(reissued.id);
    expect(reissued.status).toBe("issued");
    expect(reissued.holderNameSnapshot).toBe("Adaobi Grace Okafor");
    expect(sentSubjects.some(s => s.includes("Updated Certificate Issued"))).toBe(true);

    // Public verification for old superseded ID reports superseded cleanly
    const oldVerify = await verifyCertificatePublic({
      mode: "full_id",
      certificateId: cert1.certificateId,
    });
    expect(oldVerify.found).toBe(true);
    expect(oldVerify.certificate?.status).toBe("superseded");

    // Revocation hides private reason publicly
    await revokeCertificate({
      actor,
      certificateRecordId: reissued.id,
      reason: "Confidential internal correction check",
    });
    const revokedVerify = await verifyCertificatePublic({
      mode: "full_id",
      certificateId: reissued.certificateId,
    });
    expect(revokedVerify.found).toBe(true);
    expect(revokedVerify.certificate?.status).toBe("revoked");
    expect(revokedVerify.certificate?.revocationReason).toBeNull();

    // Render SVG helper outputs expected elements
    const svg = renderCertificateSvg({
      renderConfiguration: DEFAULT_CERTIFICATE_RENDER_CONFIG,
      holderName: "Adaobi Grace Okafor",
      certificateId: reissued.certificateId,
      cohortTitle: "Ideate & Innovate 1.0",
      issuedAt: new Date(),
    });
    expect(svg).toContain("<svg");
    expect(svg).toContain("Adaobi Grace Okafor");
    expect(svg).toContain(reissued.certificateId);
  });
});
