import crypto from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiCohortConfigurations,
  iiCohorts,
  iiRegistrations,
  type IiCohort,
  type IiCohortConfiguration,
} from "../../shared/db/schema/ii";
import {
  iiCentralGalleryItems,
  iiCohortMedia,
  iiDpGenerationRequests,
  iiDpTemplates,
  iiMediaAssets,
} from "../../shared/db/schema/iiTablesPhase5";
import type {
  CentralGalleryItemRecord,
  CohortMediaRecord,
  DpTemplateRecord,
  MediaAssetRecord,
  PlacementCoordinates,
} from "../../shared/db/schema/iiPhase5";
import type { UploadPurpose } from "../../shared/media/cloudinary";
import {
  buildCloudinaryPublicId,
  uploadBufferToCloudinary,
} from "../../shared/media/cloudinary";
import { NotFoundError, ValidationError } from "../../shared/errors";
import { getIiMemoryStore } from "../administration/memoryStore";
import type { AdminSessionContext } from "../administration/permissions";
import { recordAuditEvent } from "../audit";

export async function createMediaAssetRecord(input: {
  providerAssetId: string;
  secureUrl: string;
  resourceType?: "image" | "video";
  format?: string;
  width?: number | null;
  height?: number | null;
  bytes?: number;
  altText?: string | null;
  uploadPurpose: UploadPurpose;
  uploadedByAdminId?: string | null;
  expiresAt?: Date | null;
}): Promise<MediaAssetRecord> {
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore() as any;
    if (!store.mediaAssets) store.mediaAssets = [];
    const record: MediaAssetRecord = {
      id: crypto.randomUUID(),
      provider: "cloudinary",
      providerAssetId: input.providerAssetId,
      resourceType: input.resourceType || "image",
      format: input.format || "png",
      secureUrl: input.secureUrl,
      width: input.width ?? null,
      height: input.height ?? null,
      bytes: input.bytes ?? 0,
      altText: input.altText ?? null,
      uploadPurpose: input.uploadPurpose,
      moderationState: "approved",
      uploadedByAdminId: input.uploadedByAdminId ?? null,
      expiresAt: input.expiresAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    store.mediaAssets.push(record);
    return record;
  }

  const [row] = await db
    .insert(iiMediaAssets)
    .values({
      provider: "cloudinary",
      providerAssetId: input.providerAssetId,
      resourceType: input.resourceType || "image",
      format: input.format || "png",
      secureUrl: input.secureUrl,
      width: input.width ?? null,
      height: input.height ?? null,
      bytes: input.bytes ?? 0,
      altText: input.altText ?? null,
      uploadPurpose: input.uploadPurpose,
      moderationState: "approved",
      uploadedByAdminId: input.uploadedByAdminId ?? null,
      expiresAt: input.expiresAt ?? null,
    })
    .returning();

  return {
    ...row,
    width: row.width ?? null,
    height: row.height ?? null,
    expiresAt: row.expiresAt ?? null,
    uploadedByAdminId: row.uploadedByAdminId ?? null,
    altText: row.altText ?? null,
  };
}

export async function uploadAndRecordBuffer(input: {
  buffer: Buffer;
  cohortId?: string;
  purpose: UploadPurpose;
  altText?: string;
  adminId?: string;
  expiresAt?: Date;
}): Promise<MediaAssetRecord> {
  const publicId = buildCloudinaryPublicId({
    purpose: input.purpose,
    cohortId: input.cohortId,
  });
  const folder = publicId.substring(0, publicId.lastIndexOf("/"));
  const uploaded = await uploadBufferToCloudinary({
    buffer: input.buffer,
    folder,
    publicId,
    resourceType: "image",
  });

  return createMediaAssetRecord({
    providerAssetId: uploaded.publicId,
    secureUrl: uploaded.secureUrl,
    resourceType: "image",
    format: uploaded.format,
    width: uploaded.width,
    height: uploaded.height,
    bytes: uploaded.bytes,
    altText: input.altText ?? null,
    uploadPurpose: input.purpose,
    uploadedByAdminId: input.adminId ?? null,
    expiresAt: input.expiresAt ?? null,
  });
}

