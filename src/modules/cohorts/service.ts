import crypto from "node:crypto";
import { and, asc, desc, eq, isNotNull, ne } from "drizzle-orm";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiCohortAnnouncements,
  iiCohortConfigurations,
  iiCohortFaqs,
  iiCohortOrganisations,
  iiCohortPeople,
  iiCohorts,
  iiOrganisations,
  iiPeople,
  type CohortSectionKey,
  type CohortStatus,
  type IiCohort,
  type IiCohortAnnouncement,
  type IiCohortConfiguration,
  type IiCohortFaq,
} from "../../shared/db/schema/ii";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors";
import { localDateTimeToUtc } from "../../shared/validation/timezone";
import type { AdminSessionContext } from "../administration/permissions";
import { getIiMemoryStore } from "../administration/memoryStore";
import { recordAuditEvent } from "../audit";
import {
  groupCohortOrganisationsWithoutDuplicates,
  groupCohortPeopleWithoutDuplicates,
  parsePageSections,
  parseParticipantServices,
  resolveCohortPublicActions,
  resolveVisibleCohortSections,
  type CohortPublicActions,
  type GroupedCohortOrganisation,
  type GroupedCohortPerson,
} from "./actions";
import {
  cohortAnnouncementInputSchema,
  cohortConfigurationInputSchema,
  cohortFaqInputSchema,
  createCohortInputSchema,
  DEFAULT_PAGE_SECTIONS,
  DEFAULT_PARTICIPANT_SERVICES,
  updateCohortInputSchema,
} from "./schemas";

export type CohortPublicCard = {
  cohort: IiCohort;
  config: IiCohortConfiguration | null;
  actions: CohortPublicActions;
};

export type CohortPublicDetail = {
  cohort: IiCohort;
  config: IiCohortConfiguration | null;
  actions: CohortPublicActions;
  announcements: IiCohortAnnouncement[];
  faqs: IiCohortFaq[];
  people: GroupedCohortPerson[];
  organisations: GroupedCohortOrganisation[];
  visibleSections: CohortSectionKey[];
};

export type CohortAdminDetail = {
  cohort: IiCohort;
  config: IiCohortConfiguration;
  announcements: IiCohortAnnouncement[];
  faqs: IiCohortFaq[];
};

function parseOptionalLocalDatetime(
  raw: string | null | undefined,
  timezone: string,
): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || !raw.trim()) return null;
  return localDateTimeToUtc(raw, timezone);
}

