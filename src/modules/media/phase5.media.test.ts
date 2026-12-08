import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import { setTestAdminSessionOverride } from "../../shared/auth/session";
import {
  iiCentralGalleryItems,
  iiCohortMedia,
  iiDpGenerationRequests,
  iiDpTemplates,
  iiMediaAssets,
} from "../../shared/db/schema/iiTablesPhase5";
import {
  getIiMemoryStore,
  resetIiMemoryStoreForTests,
} from "../administration/memoryStore";
import {
  PERMISSIONS,
  ROLE_KEYS,
  ROLE_PERMISSION_MAP,
  type AdminSessionContext,
} from "../administration/permissions";
import { listAuditEvents } from "../audit";
import { createCohort } from "../cohorts/service";
import {
  buildCloudinaryPublicId,
  createCloudinaryUploadSignature,
} from "../../shared/media/cloudinary";
import {
  createMediaAssetRecord,
  getPublicCentralGalleryFeed,
  getPublicDpState,
} from "../media/service";
import { DEFAULT_PLACEMENT_CONFIG } from "../../shared/db/schema/iiPhase5";

function makeActor(
  overrides: Partial<AdminSessionContext> = {},
): AdminSessionContext {
  return {
    profileId: overrides.profileId ?? "11111111-1111-4111-8111-111111111111",
    authUserId: null,
    legacyUserId: 1,
    email: overrides.email ?? "super@aurelith.dev",
    normalizedEmail: "super@aurelith.dev",
    fullName: "Super Admin",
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

describe("Phase 5 — Cloudinary Media Infrastructure, DP Studio & Galleries", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
    setTestAdminSessionOverride(null);
  });

  it("isolates Phase 5 Drizzle tables inside schema 'ii' and generates structured, PII-free public IDs", () => {
    expect(getTableConfig(iiMediaAssets).schema).toBe("ii");
    expect(getTableConfig(iiCohortMedia).schema).toBe("ii");
    expect(getTableConfig(iiCentralGalleryItems).schema).toBe("ii");
    expect(getTableConfig(iiDpTemplates).schema).toBe("ii");
    expect(getTableConfig(iiDpGenerationRequests).schema).toBe("ii");

    const dpPid = buildCloudinaryPublicId({
      purpose: "dp_portrait",
      cohortId: "c1000000-0000-4000-8000-000000000001",
    });
    expect(dpPid).toContain("ii/");
    expect(dpPid).toContain("/dp/portraits/cohorts/c1000000-0000-4000-8000-000000000001/");
    expect(dpPid).not.toContain("@");
    expect(dpPid).not.toContain("gmail");

    const galPid = buildCloudinaryPublicId({
      purpose: "gallery",
      cohortId: "c1000000-0000-4000-8000-000000000001",
    });
    expect(galPid).toContain("/gallery/cohorts/");
  });

  it("manages media asset records, central gallery feed without duplication, and DP studio state", async () => {
    const store = getIiMemoryStore();
    const cohortId = "c1000000-0000-4000-8000-000000000001";
    const now = new Date();

    store.cohorts.push({
      id: cohortId,
      slug: "cohort-media-test",
      title: "Media Test Cohort",
      editionLabel: "Edition M",
      status: "active",
      summary: "Summary",
      description: "Desc",
      objectives: [],
      audience: [],
      eligibility: [],
      theme: "Media",
      deliveryMode: "Virtual",
      timezone: "Africa/Lagos",
      startsAt: new Date(now.getTime() - 86400000),
      endsAt: new Date(now.getTime() + 86400000),
      registrationOpensAt: null,
      registrationClosesAt: null,
      coverImageUrl: null,
      seoTitle: "Media Cohort",
      seoDescription: "Desc",
      publishedAt: new Date(now.getTime() - 86400000),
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
        registrationEnabled: true,
        registrationLabel: "Apply",
        attendanceVisible: false,
        dpVisible: true,
        certificateVisible: false,
        galleryVisible: true,
      },
      attendanceEnabled: false,
      dpEnabled: true,
      dpAccessPolicy: "open",
      certificateEnabled: false,
      certificateIssuanceMode: "automatic",
      certificateReleaseAt: null,
      galleryEnabled: true,
      partnershipEnabled: false,
      officialGroupLink: null,
      officialChannelLink: null,
      attendancePolicy: { minimumCheckInsRequired: 1, allowSelfCheckIn: true },
      certificatePolicy: { requireRegistration: true, minimumAttendanceCount: 1 },
      createdAt: now,
      updatedAt: now,
    });

    const asset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/gallery/test-asset-1",
      secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/test.png",
      resourceType: "image",
      uploadPurpose: "gallery",
    });

    const cohortMediaId = crypto.randomUUID();
    store.cohortMedia.push({
      id: cohortMediaId,
      cohortId,
      mediaAssetId: asset.id,
      title: "Opening Ceremony",
      caption: "Fantastic keynote address",
      description: "Full description",
      displayOrder: 0,
      isPublished: true,
      publishedAt: now,
      createdBy: null,
      createdAt: now,
      updatedAt: now,
    });

    store.centralGalleryItems.push({
      id: crypto.randomUUID(),
      cohortMediaId,
      displayOrder: 0,
      isPublished: true,
      featuredNote: "Editor's Pick",
      addedBy: null,
      createdAt: now,
    });

    // Central gallery feed check
    const feed = await getPublicCentralGalleryFeed("all");
    expect(feed).toHaveLength(1);
    expect(feed[0].cohortSlug).toBe("cohort-media-test");
    expect(feed[0].secureUrl).toBe(asset.secureUrl);

    // DP Studio state check
    const templateAsset = await createMediaAssetRecord({
      providerAssetId: "ii/dev/dp/template-1",
      secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/template.png",
      uploadPurpose: "dp_template",
    });

    store.dpTemplates.push({
      id: crypto.randomUUID(),
      cohortId,
      versionNumber: 1,
      name: "Gold Template",
      templateAssetId: templateAsset.id,
      canvasWidth: 1200,
      canvasHeight: 1200,
      placementConfig: DEFAULT_PLACEMENT_CONFIG,
      defaultShareText: "Joining I&I!",
      isPublished: true,
      isActive: true,
      createdBy: null,
      createdAt: now,
      updatedAt: now,
    });

    const dpState = await getPublicDpState("cohort-media-test");
    expect(dpState).not.toBeNull();
    expect(dpState!.activeTemplate).toBeDefined();
    expect(dpState!.activeTemplate!.name).toBe("Gold Template");
    expect(dpState!.cohort.dpAccessPolicy).toBe("open");
  });
});
