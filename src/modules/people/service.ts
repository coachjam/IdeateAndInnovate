import crypto from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiCohortOrganisations,
  iiCohortPeople,
  iiOrganisations,
  iiPeople,
  type IiCohortOrganisation,
  type IiCohortPerson,
  type IiOrganisation,
  type IiPerson,
} from "../../shared/db/schema/ii";
import { NotFoundError, ValidationError } from "../../shared/errors";
import {
  normalizeDisplayName,
  safeHttpUrlSchema,
} from "../../shared/validation";
import type { AdminSessionContext } from "../administration/permissions";
import { getIiMemoryStore } from "../administration/memoryStore";
import { recordAuditEvent } from "../audit";

const optionalUrlSchema = z
  .string()
  .trim()
  .max(700)
  .refine(v => {
    if (!v) return true;
    if (v.startsWith("/")) return !v.startsWith("//");
    return safeHttpUrlSchema.safeParse(v).success;
  }, "Must be an http(s) URL or site-relative path.")
  .nullable()
  .optional();

const socialLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  url: safeHttpUrlSchema,
});

export const personInputSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  roleDesignation: z.string().trim().max(160).optional().default(""),
  bio: z.string().trim().max(1500).optional().default(""),
  portraitAssetUrl: optionalUrlSchema,
  websiteUrl: optionalUrlSchema,
  socialLinks: z.array(socialLinkSchema).max(8).optional().default([]),
  isPublished: z.boolean().optional().default(true),
});

export const organisationInputSchema = z.object({
  officialName: z.string().trim().min(2).max(200),
  logoAssetUrl: optionalUrlSchema,
  websiteUrl: optionalUrlSchema,
  officialSocialLinks: z.array(socialLinkSchema).max(8).optional().default([]),
  approvedDescription: z.string().trim().max(2000).optional().default(""),
  profileStatus: z
    .enum(["draft", "approved", "published", "archived"])
    .optional()
    .default("published"),
});

export const cohortPersonAssignSchema = z.object({
  cohortId: z.string().uuid(),
  personId: z.string().uuid(),
  category: z.enum([
    "speaker",
    "host",
    "contributor",
    "special_guest",
    "iconic_face",
  ]),
  roleTitle: z.string().trim().max(120).optional().default(""),
  sessionTopic: z.string().trim().max(200).optional().default(""),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
  published: z.boolean().optional().default(true),
});

export const cohortOrgAssignSchema = z.object({
  cohortId: z.string().uuid(),
  organisationId: z.string().uuid(),
  category: z.enum(["partner", "sponsor", "affiliate"]),
  roleTitle: z.string().trim().max(120).optional().default(""),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
  published: z.boolean().optional().default(true),
});

export async function listPeopleAndOrganisations(): Promise<{
  people: IiPerson[];
  organisations: IiOrganisation[];
  cohortPeople: IiCohortPerson[];
  cohortOrganisations: IiCohortOrganisation[];
}> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return {
      people: [...store.people].sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      ),
      organisations: [...store.organisations].sort((a, b) =>
        a.officialName.localeCompare(b.officialName),
      ),
      cohortPeople: [...store.cohortPeople].sort(
        (a, b) => a.displayOrder - b.displayOrder,
      ),
      cohortOrganisations: [...store.cohortOrganisations].sort(
        (a, b) => a.displayOrder - b.displayOrder,
      ),
    };
  }

  const [people, organisations, cohortPeople, cohortOrganisations] =
    await Promise.all([
      db.select().from(iiPeople).orderBy(asc(iiPeople.fullName)),
      db.select().from(iiOrganisations).orderBy(asc(iiOrganisations.officialName)),
      db.select().from(iiCohortPeople).orderBy(asc(iiCohortPeople.displayOrder)),
      db
        .select()
        .from(iiCohortOrganisations)
        .orderBy(asc(iiCohortOrganisations.displayOrder)),
    ]);

  return { people, organisations, cohortPeople, cohortOrganisations };
}