function makeDefaultConfig(cohortId: string): IiCohortConfiguration {
  const now = new Date();
  return {
    cohortId,
    registrationMode: "automatic",
    attendanceEnabled: false,
    attendancePolicy: { minimumCheckInsRequired: 1, allowSelfCheckIn: true },
    certificateIssuanceMode: "automatic",
    certificateReleaseAt: null,
    certificatePolicy: { requireRegistration: true, minimumAttendanceCount: 1 },
    dpEnabled: false,
    dpAccessPolicy: "open",
    galleryEnabled: false,
    partnershipEnabled: true,
    pageSections: DEFAULT_PAGE_SECTIONS,
    participantServices: DEFAULT_PARTICIPANT_SERVICES,
    officialGroupLink: null,
    officialChannelLink: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listPublicCohorts(
  statusFilter?: Exclude<CohortStatus, "draft">,
): Promise<CohortPublicCard[]> {
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const published = store.cohorts
      .filter(c => c.status !== "draft" && c.publishedAt !== null)
      .filter(c => (!statusFilter ? true : c.status === statusFilter))
      .sort((a, b) => {
        const order: Record<string, number> = {
          active: 0,
          upcoming: 1,
          completed: 2,
          archived: 3,
        };
        const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (diff !== 0) return diff;
        return (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0);
      });

    return published.map(cohort => {
      const config =
        store.cohortConfigurations.find(cfg => cfg.cohortId === cohort.id) ?? null;
      return {
        cohort,
        config,
        actions: resolveCohortPublicActions(cohort, config, now),
      };
    });
  }

  const conditions = [ne(iiCohorts.status, "draft"), isNotNull(iiCohorts.publishedAt)];
  if (statusFilter) {
    conditions.push(eq(iiCohorts.status, statusFilter));
  }

  const cohorts = await db
    .select()
    .from(iiCohorts)
    .where(and(...conditions))
    .orderBy(desc(iiCohorts.publishedAt));

  const configs = cohorts.length
    ? await db.select().from(iiCohortConfigurations)
    : [];
  const configByCohort = new Map(configs.map(c => [c.cohortId, c]));

  return cohorts.map(cohort => {
    const config = configByCohort.get(cohort.id) ?? null;
    return {
      cohort,
      config,
      actions: resolveCohortPublicActions(cohort, config, now),
    };
  });
}

export async function getPublicCohortBySlug(
  slug: string,
): Promise<CohortPublicDetail | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(
      c => c.slug.toLowerCase() === cleanSlug && c.status !== "draft" && c.publishedAt !== null,
    );
    if (!cohort) return null;

    const config =
      store.cohortConfigurations.find(cfg => cfg.cohortId === cohort.id) ?? null;
    const actions = resolveCohortPublicActions(cohort, config, now);
    const announcements = store.cohortAnnouncements
      .filter(a => a.cohortId === cohort.id && a.isPublished)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const faqs = store.cohortFaqs
      .filter(f => f.cohortId === cohort.id && f.isPublished)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const peopleAssignments = store.cohortPeople
      .filter(cp => cp.cohortId === cohort.id)
      .map(assignment => ({
        assignment,
        person: store.people.find(p => p.id === assignment.personId)!,
      }))
      .filter(row => Boolean(row.person));
    const people = groupCohortPeopleWithoutDuplicates(peopleAssignments);

    const orgAssignments = store.cohortOrganisations
      .filter(co => co.cohortId === cohort.id)
      .map(assignment => ({
        assignment,
        organisation: store.organisations.find(
          o => o.id === assignment.organisationId,
        )!,
      }))
      .filter(row => Boolean(row.organisation));
    const organisations = groupCohortOrganisationsWithoutDuplicates(orgAssignments);

    const visibleSections = resolveVisibleCohortSections({
      cohort,
      config,
      actions,
      announcements,
      people,
      organisations,
      faqs,
      galleryCount: 0,
    });

    return {
      cohort,
      config,
      actions,
      announcements,
      faqs,
      people,
      organisations,
      visibleSections,
    };
  }

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(
      and(
        eq(iiCohorts.slug, cleanSlug),
        ne(iiCohorts.status, "draft"),
        isNotNull(iiCohorts.publishedAt),
      ),
    )
    .limit(1);

  if (!cohort) return null;

  const [configRow] = await db
    .select()
    .from(iiCohortConfigurations)
    .where(eq(iiCohortConfigurations.cohortId, cohort.id))
    .limit(1);
  const config = configRow ?? null;

  const [announcements, faqs, peopleRows, orgRows] = await Promise.all([
    db
      .select()
      .from(iiCohortAnnouncements)
      .where(
        and(
          eq(iiCohortAnnouncements.cohortId, cohort.id),
          eq(iiCohortAnnouncements.isPublished, true),
        ),
      )
      .orderBy(asc(iiCohortAnnouncements.displayOrder)),
    db
      .select()
      .from(iiCohortFaqs)
      .where(
        and(
          eq(iiCohortFaqs.cohortId, cohort.id),
          eq(iiCohortFaqs.isPublished, true),
        ),
      )
      .orderBy(asc(iiCohortFaqs.displayOrder)),
    db
      .select({ assignment: iiCohortPeople, person: iiPeople })
      .from(iiCohortPeople)
      .innerJoin(iiPeople, eq(iiCohortPeople.personId, iiPeople.id))
      .where(eq(iiCohortPeople.cohortId, cohort.id))
      .orderBy(asc(iiCohortPeople.displayOrder)),
    db
      .select({ assignment: iiCohortOrganisations, organisation: iiOrganisations })
      .from(iiCohortOrganisations)
      .innerJoin(
        iiOrganisations,
        eq(iiCohortOrganisations.organisationId, iiOrganisations.id),
      )
      .where(eq(iiCohortOrganisations.cohortId, cohort.id))
      .orderBy(asc(iiCohortOrganisations.displayOrder)),
  ]);

  const actions = resolveCohortPublicActions(cohort, config, now);
  const people = groupCohortPeopleWithoutDuplicates(peopleRows);
  const organisations = groupCohortOrganisationsWithoutDuplicates(orgRows);
  const visibleSections = resolveVisibleCohortSections({
    cohort,
    config,
    actions,
    announcements,
    people,
    organisations,
    faqs,
    galleryCount: 0,
  });

  return {
    cohort,
    config,
    actions,
    announcements,
    faqs,
    people,
    organisations,
    visibleSections,
  };
}

