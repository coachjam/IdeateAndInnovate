import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import { requirePermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";
import { getIiDb } from "@src/shared/db";
import { getIiMemoryStore } from "@modules/administration/memoryStore";
import {
  iiCentralGalleryItems,
  iiCohortMedia,
  iiDpTemplates,
  iiMediaAssets,
} from "@src/shared/db/schema/iiTablesPhase5";
import { eq, and, asc, desc } from "drizzle-orm";
import crypto from "node:crypto";
import { recordAuditEvent } from "@modules/audit";

const dpTemplateActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_template"),
    cohortId: z.string().uuid(),
    name: z.string().trim().min(2),
    templateAssetId: z.string().uuid(),
    canvasWidth: z.number().int().default(1200),
    canvasHeight: z.number().int().default(1200),
    placementConfig: z.record(z.string(), z.unknown()),
    defaultShareText: z.string().trim().min(2),
    isPublished: z.boolean().default(false),
    isActive: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("toggle_publish_template"),
    templateId: z.string().uuid(),
    isPublished: z.boolean(),
  }),
  z.object({
    action: z.literal("set_active_template"),
    cohortId: z.string().uuid(),
    templateId: z.string().uuid(),
  }),
]);

const galleryActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add_cohort_media"),
    cohortId: z.string().uuid(),
    mediaAssetId: z.string().uuid(),
    title: z.string().trim().nullable().optional(),
    caption: z.string().trim().nullable().optional(),
    description: z.string().trim().nullable().optional(),
    isPublished: z.boolean().default(true),
    featureInCentral: z.boolean().default(false),
    featuredNote: z.string().trim().nullable().optional(),
  }),
  z.object({
    action: z.literal("toggle_publish_media"),
    cohortMediaId: z.string().uuid(),
    isPublished: z.boolean(),
  }),
  z.object({
    action: z.literal("toggle_central_gallery"),
    cohortMediaId: z.string().uuid(),
    featuredInCentral: z.boolean(),
    featuredNote: z.string().trim().nullable().optional(),
  }),
  z.object({
    action: z.literal("delete_cohort_media"),
    cohortMediaId: z.string().uuid(),
  }),
]);

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.GALLERY_MANAGE);
    const url = new URL(request.url);
    const cohortId = url.searchParams.get("cohortId") || undefined;
    const db = await getIiDb();

    if (!db) {
      const store = getIiMemoryStore() as any;
      const templates = (store.dpTemplates || []).filter(
        (t: any) => !cohortId || t.cohortId === cohortId,
      );
      const cohortMedia = (store.cohortMedia || []).filter(
        (cm: any) => !cohortId || cm.cohortId === cohortId,
      );
      const centralItems = store.centralGalleryItems || [];
      const mediaAssets = store.mediaAssets || [];

      return NextResponse.json({
        ok: true,
        templates,
        cohortMedia,
        centralItems,
        mediaAssets,
      });
    }

    const templates = await db
      .select()
      .from(iiDpTemplates)
      .orderBy(desc(iiDpTemplates.createdAt));

    const cohortMedia = await db
      .select()
      .from(iiCohortMedia)
      .orderBy(desc(iiCohortMedia.createdAt));

    const centralItems = await db
      .select()
      .from(iiCentralGalleryItems);

    const mediaAssets = await db
      .select()
      .from(iiMediaAssets)
      .orderBy(desc(iiMediaAssets.createdAt));

    return NextResponse.json({
      ok: true,
      templates,
      cohortMedia,
      centralItems,
      mediaAssets,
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
    const actor = await requirePermission(PERMISSIONS.GALLERY_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const ipHash = hashIpAddress(extractRequestIp(request));

    const dpParsed = dpTemplateActionSchema.safeParse(rawBody);
    if (dpParsed.success) {
      const data = dpParsed.data;
      const db = await getIiDb();
      const now = new Date();

      if (data.action === "create_template") {
        let createdId = "";
        if (!db) {
          const store = getIiMemoryStore() as any;
          if (!store.dpTemplates) store.dpTemplates = [];
          if (data.isActive) {
            for (const t of store.dpTemplates) {
              if (t.cohortId === data.cohortId) t.isActive = false;
            }
          }
          createdId = crypto.randomUUID();
          store.dpTemplates.push({
            id: createdId,
            cohortId: data.cohortId,
            versionNumber: store.dpTemplates.filter((t: any) => t.cohortId === data.cohortId).length + 1,
            name: data.name,
            templateAssetId: data.templateAssetId,
            canvasWidth: data.canvasWidth,
            canvasHeight: data.canvasHeight,
            placementConfig: data.placementConfig,
            defaultShareText: data.defaultShareText,
            isPublished: data.isPublished,
            isActive: data.isActive,
            createdBy: actor.profileId,
            createdAt: now,
            updatedAt: now,
          });
        } else {
          if (data.isActive) {
            await db
              .update(iiDpTemplates)
              .set({ isActive: false })
              .where(eq(iiDpTemplates.cohortId, data.cohortId));
          }
          const [row] = await db
            .insert(iiDpTemplates)
            .values({
              cohortId: data.cohortId,
              name: data.name,
              templateAssetId: data.templateAssetId,
              canvasWidth: data.canvasWidth,
              canvasHeight: data.canvasHeight,
              placementConfig: data.placementConfig as any,
              defaultShareText: data.defaultShareText,
              isPublished: data.isPublished,
              isActive: data.isActive,
              createdBy: actor.profileId,
            })
            .returning();
          createdId = row.id;
        }

        await recordAuditEvent(null, {
          actorAdminId: actor.profileId,
          actorEmailSnapshot: actor.email,
          action: "dp_template.created",
          entityType: "dp_template",
          entityId: createdId,
          correlationId,
          ipHash,
        });

        return NextResponse.json({ ok: true, templateId: createdId }, { status: 201 });
      }

      if (data.action === "set_active_template") {
        if (!db) {
          const store = getIiMemoryStore() as any;
          for (const t of (store.dpTemplates || [])) {
            if (t.cohortId === data.cohortId) {
              t.isActive = t.id === data.templateId;
            }
          }
        } else {
          await db
            .update(iiDpTemplates)
            .set({ isActive: false })
            .where(eq(iiDpTemplates.cohortId, data.cohortId));
          await db
            .update(iiDpTemplates)
            .set({ isActive: true })
            .where(eq(iiDpTemplates.id, data.templateId));
        }
        return NextResponse.json({ ok: true });
      }
    }

    const galParsed = galleryActionSchema.safeParse(rawBody);
    if (galParsed.success) {
      const data = galParsed.data;
      const db = await getIiDb();
      const now = new Date();

      if (data.action === "add_cohort_media") {
        let cohortMediaId = "";
        if (!db) {
          const store = getIiMemoryStore() as any;
          if (!store.cohortMedia) store.cohortMedia = [];
          if (!store.centralGalleryItems) store.centralGalleryItems = [];
          cohortMediaId = crypto.randomUUID();
          store.cohortMedia.push({
            id: cohortMediaId,
            cohortId: data.cohortId,
            mediaAssetId: data.mediaAssetId,
            title: data.title ?? null,
            caption: data.caption ?? null,
            description: data.description ?? null,
            displayOrder: store.cohortMedia.length,
            isPublished: data.isPublished,
            publishedAt: data.isPublished ? now : null,
            createdBy: actor.profileId,
            createdAt: now,
            updatedAt: now,
          });

          if (data.featureInCentral && data.isPublished) {
            store.centralGalleryItems.push({
              id: crypto.randomUUID(),
              cohortMediaId,
              displayOrder: store.centralGalleryItems.length,
              isPublished: true,
              featuredNote: data.featuredNote ?? null,
              addedBy: actor.profileId,
              createdAt: now,
            });
          }
        } else {
          const [cmRow] = await db
            .insert(iiCohortMedia)
            .values({
              cohortId: data.cohortId,
              mediaAssetId: data.mediaAssetId,
              title: data.title ?? null,
              caption: data.caption ?? null,
              description: data.description ?? null,
              isPublished: data.isPublished,
              publishedAt: data.isPublished ? now : null,
              createdBy: actor.profileId,
            })
            .returning();
          cohortMediaId = cmRow.id;

          if (data.featureInCentral && data.isPublished) {
            await db.insert(iiCentralGalleryItems).values({
              cohortMediaId,
              isPublished: true,
              featuredNote: data.featuredNote ?? null,
              addedBy: actor.profileId,
            });
          }
        }

        return NextResponse.json({ ok: true, cohortMediaId }, { status: 201 });
      }

      if (data.action === "toggle_central_gallery") {
        if (!db) {
          const store = getIiMemoryStore() as any;
          if (!store.centralGalleryItems) store.centralGalleryItems = [];
          const existingIdx = store.centralGalleryItems.findIndex(
            (ci: any) => ci.cohortMediaId === data.cohortMediaId,
          );
          if (data.featuredInCentral) {
            if (existingIdx >= 0) {
              store.centralGalleryItems[existingIdx].isPublished = true;
              if (data.featuredNote !== undefined) {
                store.centralGalleryItems[existingIdx].featuredNote = data.featuredNote;
              }
            } else {
              store.centralGalleryItems.push({
                id: crypto.randomUUID(),
                cohortMediaId: data.cohortMediaId,
                displayOrder: store.centralGalleryItems.length,
                isPublished: true,
                featuredNote: data.featuredNote ?? null,
                addedBy: actor.profileId,
                createdAt: new Date(),
              });
            }
          } else if (existingIdx >= 0) {
            store.centralGalleryItems.splice(existingIdx, 1);
          }
        } else {
          if (data.featuredInCentral) {
            const [existing] = await db
              .select()
              .from(iiCentralGalleryItems)
              .where(eq(iiCentralGalleryItems.cohortMediaId, data.cohortMediaId))
              .limit(1);

            if (existing) {
              await db
                .update(iiCentralGalleryItems)
                .set({
                  isPublished: true,
                  ...(data.featuredNote !== undefined
                    ? { featuredNote: data.featuredNote }
                    : {}),
                })
                .where(eq(iiCentralGalleryItems.id, existing.id));
            } else {
              await db.insert(iiCentralGalleryItems).values({
                cohortMediaId: data.cohortMediaId,
                isPublished: true,
                featuredNote: data.featuredNote ?? null,
                addedBy: actor.profileId,
              });
            }
          } else {
            await db
              .delete(iiCentralGalleryItems)
              .where(eq(iiCentralGalleryItems.cohortMediaId, data.cohortMediaId));
          }
        }
        return NextResponse.json({ ok: true });
      }

      if (data.action === "delete_cohort_media") {
        if (!db) {
          const store = getIiMemoryStore() as any;
          store.cohortMedia = (store.cohortMedia || []).filter(
            (cm: any) => cm.id !== data.cohortMediaId,
          );
          store.centralGalleryItems = (store.centralGalleryItems || []).filter(
            (ci: any) => ci.cohortMediaId !== data.cohortMediaId,
          );
        } else {
          await db
            .delete(iiCentralGalleryItems)
            .where(eq(iiCentralGalleryItems.cohortMediaId, data.cohortMediaId));
          await db
            .delete(iiCohortMedia)
            .where(eq(iiCohortMedia.id, data.cohortMediaId));
        }
        return NextResponse.json({ ok: true });
      }
    }

    throw new ValidationError("Invalid admin media/gallery action payload.");
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "media",
      action: "media.admin_post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