export async function savePerson(input: {
  actor: AdminSessionContext;
  personId?: string;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiPerson> {
  const parsed = personInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid person profile.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (input.personId) {
      const existing = store.people.find(p => p.id === input.personId);
      if (!existing) throw new NotFoundError("Person profile not found.");
      existing.fullName = d.fullName;
      existing.normalizedName = normalizeDisplayName(d.fullName);
      existing.roleDesignation = d.roleDesignation;
      existing.bio = d.bio;
      existing.portraitAssetUrl = d.portraitAssetUrl ?? null;
      existing.websiteUrl = d.websiteUrl ?? null;
      existing.socialLinks = d.socialLinks;
      existing.isPublished = d.isPublished;
      existing.updatedAt = now;
      await recordAuditEvent(null, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "person.updated",
        entityType: "person",
        entityId: existing.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { fullName: existing.fullName, isPublished: existing.isPublished },
      });
      return existing;
    }

    const row: IiPerson = {
      id: crypto.randomUUID(),
      fullName: d.fullName,
      normalizedName: normalizeDisplayName(d.fullName),
      portraitAssetUrl: d.portraitAssetUrl ?? null,
      portraitAssetId: null,
      roleDesignation: d.roleDesignation,
      bio: d.bio,
      websiteUrl: d.websiteUrl ?? null,
      socialLinks: d.socialLinks,
      isPublished: d.isPublished,
      createdAt: now,
      updatedAt: now,
    };
    store.people.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "person.created",
      entityType: "person",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { fullName: row.fullName },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    if (input.personId) {
      const [updated] = await tx
        .update(iiPeople)
        .set({
          fullName: d.fullName,
          normalizedName: normalizeDisplayName(d.fullName),
          roleDesignation: d.roleDesignation,
          bio: d.bio,
          portraitAssetUrl: d.portraitAssetUrl ?? null,
          websiteUrl: d.websiteUrl ?? null,
          socialLinks: d.socialLinks,
          isPublished: d.isPublished,
          updatedAt: now,
        })
        .where(eq(iiPeople.id, input.personId))
        .returning();
      if (!updated) throw new NotFoundError("Person profile not found.");
      await recordAuditEvent(tx, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "person.updated",
        entityType: "person",
        entityId: updated.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { fullName: updated.fullName, isPublished: updated.isPublished },
      });
      return updated;
    }

    const [created] = await tx
      .insert(iiPeople)
      .values({
        fullName: d.fullName,
        normalizedName: normalizeDisplayName(d.fullName),
        roleDesignation: d.roleDesignation,
        bio: d.bio,
        portraitAssetUrl: d.portraitAssetUrl ?? null,
        websiteUrl: d.websiteUrl ?? null,
        socialLinks: d.socialLinks,
        isPublished: d.isPublished,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "person.created",
      entityType: "person",
      entityId: created.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { fullName: created.fullName },
    });
    return created;
  });
}

export async function saveOrganisation(input: {
  actor: AdminSessionContext;
  organisationId?: string;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiOrganisation> {
  const parsed = organisationInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid organisation profile.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (input.organisationId) {
      const existing = store.organisations.find(
        o => o.id === input.organisationId,
      );
      if (!existing) throw new NotFoundError("Organisation not found.");
      existing.officialName = d.officialName;
      existing.normalizedName = normalizeDisplayName(d.officialName);
      existing.logoAssetUrl = d.logoAssetUrl ?? null;
      existing.websiteUrl = d.websiteUrl ?? null;
      existing.officialSocialLinks = d.officialSocialLinks;
      existing.approvedDescription = d.approvedDescription;
      existing.profileStatus = d.profileStatus;
      existing.updatedAt = now;
      await recordAuditEvent(null, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "organisation.updated",
        entityType: "organisation",
        entityId: existing.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { officialName: existing.officialName, status: existing.profileStatus },
      });
      return existing;
    }

    const row: IiOrganisation = {
      id: crypto.randomUUID(),
      officialName: d.officialName,
      normalizedName: normalizeDisplayName(d.officialName),
      logoAssetUrl: d.logoAssetUrl ?? null,
      logoAssetId: null,
      websiteUrl: d.websiteUrl ?? null,
      officialSocialLinks: d.officialSocialLinks,
      approvedDescription: d.approvedDescription,
      profileStatus: d.profileStatus,
      createdAt: now,
      updatedAt: now,
    };
    store.organisations.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "organisation.created",
      entityType: "organisation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { officialName: row.officialName },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    if (input.organisationId) {
      const [updated] = await tx
        .update(iiOrganisations)
        .set({
          officialName: d.officialName,
          normalizedName: normalizeDisplayName(d.officialName),
          logoAssetUrl: d.logoAssetUrl ?? null,
          websiteUrl: d.websiteUrl ?? null,
          officialSocialLinks: d.officialSocialLinks,
          approvedDescription: d.approvedDescription,
          profileStatus: d.profileStatus,
          updatedAt: now,
        })
        .where(eq(iiOrganisations.id, input.organisationId))
        .returning();
      if (!updated) throw new NotFoundError("Organisation not found.");
      await recordAuditEvent(tx, {
        actorAdminId: input.actor.profileId,
        actorEmailSnapshot: input.actor.email,
        action: "organisation.updated",
        entityType: "organisation",
        entityId: updated.id,
        correlationId: input.correlationId,
        ipHash: input.ipHash,
        summary: { officialName: updated.officialName, status: updated.profileStatus },
      });
      return updated;
    }

    const [created] = await tx
      .insert(iiOrganisations)
      .values({
        officialName: d.officialName,
        normalizedName: normalizeDisplayName(d.officialName),
        logoAssetUrl: d.logoAssetUrl ?? null,
        websiteUrl: d.websiteUrl ?? null,
        officialSocialLinks: d.officialSocialLinks,
        approvedDescription: d.approvedDescription,
        profileStatus: d.profileStatus,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "organisation.created",
      entityType: "organisation",
      entityId: created.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { officialName: created.officialName },
    });
    return created;
  });
}