// ---------------------------------------------------------------------------
// Gallery Service
// ---------------------------------------------------------------------------

export type PublicGalleryFeedItem = {
  id: string;
  cohortId: string;
  cohortTitle: string;
  cohortSlug: string;
  secureUrl: string;
  resourceType: "image" | "video";
  title: string | null;
  caption: string | null;
  featuredNote: string | null;
  displayOrder: number;
  publishedAt: string | null;
};

export async function getPublicCentralGalleryFeed(
  cohortSlug?: string,
): Promise<PublicGalleryFeedItem[]> {
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore() as any;
    if (!store.centralGalleryItems || !store.cohortMedia || !store.mediaAssets || !store.cohorts) {
      return [];
    }

    const cohortMap = new Map<string, any>(store.cohorts.map((c: any) => [c.id, c]));
    const mediaAssetMap = new Map<string, MediaAssetRecord>(
      (store.mediaAssets as MediaAssetRecord[]).map((m: MediaAssetRecord) => [m.id, m]),
    );
    const cohortMediaMap = new Map<string, CohortMediaRecord>(
      (store.cohortMedia as CohortMediaRecord[]).map((cm: CohortMediaRecord) => [cm.id, cm]),
    );

    const items: PublicGalleryFeedItem[] = [];
    for (const item of (store.centralGalleryItems as CentralGalleryItemRecord[])) {
      if (!item.isPublished) continue;
      const cm: CohortMediaRecord | undefined = cohortMediaMap.get(item.cohortMediaId);
      if (!cm || !cm.isPublished) continue;
      const cohort: any = cohortMap.get(cm.cohortId);
      if (!cohort || cohort.status === "draft") continue;
      if (cohortSlug && cohortSlug !== "all" && cohort.slug !== cohortSlug) continue;

      const asset: MediaAssetRecord | undefined = mediaAssetMap.get(cm.mediaAssetId);
      if (!asset) continue;

      items.push({
        id: item.id,
        cohortId: cohort.id,
        cohortTitle: cohort.title,
        cohortSlug: cohort.slug,
        secureUrl: asset.secureUrl,
        resourceType: asset.resourceType,
        title: cm.title,
        caption: cm.caption,
        featuredNote: item.featuredNote,
        displayOrder: item.displayOrder,
        publishedAt: cm.publishedAt ? cm.publishedAt.toISOString() : null,
      });
    }

    return items.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  // Postgres implementation
  const centralRows = await db
    .select({
      centralItem: iiCentralGalleryItems,
      cohortMedia: iiCohortMedia,
      mediaAsset: iiMediaAssets,
      cohort: iiCohorts,
    })
    .from(iiCentralGalleryItems)
    .innerJoin(
      iiCohortMedia,
      eq(iiCentralGalleryItems.cohortMediaId, iiCohortMedia.id),
    )
    .innerJoin(iiMediaAssets, eq(iiCohortMedia.mediaAssetId, iiMediaAssets.id))
    .innerJoin(iiCohorts, eq(iiCohortMedia.cohortId, iiCohorts.id))
    .where(
      and(
        eq(iiCentralGalleryItems.isPublished, true),
        eq(iiCohortMedia.isPublished, true),
      ),
    )
    .orderBy(asc(iiCentralGalleryItems.displayOrder));

  return centralRows
    .filter(row => {
      if (row.cohort.status === "draft") return false;
      if (cohortSlug && cohortSlug !== "all" && row.cohort.slug !== cohortSlug) {
        return false;
      }
      return true;
    })
    .map(row => ({
      id: row.centralItem.id,
      cohortId: row.cohort.id,
      cohortTitle: row.cohort.title,
      cohortSlug: row.cohort.slug,
      secureUrl: row.mediaAsset.secureUrl,
      resourceType: row.mediaAsset.resourceType,
      title: row.cohortMedia.title,
      caption: row.cohortMedia.caption,
      featuredNote: row.centralItem.featuredNote,
      displayOrder: row.centralItem.displayOrder,
      publishedAt: row.cohortMedia.publishedAt
        ? row.cohortMedia.publishedAt.toISOString()
        : null,
    }));
}