export async function listAdminCohorts(): Promise<CohortAdminDetail[]> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return [...store.cohorts]
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map(cohort => ({
        cohort,
        config:
          store.cohortConfigurations.find(c => c.cohortId === cohort.id) ??
          makeDefaultConfig(cohort.id),
        announcements: store.cohortAnnouncements
          .filter(a => a.cohortId === cohort.id)
          .sort((a, b) => a.displayOrder - b.displayOrder),
        faqs: store.cohortFaqs
          .filter(f => f.cohortId === cohort.id)
          .sort((a, b) => a.displayOrder - b.displayOrder),
      }));
  }

  const [cohorts, configs, announcements, faqs] = await Promise.all([
    db.select().from(iiCohorts).orderBy(desc(iiCohorts.updatedAt)),
    db.select().from(iiCohortConfigurations),
    db.select().from(iiCohortAnnouncements).orderBy(asc(iiCohortAnnouncements.displayOrder)),
    db.select().from(iiCohortFaqs).orderBy(asc(iiCohortFaqs.displayOrder)),
  ]);
  const configMap = new Map(configs.map(c => [c.cohortId, c]));

  return cohorts.map(cohort => ({
    cohort,
    config: configMap.get(cohort.id) ?? makeDefaultConfig(cohort.id),
    announcements: announcements.filter(a => a.cohortId === cohort.id),
    faqs: faqs.filter(f => f.cohortId === cohort.id),
  }));
}

export async function createCohort(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CohortAdminDetail> {
  const parsed = createCohortInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid cohort details.",
    );
  }
  const data = parsed.data;
  const startsAt = parseOptionalLocalDatetime(data.startsAtLocal, data.timezone) ?? null;
  const endsAt = parseOptionalLocalDatetime(data.endsAtLocal, data.timezone) ?? null;
  const registrationOpensAt =
    parseOptionalLocalDatetime(data.registrationOpensAtLocal, data.timezone) ?? null;
  const registrationClosesAt =
    parseOptionalLocalDatetime(data.registrationClosesAtLocal, data.timezone) ?? null;
  const publishedAt = data.status === "draft" ? null : new Date();
  const now = new Date();

  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    if (store.cohorts.some(c => c.slug === data.slug)) {
      throw new ConflictError(`Cohort slug "${data.slug}" is already in use.`);
    }
    const cohort: IiCohort = {
      id: crypto.randomUUID(),
      slug: data.slug,
      title: data.title,
      editionLabel: data.editionLabel,
      theme: data.theme,
      summary: data.summary,
      description: data.description,
      objectives: data.objectives,
      audience: data.audience,
      eligibility: data.eligibility,
      deliveryMode: data.deliveryMode,
      timezone: data.timezone,
      status: data.status,
      startsAt,
      endsAt,
      registrationOpensAt,
      registrationClosesAt,
      publishedAt,
      coverImageUrl: data.coverImageUrl ?? null,
      seoTitle: data.seoTitle,
      seoDescription: data.seoDescription,
      createdBy: input.actor.profileId,
      updatedBy: input.actor.profileId,
      createdAt: now,
      updatedAt: now,
    };
    const config = makeDefaultConfig(cohort.id);
    store.cohorts.unshift(cohort);
    store.cohortConfigurations.push(config);

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.created",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { slug: cohort.slug, status: cohort.status, timezone: cohort.timezone },
    });

    return { cohort, config, announcements: [], faqs: [] };
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [existing] = await tx
      .select({ id: iiCohorts.id })
      .from(iiCohorts)
      .where(eq(iiCohorts.slug, data.slug))
      .limit(1);
    if (existing) {
      throw new ConflictError(`Cohort slug "${data.slug}" is already in use.`);
    }

    const [cohort] = await tx
      .insert(iiCohorts)
      .values({
        slug: data.slug,
        title: data.title,
        editionLabel: data.editionLabel,
        theme: data.theme,
        summary: data.summary,
        description: data.description,
        objectives: data.objectives,
        audience: data.audience,
        eligibility: data.eligibility,
        deliveryMode: data.deliveryMode,
        timezone: data.timezone,
        status: data.status,
        startsAt,
        endsAt,
        registrationOpensAt,
        registrationClosesAt,
        publishedAt,
        coverImageUrl: data.coverImageUrl ?? null,
        seoTitle: data.seoTitle,
        seoDescription: data.seoDescription,
        createdBy: input.actor.profileId,
        updatedBy: input.actor.profileId,
      })
      .returning();

    const [config] = await tx
      .insert(iiCohortConfigurations)
      .values({
        cohortId: cohort.id,
        pageSections: DEFAULT_PAGE_SECTIONS,
        participantServices: DEFAULT_PARTICIPANT_SERVICES,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.created",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { slug: cohort.slug, status: cohort.status, timezone: cohort.timezone },
    });

    return { cohort, config, announcements: [], faqs: [] };
  });
}

