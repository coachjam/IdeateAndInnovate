import crypto from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getCanonicalEnv } from "../../shared/config/env";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiSiteFaqs,
  iiSiteSettings,
  type IiSiteFaq,
  type IiSiteSettings,
} from "../../shared/db/schema/ii";
import { NotFoundError, ValidationError } from "../../shared/errors";
import { normalizeExternalUrl, safeHttpUrlSchema } from "../../shared/validation";
import type { AdminSessionContext } from "../administration/permissions";
import { getIiMemoryStore } from "../administration/memoryStore";
import { recordAuditEvent } from "../audit";

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(700)
  .transform((value, ctx) => {
    if (!value) return "";
    const normalized = normalizeExternalUrl(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid external URL (e.g. https://aurelith.com).",
      });
      return z.NEVER;
    }
    return normalized;
  })
  .optional()
  .default("");

export const updateSiteSettingsSchema = z.object({
  featuredCohortId: z.string().uuid().nullable().optional(),
  heroHeadline: z.string().trim().min(2).max(160).optional(),
  heroSubheadline: z.string().trim().max(500).optional(),
  aboutShortText: z.string().trim().max(1500).optional(),
  supportEmail: z
    .string()
    .trim()
    .max(320)
    .refine(v => !v || z.string().email().safeParse(v).success, "Invalid support email.")
    .optional(),
  supportWhatsapp: z.string().trim().max(40).optional(),
  aurelithWebsiteUrl: optionalHttpUrlSchema.optional(),
  aurelithSocialLinks: z
    .array(z.object({ label: z.string().trim().min(1).max(60), url: safeHttpUrlSchema }))
    .max(8)
    .optional(),
  aurelianCommunityUrl: optionalHttpUrlSchema.optional(),
  defaultMinimumContributionKobo: z.number().int().min(0).max(100_000_000).nullable().optional(),
  defaultCurrency: z.string().trim().min(3).max(8).optional(),
});

export const siteFaqInputSchema = z.object({
  id: z.string().uuid().optional(),
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(3).max(2000),
  category: z.string().trim().min(1).max(60).optional().default("General"),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
  isPublished: z.boolean().optional().default(true),
});

function sanitizeSocialLinks(
  links: Array<{ label: string; url: string }> | null | undefined,
): Array<{ label: string; url: string }> {
  if (!Array.isArray(links)) return [];
  return links
    .map(item => {
      const normalized = normalizeExternalUrl(item?.url);
      if (!normalized || !item?.label?.trim()) return null;
      return { label: item.label.trim(), url: normalized };
    })
    .filter((item): item is { label: string; url: string } => Boolean(item));
}

export async function getSiteSettings(): Promise<IiSiteSettings> {
  const db = await getIiDb();
  const env = getCanonicalEnv();
  if (!db) {
    const store = getIiMemoryStore();
    return {
      ...store.siteSettings,
      aurelithWebsiteUrl:
        normalizeExternalUrl(store.siteSettings.aurelithWebsiteUrl) ||
        normalizeExternalUrl(env.aurelithWebsiteUrl) ||
        "",
      aurelithSocialLinks: sanitizeSocialLinks(store.siteSettings.aurelithSocialLinks),
      aurelianCommunityUrl:
        normalizeExternalUrl(store.siteSettings.aurelianCommunityUrl) ||
        normalizeExternalUrl(env.aurelianCommunityUrl) ||
        "",
      supportEmail:
        store.siteSettings.supportEmail || env.brevoSenderEmail || "",
    };
  }

  const [row] = await db.select().from(iiSiteSettings).limit(1);
  if (!row) {
    const [created] = await db
      .insert(iiSiteSettings)
      .values({
        heroHeadline: "Learn. Build. Innovate.",
        supportEmail: env.brevoSenderEmail || "",
        aurelithWebsiteUrl: normalizeExternalUrl(env.aurelithWebsiteUrl) || "",
        aurelianCommunityUrl: normalizeExternalUrl(env.aurelianCommunityUrl) || "",
      })
      .returning();
    return created;
  }

  return {
    ...row,
    aurelithWebsiteUrl:
      normalizeExternalUrl(row.aurelithWebsiteUrl) ||
      normalizeExternalUrl(env.aurelithWebsiteUrl) ||
      "",
    aurelithSocialLinks: sanitizeSocialLinks(row.aurelithSocialLinks),
    aurelianCommunityUrl:
      normalizeExternalUrl(row.aurelianCommunityUrl) ||
      normalizeExternalUrl(env.aurelianCommunityUrl) ||
      "",
    supportEmail: row.supportEmail || env.brevoSenderEmail || "",
  };
}