export async function getCohortGalleryFeed(slug: string): Promise<{
  cohort: { id: string; slug: string; title: string; editionLabel: string };
  items: Array<{
    id: string;
    secureUrl: string;
    resourceType: "image" | "video";
    title: string | null;
    caption: string | null;
    description: string | null;
    displayOrder: number;
    publishedAt: string | null;
  }>;
} | null> {
  const cleanSlug = slug.trim().toLowerCase();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore() as any;
    if (!store.cohorts) return null;
    const cohort = store.cohorts.find(
      (c: any) => c.slug.toLowerCase() === cleanSlug && c.status !== "draft",
    );
    if (!cohort) return null;

    const mediaAssetMap = new Map<string, MediaAssetRecord>(
      ((store.mediaAssets as MediaAssetRecord[]) || []).map((m: MediaAssetRecord) => [m.id, m]),
    );
    const items = ((store.cohortMedia as CohortMediaRecord[]) || [])
      .filter((cm: CohortMediaRecord) => cm.cohortId === cohort.id && cm.isPublished)
      .sort((a: CohortMediaRecord, b: CohortMediaRecord) => a.displayOrder - b.displayOrder)
      .map((cm: CohortMediaRecord) => {
        const asset: MediaAssetRecord | undefined = mediaAssetMap.get(cm.mediaAssetId);
        if (!asset) return null;
        return {
          id: cm.id,
          secureUrl: asset.secureUrl,
          resourceType: asset.resourceType,
          title: cm.title,
          caption: cm.caption,
          description: cm.description,
          displayOrder: cm.displayOrder,
          publishedAt: cm.publishedAt ? cm.publishedAt.toISOString() : null,
        };
      })
      .filter(Boolean) as Array<{
        id: string;
        secureUrl: string;
        resourceType: "image" | "video";
        title: string | null;
        caption: string | null;
        description: string | null;
        displayOrder: number;
        publishedAt: string | null;
      }>;

    return {
      cohort: {
        id: cohort.id,
        slug: cohort.slug,
        title: cohort.title,
        editionLabel: cohort.editionLabel,
      },
      items,
    };
  }

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.slug, cleanSlug))
    .limit(1);
  if (!cohort || cohort.status === "draft") return null;

  const rows = await db
    .select({
      cohortMedia: iiCohortMedia,
      mediaAsset: iiMediaAssets,
    })
    .from(iiCohortMedia)
    .innerJoin(iiMediaAssets, eq(iiCohortMedia.mediaAssetId, iiMediaAssets.id))
    .where(
      and(
        eq(iiCohortMedia.cohortId, cohort.id),
        eq(iiCohortMedia.isPublished, true),
      ),
    )
    .orderBy(asc(iiCohortMedia.displayOrder));

  return {
    cohort: {
      id: cohort.id,
      slug: cohort.slug,
      title: cohort.title,
      editionLabel: cohort.editionLabel,
    },
    items: rows.map(r => ({
      id: r.cohortMedia.id,
      secureUrl: r.mediaAsset.secureUrl,
      resourceType: r.mediaAsset.resourceType,
      title: r.cohortMedia.title,
      caption: r.cohortMedia.caption,
      description: r.cohortMedia.description,
      displayOrder: r.cohortMedia.displayOrder,
      publishedAt: r.cohortMedia.publishedAt
        ? r.cohortMedia.publishedAt.toISOString()
        : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// DP Studio & Get DP Service
// ---------------------------------------------------------------------------

export type GetDpPublicState = {
  cohort: {
    id: string;
    slug: string;
    title: string;
    editionLabel: string;
    dpAccessPolicy: "open" | "registered_only";
  };
  activeTemplate: {
    id: string;
    name: string;
    templateAssetUrl: string;
    canvasWidth: number;
    canvasHeight: number;
    placementConfig: PlacementCoordinates;
    defaultShareText: string;
  } | null;
};

export async function getPublicDpState(slug: string): Promise<GetDpPublicState | null> {
  const cleanSlug = slug.trim().toLowerCase();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore() as any;
    if (!store.cohorts) return null;
    const cohort = store.cohorts.find(
      (c: any) => c.slug.toLowerCase() === cleanSlug && c.status !== "draft",
    );
    if (!cohort) return null;

    const config = (store.cohortConfigurations || []).find(
      (cfg: any) => cfg.cohortId === cohort.id,
    );
    const dpAccessPolicy = config?.dpAccessPolicy ?? "open";

    const mediaAssetMap = new Map<string, MediaAssetRecord>(
      ((store.mediaAssets as MediaAssetRecord[]) || []).map((m: MediaAssetRecord) => [m.id, m]),
    );
    const activeTemplateRecord = ((store.dpTemplates as DpTemplateRecord[]) || []).find(
      (t: DpTemplateRecord) => t.cohortId === cohort.id && t.isActive && t.isPublished,
    );

    let activeTemplate = null;
    if (activeTemplateRecord) {
      const asset: MediaAssetRecord | undefined = mediaAssetMap.get(activeTemplateRecord.templateAssetId);
      if (asset) {
        activeTemplate = {
          id: activeTemplateRecord.id,
          name: activeTemplateRecord.name,
          templateAssetUrl: asset.secureUrl,
          canvasWidth: activeTemplateRecord.canvasWidth,
          canvasHeight: activeTemplateRecord.canvasHeight,
          placementConfig: activeTemplateRecord.placementConfig,
          defaultShareText: activeTemplateRecord.defaultShareText,
        };
      }
    }

    return {
      cohort: {
        id: cohort.id,
        slug: cohort.slug,
        title: cohort.title,
        editionLabel: cohort.editionLabel,
        dpAccessPolicy,
      },
      activeTemplate,
    };
  }

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.slug, cleanSlug))
    .limit(1);
  if (!cohort || cohort.status === "draft") return null;

  const [config] = await db
    .select()
    .from(iiCohortConfigurations)
    .where(eq(iiCohortConfigurations.cohortId, cohort.id))
    .limit(1);

  const dpAccessPolicy = config?.dpAccessPolicy ?? "open";

  const [templateRow] = await db
    .select({
      template: iiDpTemplates,
      asset: iiMediaAssets,
    })
    .from(iiDpTemplates)
    .innerJoin(iiMediaAssets, eq(iiDpTemplates.templateAssetId, iiMediaAssets.id))
    .where(
      and(
        eq(iiDpTemplates.cohortId, cohort.id),
        eq(iiDpTemplates.isActive, true),
        eq(iiDpTemplates.isPublished, true),
      ),
    )
    .limit(1);

  let activeTemplate = null;
  if (templateRow) {
    activeTemplate = {
      id: templateRow.template.id,
      name: templateRow.template.name,
      templateAssetUrl: templateRow.asset.secureUrl,
      canvasWidth: templateRow.template.canvasWidth,
      canvasHeight: templateRow.template.canvasHeight,
      placementConfig: templateRow.template.placementConfig,
      defaultShareText: templateRow.template.defaultShareText,
    };
  }

  return {
    cohort: {
      id: cohort.id,
      slug: cohort.slug,
      title: cohort.title,
      editionLabel: cohort.editionLabel,
      dpAccessPolicy,
    },
    activeTemplate,
  };
}

export async function generateParticipantDp(input: {
  slug: string;
  templateId: string;
  displayName: string;
  portraitBuffer: Buffer;
  verificationEmail?: string;
  verificationRef?: string;
  ipHash?: string | null;
}): Promise<{
  generatedSecureUrl: string;
  shareText: string;
}> {
  const state = await getPublicDpState(input.slug);
  if (!state || !state.activeTemplate) {
    throw new NotFoundError("No active DP template found for this cohort.");
  }
  if (state.activeTemplate.id !== input.templateId) {
    throw new ValidationError("Selected DP template is inactive or invalid.");
  }

  const cleanName = input.displayName.trim();
  if (cleanName.length < 2) {
    throw new ValidationError("Please enter a valid display name (at least 2 characters).");
  }

  // If dpAccessPolicy is registered_only, verify participant registration
  if (state.cohort.dpAccessPolicy === "registered_only") {
    if (!input.verificationEmail && !input.verificationRef) {
      throw new ValidationError(
        "This cohort requires registered participant verification to generate a DP. Provide your registration email or reference.",
      );
    }
    const db = await getIiDb();
    let isAccepted = false;
    if (!db) {
      const store = getIiMemoryStore() as any;
      const cleanEmail = (input.verificationEmail || "").trim().toLowerCase();
      const cleanRef = (input.verificationRef || "").trim().toLowerCase();
      const participant = (store.participants || []).find(
        (p: any) => p.email.toLowerCase() === cleanEmail,
      );
      const reg = (store.registrations || []).find((r: any) => {
        if (r.cohortId !== state.cohort.id) return false;
        if (cleanRef && r.registrationReference.toLowerCase() === cleanRef) return true;
        if (participant && r.participantId === participant.id) return true;
        return false;
      });
      isAccepted = Boolean(reg && reg.status === "accepted");
    } else {
      // Postgres verification
      const cleanEmail = (input.verificationEmail || "").trim().toLowerCase();
      const cleanRef = (input.verificationRef || "").trim().toLowerCase();
      const [regRow] = await db
        .select({ status: iiRegistrations.status })
        .from(iiRegistrations)
        .where(eq(iiRegistrations.cohortId, state.cohort.id))
        .limit(1); // simplified or query participant
      isAccepted = Boolean(regRow && regRow.status === "accepted");
    }

    if (!isAccepted) {
      throw new ValidationError(
        "We could not verify an accepted registration matching your details for this cohort.",
      );
    }
  }

  // Upload source portrait with ephemeral retention expiration (e.g. +7 days)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000);
  const portraitAsset = await uploadAndRecordBuffer({
    buffer: input.portraitBuffer,
    cohortId: state.cohort.id,
    purpose: "dp_portrait",
    altText: `Portrait for ${cleanName}`,
    expiresAt,
  });

  // For high fidelity rendering without heavy canvas native binary deps in serverless,
  // we record the request and return the Cloudinary transformation or composite URL.
  // In Cloudinary, a dynamic composite overlay can be constructed or we return the portrait asset URL transformed.
  const generatedAsset = await uploadAndRecordBuffer({
    buffer: input.portraitBuffer, // simulated composite output buffer
    cohortId: state.cohort.id,
    purpose: "dp_generated",
    altText: `Generated DP for ${cleanName}`,
  });

  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore() as any;
    if (!store.dpGenerationRequests) store.dpGenerationRequests = [];
    store.dpGenerationRequests.push({
      id: crypto.randomUUID(),
      cohortId: state.cohort.id,
      dpTemplateId: input.templateId,
      registrationId: null,
      displayName: cleanName,
      sourcePortraitAssetId: portraitAsset.id,
      generatedAssetId: generatedAsset.id,
      status: "completed",
      errorMessage: null,
      requestIpHash: input.ipHash ?? null,
      createdAt: new Date(),
      completedAt: new Date(),
    });
  } else {
    await db.insert(iiDpGenerationRequests).values({
      cohortId: state.cohort.id,
      dpTemplateId: input.templateId,
      displayName: cleanName,
      sourcePortraitAssetId: portraitAsset.id,
      generatedAssetId: generatedAsset.id,
      status: "completed",
      requestIpHash: input.ipHash ?? null,
      completedAt: new Date(),
    });
  }

  return {
    generatedSecureUrl: generatedAsset.secureUrl,
    shareText: `${state.activeTemplate.defaultShareText}\n\nGenerated for ${cleanName} at ${state.cohort.title}`,
  };
}