export async function updateCohortAndConfig(input: {
  actor: AdminSessionContext;
  cohortId: string;
  cohortPatch?: unknown;
  configPatch?: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CohortAdminDetail> {
  const parsedCohort = input.cohortPatch
    ? updateCohortInputSchema.safeParse(input.cohortPatch)
    : null;
  if (parsedCohort && !parsedCohort.success) {
    throw new ValidationError(
      parsedCohort.error.issues[0]?.message || "Invalid cohort update payload.",
    );
  }
  const parsedConfig = input.configPatch
    ? cohortConfigurationInputSchema.safeParse(input.configPatch)
    : null;
  if (parsedConfig && !parsedConfig.success) {
    throw new ValidationError(
      parsedConfig.error.issues[0]?.message || "Invalid cohort configuration.",
    );
  }

  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === input.cohortId);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const tz = parsedCohort?.data.timezone ?? cohort.timezone;
    if (parsedCohort?.data) {
      const d = parsedCohort.data;
      if (d.slug && d.slug !== cohort.slug) {
        if (store.cohorts.some(c => c.slug === d.slug && c.id !== cohort.id)) {
          throw new ConflictError(`Cohort slug "${d.slug}" is already in use.`);
        }
        cohort.slug = d.slug;
      }
      if (d.title !== undefined) cohort.title = d.title;
      if (d.editionLabel !== undefined) cohort.editionLabel = d.editionLabel;
      if (d.theme !== undefined) cohort.theme = d.theme;
      if (d.summary !== undefined) cohort.summary = d.summary;
      if (d.description !== undefined) cohort.description = d.description;
      if (d.objectives !== undefined) cohort.objectives = d.objectives;
      if (d.audience !== undefined) cohort.audience = d.audience;
      if (d.eligibility !== undefined) cohort.eligibility = d.eligibility;
      if (d.deliveryMode !== undefined) cohort.deliveryMode = d.deliveryMode;
      if (d.timezone !== undefined) cohort.timezone = d.timezone;
      if (d.status !== undefined) {
        cohort.status = d.status;
        if (d.status !== "draft" && !cohort.publishedAt) cohort.publishedAt = now;
        if (d.status === "draft") cohort.publishedAt = null;
      }
      if (d.startsAtLocal !== undefined) {
        cohort.startsAt = parseOptionalLocalDatetime(d.startsAtLocal, tz) ?? null;
      }
      if (d.endsAtLocal !== undefined) {
        cohort.endsAt = parseOptionalLocalDatetime(d.endsAtLocal, tz) ?? null;
      }
      if (d.registrationOpensAtLocal !== undefined) {
        cohort.registrationOpensAt =
          parseOptionalLocalDatetime(d.registrationOpensAtLocal, tz) ?? null;
      }
      if (d.registrationClosesAtLocal !== undefined) {
        cohort.registrationClosesAt =
          parseOptionalLocalDatetime(d.registrationClosesAtLocal, tz) ?? null;
      }
      if (d.coverImageUrl !== undefined) {
        cohort.coverImageUrl = d.coverImageUrl ?? null;
      }
      if (d.seoTitle !== undefined) cohort.seoTitle = d.seoTitle;
      if (d.seoDescription !== undefined) cohort.seoDescription = d.seoDescription;
      cohort.updatedAt = now;
      cohort.updatedBy = input.actor.profileId;
    }

    let config = store.cohortConfigurations.find(c => c.cohortId === cohort.id);
    if (!config) {
      config = makeDefaultConfig(cohort.id);
      store.cohortConfigurations.push(config);
    }
    if (parsedConfig?.data) {
      const cfg = parsedConfig.data;
      if (cfg.registrationMode !== undefined) {
        config.registrationMode = cfg.registrationMode;
      }
      if (cfg.attendanceEnabled !== undefined) {
        config.attendanceEnabled = cfg.attendanceEnabled;
      }
      if (cfg.attendancePolicy !== undefined) {
        config.attendancePolicy = cfg.attendancePolicy;
      }
      if (cfg.certificateIssuanceMode !== undefined) {
        config.certificateIssuanceMode = cfg.certificateIssuanceMode;
      }
      if (cfg.certificateReleaseAtLocal !== undefined) {
        config.certificateReleaseAt =
          parseOptionalLocalDatetime(cfg.certificateReleaseAtLocal, tz) ?? null;
      }
      if (cfg.certificatePolicy !== undefined) {
        config.certificatePolicy = cfg.certificatePolicy;
      }
      if (cfg.dpEnabled !== undefined) config.dpEnabled = cfg.dpEnabled;
      if (cfg.dpAccessPolicy !== undefined) {
        config.dpAccessPolicy = cfg.dpAccessPolicy;
      }
      if (cfg.galleryEnabled !== undefined) {
        config.galleryEnabled = cfg.galleryEnabled;
      }
      if (cfg.partnershipEnabled !== undefined) {
        config.partnershipEnabled = cfg.partnershipEnabled;
      }
      if (cfg.pageSections !== undefined) {
        config.pageSections = parsePageSections(cfg.pageSections);
      }
      if (cfg.participantServices !== undefined) {
        config.participantServices = parseParticipantServices(
          cfg.participantServices,
        );
      }
      if (cfg.officialGroupLink !== undefined) {
        config.officialGroupLink = cfg.officialGroupLink ?? null;
      }
      if (cfg.officialChannelLink !== undefined) {
        config.officialChannelLink = cfg.officialChannelLink ?? null;
      }
      config.updatedAt = now;
    }

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.updated",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { slug: cohort.slug, status: cohort.status },
    });

    return {
      cohort,
      config,
      announcements: store.cohortAnnouncements
        .filter(a => a.cohortId === cohort.id)
        .sort((a, b) => a.displayOrder - b.displayOrder),
      faqs: store.cohortFaqs
        .filter(f => f.cohortId === cohort.id)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    };
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [existing] = await tx
      .select()
      .from(iiCohorts)
      .where(eq(iiCohorts.id, input.cohortId))
      .limit(1);
    if (!existing) throw new NotFoundError("Cohort not found.");

    const tz = parsedCohort?.data.timezone ?? existing.timezone;
    let cohort = existing;
    if (parsedCohort?.data && Object.keys(parsedCohort.data).length > 0) {
      const d = parsedCohort.data;
      if (d.slug && d.slug !== existing.slug) {
        const [dup] = await tx
          .select({ id: iiCohorts.id })
          .from(iiCohorts)
          .where(eq(iiCohorts.slug, d.slug))
          .limit(1);
        if (dup) throw new ConflictError(`Cohort slug "${d.slug}" is already in use.`);
      }

      const patch: Partial<typeof iiCohorts.$inferInsert> = {
        updatedAt: now,
        updatedBy: input.actor.profileId,
      };
      if (d.slug !== undefined) patch.slug = d.slug;
      if (d.title !== undefined) patch.title = d.title;
      if (d.editionLabel !== undefined) patch.editionLabel = d.editionLabel;
      if (d.theme !== undefined) patch.theme = d.theme;
      if (d.summary !== undefined) patch.summary = d.summary;
      if (d.description !== undefined) patch.description = d.description;
      if (d.objectives !== undefined) patch.objectives = d.objectives;
      if (d.audience !== undefined) patch.audience = d.audience;
      if (d.eligibility !== undefined) patch.eligibility = d.eligibility;
      if (d.deliveryMode !== undefined) patch.deliveryMode = d.deliveryMode;
      if (d.timezone !== undefined) patch.timezone = d.timezone;
      if (d.status !== undefined) {
        patch.status = d.status;
        if (d.status !== "draft" && !existing.publishedAt) patch.publishedAt = now;
        if (d.status === "draft") patch.publishedAt = null;
      }
      if (d.startsAtLocal !== undefined) {
        patch.startsAt = parseOptionalLocalDatetime(d.startsAtLocal, tz) ?? null;
      }
      if (d.endsAtLocal !== undefined) {
        patch.endsAt = parseOptionalLocalDatetime(d.endsAtLocal, tz) ?? null;
      }
      if (d.registrationOpensAtLocal !== undefined) {
        patch.registrationOpensAt =
          parseOptionalLocalDatetime(d.registrationOpensAtLocal, tz) ?? null;
      }
      if (d.registrationClosesAtLocal !== undefined) {
        patch.registrationClosesAt =
          parseOptionalLocalDatetime(d.registrationClosesAtLocal, tz) ?? null;
      }
      if (d.coverImageUrl !== undefined) patch.coverImageUrl = d.coverImageUrl ?? null;
      if (d.seoTitle !== undefined) patch.seoTitle = d.seoTitle;
      if (d.seoDescription !== undefined) patch.seoDescription = d.seoDescription;

      const [updated] = await tx
        .update(iiCohorts)
        .set(patch)
        .where(eq(iiCohorts.id, cohort.id))
        .returning();
      cohort = updated;
    }

    const [existingConfig] = await tx
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, cohort.id))
      .limit(1);

    let config = existingConfig;
    if (!config) {
      const [inserted] = await tx
        .insert(iiCohortConfigurations)
        .values({
          cohortId: cohort.id,
          pageSections: DEFAULT_PAGE_SECTIONS,
          participantServices: DEFAULT_PARTICIPANT_SERVICES,
        })
        .returning();
      config = inserted;
    }

    if (parsedConfig?.data && Object.keys(parsedConfig.data).length > 0) {
      const cfg = parsedConfig.data;
      const cfgPatch: Partial<typeof iiCohortConfigurations.$inferInsert> = {
        updatedAt: now,
      };
      if (cfg.registrationMode !== undefined) {
        cfgPatch.registrationMode = cfg.registrationMode;
      }
      if (cfg.attendanceEnabled !== undefined) {
        cfgPatch.attendanceEnabled = cfg.attendanceEnabled;
      }
      if (cfg.attendancePolicy !== undefined) {
        cfgPatch.attendancePolicy = cfg.attendancePolicy;
      }
      if (cfg.certificateIssuanceMode !== undefined) {
        cfgPatch.certificateIssuanceMode = cfg.certificateIssuanceMode;
      }
      if (cfg.certificateReleaseAtLocal !== undefined) {
        cfgPatch.certificateReleaseAt =
          parseOptionalLocalDatetime(cfg.certificateReleaseAtLocal, tz) ?? null;
      }
      if (cfg.certificatePolicy !== undefined) {
        cfgPatch.certificatePolicy = cfg.certificatePolicy;
      }
      if (cfg.dpEnabled !== undefined) cfgPatch.dpEnabled = cfg.dpEnabled;
      if (cfg.dpAccessPolicy !== undefined) {
        cfgPatch.dpAccessPolicy = cfg.dpAccessPolicy;
      }
      if (cfg.galleryEnabled !== undefined) {
        cfgPatch.galleryEnabled = cfg.galleryEnabled;
      }
      if (cfg.partnershipEnabled !== undefined) {
        cfgPatch.partnershipEnabled = cfg.partnershipEnabled;
      }
      if (cfg.pageSections !== undefined) {
        cfgPatch.pageSections = parsePageSections(cfg.pageSections);
      }
      if (cfg.participantServices !== undefined) {
        cfgPatch.participantServices = parseParticipantServices(
          cfg.participantServices,
        );
      }
      if (cfg.officialGroupLink !== undefined) {
        cfgPatch.officialGroupLink = cfg.officialGroupLink ?? null;
      }
      if (cfg.officialChannelLink !== undefined) {
        cfgPatch.officialChannelLink = cfg.officialChannelLink ?? null;
      }

      const [updatedConfig] = await tx
        .update(iiCohortConfigurations)
        .set(cfgPatch)
        .where(eq(iiCohortConfigurations.cohortId, cohort.id))
        .returning();
      config = updatedConfig;
    }

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.updated",
      entityType: "cohort",
      entityId: cohort.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { slug: cohort.slug, status: cohort.status },
    });

    const [announcements, faqs] = await Promise.all([
      tx
        .select()
        .from(iiCohortAnnouncements)
        .where(eq(iiCohortAnnouncements.cohortId, cohort.id))
        .orderBy(asc(iiCohortAnnouncements.displayOrder)),
      tx
        .select()
        .from(iiCohortFaqs)
        .where(eq(iiCohortFaqs.cohortId, cohort.id))
        .orderBy(asc(iiCohortFaqs.displayOrder)),
    ]);

    return { cohort, config, announcements, faqs };
  });
}