export async function assignPersonToCohort(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiCohortPerson> {
  const parsed = cohortPersonAssignSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid cohort person assignment.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (!store.cohorts.some(c => c.id === d.cohortId)) {
      throw new NotFoundError("Cohort not found.");
    }
    if (!store.people.some(p => p.id === d.personId)) {
      throw new NotFoundError("Person not found.");
    }
    const row: IiCohortPerson = {
      id: crypto.randomUUID(),
      cohortId: d.cohortId,
      personId: d.personId,
      category: d.category,
      roleTitle: d.roleTitle,
      sessionTopic: d.sessionTopic,
      displayOrder: d.displayOrder,
      published: d.published,
      createdAt: now,
      updatedAt: now,
    };
    store.cohortPeople.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort_person.assigned",
      entityType: "cohort_person",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: d.cohortId, personId: d.personId, category: d.category },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [row] = await tx
      .insert(iiCohortPeople)
      .values({
        cohortId: d.cohortId,
        personId: d.personId,
        category: d.category,
        roleTitle: d.roleTitle,
        sessionTopic: d.sessionTopic,
        displayOrder: d.displayOrder,
        published: d.published,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort_person.assigned",
      entityType: "cohort_person",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: d.cohortId, personId: d.personId, category: d.category },
    });
    return row;
  });
}

export async function assignOrganisationToCohort(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiCohortOrganisation> {
  const parsed = cohortOrgAssignSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid cohort organisation assignment.",
    );
  }
  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (!store.cohorts.some(c => c.id === d.cohortId)) {
      throw new NotFoundError("Cohort not found.");
    }
    if (!store.organisations.some(o => o.id === d.organisationId)) {
      throw new NotFoundError("Organisation not found.");
    }
    const row: IiCohortOrganisation = {
      id: crypto.randomUUID(),
      cohortId: d.cohortId,
      organisationId: d.organisationId,
      category: d.category,
      roleTitle: d.roleTitle,
      displayOrder: d.displayOrder,
      published: d.published,
      createdAt: now,
      updatedAt: now,
    };
    store.cohortOrganisations.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort_organisation.assigned",
      entityType: "cohort_organisation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        cohortId: d.cohortId,
        organisationId: d.organisationId,
        category: d.category,
      },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [row] = await tx
      .insert(iiCohortOrganisations)
      .values({
        cohortId: d.cohortId,
        organisationId: d.organisationId,
        category: d.category,
        roleTitle: d.roleTitle,
        displayOrder: d.displayOrder,
        published: d.published,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort_organisation.assigned",
      entityType: "cohort_organisation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        cohortId: d.cohortId,
        organisationId: d.organisationId,
        category: d.category,
      },
    });
    return row;
  });
}

export async function removeCohortAssignment(input: {
  actor: AdminSessionContext;
  kind: "person" | "organisation";
  assignmentId: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<void> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    if (input.kind === "person") {
      const idx = store.cohortPeople.findIndex(r => r.id === input.assignmentId);
      if (idx === -1) throw new NotFoundError("Assignment not found.");
      store.cohortPeople.splice(idx, 1);
    } else {
      const idx = store.cohortOrganisations.findIndex(
        r => r.id === input.assignmentId,
      );
      if (idx === -1) throw new NotFoundError("Assignment not found.");
      store.cohortOrganisations.splice(idx, 1);
    }
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: `cohort_${input.kind}.unassigned`,
      entityType: `cohort_${input.kind}`,
      entityId: input.assignmentId,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
    });
    return;
  }

  await withTransaction(async tx => {
    if (!tx) return;
    if (input.kind === "person") {
      const [removed] = await tx
        .delete(iiCohortPeople)
        .where(eq(iiCohortPeople.id, input.assignmentId))
        .returning();
      if (!removed) throw new NotFoundError("Assignment not found.");
    } else {
      const [removed] = await tx
        .delete(iiCohortOrganisations)
        .where(eq(iiCohortOrganisations.id, input.assignmentId))
        .returning();
      if (!removed) throw new NotFoundError("Assignment not found.");
    }
    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: `cohort_${input.kind}.unassigned`,
      entityType: `cohort_${input.kind}`,
      entityId: input.assignmentId,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
    });
  });
}

export async function listPublishedPeopleHighlight(limit = 6): Promise<IiPerson[]> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return store.people
      .filter(p => p.isPublished)
      .slice(0, limit);
  }
  return db
    .select()
    .from(iiPeople)
    .where(eq(iiPeople.isPublished, true))
    .orderBy(desc(iiPeople.updatedAt))
    .limit(limit);
}