export async function updateSiteSettings(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiSiteSettings> {
  const parsed = updateSiteSettingsSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid site settings payload.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const s = store.siteSettings;
    if (d.featuredCohortId !== undefined) s.featuredCohortId = d.featuredCohortId;
    if (d.heroHeadline !== undefined) s.heroHeadline = d.heroHeadline;
    if (d.heroSubheadline !== undefined) s.heroSubheadline = d.heroSubheadline;
    if (d.aboutShortText !== undefined) s.aboutShortText = d.aboutShortText;
    if (d.supportEmail !== undefined) s.supportEmail = d.supportEmail;
    if (d.supportWhatsapp !== undefined) s.supportWhatsapp = d.supportWhatsapp;
    if (d.aurelithWebsiteUrl !== undefined) {
      s.aurelithWebsiteUrl = d.aurelithWebsiteUrl;
    }
    if (d.aurelithSocialLinks !== undefined) {
      s.aurelithSocialLinks = d.aurelithSocialLinks;
    }
    if (d.aurelianCommunityUrl !== undefined) {
      s.aurelianCommunityUrl = d.aurelianCommunityUrl;
    }
    if (d.defaultMinimumContributionKobo !== undefined) {
      s.defaultMinimumContributionKobo = d.defaultMinimumContributionKobo;
    }
    if (d.defaultCurrency !== undefined) s.defaultCurrency = d.defaultCurrency;
    s.updatedBy = input.actor.profileId;
    s.updatedAt = now;

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_settings.updated",
      entityType: "site_settings",
      entityId: s.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { updatedFields: Object.keys(d) },
    });

    return s;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    let [existing] = await tx.select().from(iiSiteSettings).limit(1);
    if (!existing) {
      [existing] = await tx
        .insert(iiSiteSettings)
        .values({ heroHeadline: "Learn. Build. Innovate." })
        .returning();
    }

    const [updated] = await tx
      .update(iiSiteSettings)
      .set({
        ...(d.featuredCohortId !== undefined ? { featuredCohortId: d.featuredCohortId } : {}),
        ...(d.heroHeadline !== undefined ? { heroHeadline: d.heroHeadline } : {}),
        ...(d.heroSubheadline !== undefined ? { heroSubheadline: d.heroSubheadline } : {}),
        ...(d.aboutShortText !== undefined ? { aboutShortText: d.aboutShortText } : {}),
        ...(d.supportEmail !== undefined ? { supportEmail: d.supportEmail } : {}),
        ...(d.supportWhatsapp !== undefined ? { supportWhatsapp: d.supportWhatsapp } : {}),
        ...(d.aurelithWebsiteUrl !== undefined ? { aurelithWebsiteUrl: d.aurelithWebsiteUrl } : {}),
        ...(d.aurelithSocialLinks !== undefined ? { aurelithSocialLinks: d.aurelithSocialLinks } : {}),
        ...(d.aurelianCommunityUrl !== undefined ? { aurelianCommunityUrl: d.aurelianCommunityUrl } : {}),
        ...(d.defaultMinimumContributionKobo !== undefined
          ? { defaultMinimumContributionKobo: d.defaultMinimumContributionKobo }
          : {}),
        ...(d.defaultCurrency !== undefined ? { defaultCurrency: d.defaultCurrency } : {}),
        updatedBy: input.actor.profileId,
        updatedAt: now,
      })
      .where(eq(iiSiteSettings.id, existing.id))
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_settings.updated",
      entityType: "site_settings",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { updatedFields: Object.keys(d) },
    });

    return updated;
  });
}

export async function listSiteFaqs(publishedOnly = true): Promise<IiSiteFaq[]> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return store.siteFaqs
      .filter(f => (!publishedOnly ? true : f.isPublished))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  if (publishedOnly) {
    return db
      .select()
      .from(iiSiteFaqs)
      .where(eq(iiSiteFaqs.isPublished, true))
      .orderBy(asc(iiSiteFaqs.displayOrder));
  }
  return db.select().from(iiSiteFaqs).orderBy(asc(iiSiteFaqs.displayOrder));
}

export async function upsertSiteFaq(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiSiteFaq> {
  const parsed = siteFaqInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid FAQ payload.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (d.id) {
      const existing = store.siteFaqs.find(f => f.id === d.id);
      if (!existing) throw new NotFoundError("FAQ not found.");
      existing.question = d.question;
      existing.answer = d.answer;
      existing.category = d.category;
      existing.displayOrder = d.displayOrder;
      existing.isPublished = d.isPublished;
      existing.updatedAt = now;
      await recordAuditEvent(null, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "site_faq.saved",
        entityType: "site_faq",
        entityId: existing.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { question: existing.question, isPublished: existing.isPublished },
      });
      return existing;
    }

    const row: IiSiteFaq = {
      id: crypto.randomUUID(),
      question: d.question,
      answer: d.answer,
      category: d.category,
      displayOrder: d.displayOrder,
      isPublished: d.isPublished,
      createdAt: now,
      updatedAt: now,
    };
    store.siteFaqs.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_faq.saved",
      entityType: "site_faq",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { question: row.question },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    if (d.id) {
      const [updated] = await tx
        .update(iiSiteFaqs)
        .set({
          question: d.question,
          answer: d.answer,
          category: d.category,
          displayOrder: d.displayOrder,
          isPublished: d.isPublished,
          updatedAt: now,
        })
        .where(eq(iiSiteFaqs.id, d.id))
        .returning();
      if (!updated) throw new NotFoundError("FAQ not found.");
      await recordAuditEvent(tx, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "site_faq.saved",
        entityType: "site_faq",
        entityId: updated.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { question: updated.question, isPublished: updated.isPublished },
      });
      return updated;
    }

    const [created] = await tx
      .insert(iiSiteFaqs)
      .values({
        question: d.question,
        answer: d.answer,
        category: d.category,
        displayOrder: d.displayOrder,
        isPublished: d.isPublished,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_faq.saved",
      entityType: "site_faq",
      entityId: created.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { question: created.question },
    });
    return created;
  });
}

export async function deleteSiteFaq(input: {
  actor: AdminSessionContext;
  faqId: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<void> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const idx = store.siteFaqs.findIndex(f => f.id === input.faqId);
    if (idx === -1) throw new NotFoundError("FAQ not found.");
    const [removed] = store.siteFaqs.splice(idx, 1);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_faq.deleted",
      entityType: "site_faq",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { question: removed.question },
    });
    return;
  }

  await withTransaction(async tx => {
    if (!tx) return;
    const [removed] = await tx
      .delete(iiSiteFaqs)
      .where(eq(iiSiteFaqs.id, input.faqId))
      .returning();
    if (!removed) throw new NotFoundError("FAQ not found.");
    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "site_faq.deleted",
      entityType: "site_faq",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { question: removed.question },
    });
  });
}