export async function addCohortAnnouncement(input: {
  actor: AdminSessionContext;
  cohortId: string;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiCohortAnnouncement> {
  const parsed = cohortAnnouncementInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid announcement payload.",
    );
  }
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (!store.cohorts.some(c => c.id === input.cohortId)) {
      throw new NotFoundError("Cohort not found.");
    }
    const row: IiCohortAnnouncement = {
      id: crypto.randomUUID(),
      cohortId: input.cohortId,
      title: parsed.data.title,
      body: parsed.data.body,
      isPublished: parsed.data.isPublished,
      publishedAt: parsed.data.isPublished ? now : null,
      displayOrder: parsed.data.displayOrder,
      createdBy: input.actor.profileId,
      createdAt: now,
      updatedAt: now,
    };
    store.cohortAnnouncements.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.announcement_added",
      entityType: "cohort_announcement",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: input.cohortId, title: row.title },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [row] = await tx
      .insert(iiCohortAnnouncements)
      .values({
        cohortId: input.cohortId,
        title: parsed.data.title,
        body: parsed.data.body,
        isPublished: parsed.data.isPublished,
        publishedAt: parsed.data.isPublished ? now : null,
        displayOrder: parsed.data.displayOrder,
        createdBy: input.actor.profileId,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.announcement_added",
      entityType: "cohort_announcement",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: input.cohortId, title: row.title },
    });
    return row;
  });
}

export async function deleteCohortAnnouncement(input: {
  actor: AdminSessionContext;
  announcementId: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<void> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const idx = store.cohortAnnouncements.findIndex(
      a => a.id === input.announcementId,
    );
    if (idx === -1) throw new NotFoundError("Announcement not found.");
    const [removed] = store.cohortAnnouncements.splice(idx, 1);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.announcement_deleted",
      entityType: "cohort_announcement",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: removed.cohortId, title: removed.title },
    });
    return;
  }

  await withTransaction(async tx => {
    if (!tx) return;
    const [removed] = await tx
      .delete(iiCohortAnnouncements)
      .where(eq(iiCohortAnnouncements.id, input.announcementId))
      .returning();
    if (!removed) throw new NotFoundError("Announcement not found.");
    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.announcement_deleted",
      entityType: "cohort_announcement",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: removed.cohortId, title: removed.title },
    });
  });
}

export async function addCohortFaq(input: {
  actor: AdminSessionContext;
  cohortId: string;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiCohortFaq> {
  const parsed = cohortFaqInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid FAQ payload.",
    );
  }
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    if (!store.cohorts.some(c => c.id === input.cohortId)) {
      throw new NotFoundError("Cohort not found.");
    }
    const row: IiCohortFaq = {
      id: crypto.randomUUID(),
      cohortId: input.cohortId,
      question: parsed.data.question,
      answer: parsed.data.answer,
      isPublished: parsed.data.isPublished,
      displayOrder: parsed.data.displayOrder,
      createdAt: now,
      updatedAt: now,
    };
    store.cohortFaqs.push(row);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.faq_added",
      entityType: "cohort_faq",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: input.cohortId, question: row.question },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");
    const [row] = await tx
      .insert(iiCohortFaqs)
      .values({
        cohortId: input.cohortId,
        question: parsed.data.question,
        answer: parsed.data.answer,
        isPublished: parsed.data.isPublished,
        displayOrder: parsed.data.displayOrder,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.faq_added",
      entityType: "cohort_faq",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: input.cohortId, question: row.question },
    });
    return row;
  });
}

export async function deleteCohortFaq(input: {
  actor: AdminSessionContext;
  faqId: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<void> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const idx = store.cohortFaqs.findIndex(f => f.id === input.faqId);
    if (idx === -1) throw new NotFoundError("Cohort FAQ not found.");
    const [removed] = store.cohortFaqs.splice(idx, 1);
    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.faq_deleted",
      entityType: "cohort_faq",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: removed.cohortId, question: removed.question },
    });
    return;
  }

  await withTransaction(async tx => {
    if (!tx) return;
    const [removed] = await tx
      .delete(iiCohortFaqs)
      .where(eq(iiCohortFaqs.id, input.faqId))
      .returning();
    if (!removed) throw new NotFoundError("Cohort FAQ not found.");
    await recordAuditEvent(tx, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action: "cohort.faq_deleted",
      entityType: "cohort_faq",
      entityId: removed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { cohortId: removed.cohortId, question: removed.question },
    });
  });
}
