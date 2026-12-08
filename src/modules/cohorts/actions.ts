import type {
  CohortOrgCategory,
  CohortPageSectionItem,
  CohortParticipantServicesConfig,
  CohortPersonCategory,
  CohortSectionKey,
  IiCohort,
  IiCohortAnnouncement,
  IiCohortConfiguration,
  IiCohortFaq,
  IiCohortOrganisation,
  IiCohortPerson,
  IiOrganisation,
  IiPerson,
} from "../../shared/db/schema/ii";
import {
  cohortPageSectionsSchema,
  cohortParticipantServicesSchema,
  DEFAULT_PAGE_SECTIONS,
  DEFAULT_PARTICIPANT_SERVICES,
} from "./schemas";

export type CohortPublicActions = {
  canRegister: boolean;
  registrationLabel: string;
  registrationClosedReason: string | null;
  showAttendance: boolean;
  showDp: boolean;
  showCertificate: boolean;
  showGallery: boolean;
};

export type GroupedCohortPerson = {
  person: IiPerson;
  roles: Array<{
    assignmentId: string;
    category: CohortPersonCategory;
    roleTitle: string;
    sessionTopic: string;
    displayOrder: number;
  }>;
  minDisplayOrder: number;
};

export type GroupedCohortOrganisation = {
  organisation: IiOrganisation;
  roles: Array<{
    assignmentId: string;
    category: CohortOrgCategory;
    roleTitle: string;
    displayOrder: number;
  }>;
  minDisplayOrder: number;
};

export function parsePageSections(raw: unknown): CohortPageSectionItem[] {
  const parsed = cohortPageSectionsSchema.safeParse(raw);
  if (!parsed.success) {
    return DEFAULT_PAGE_SECTIONS;
  }
  const byKey = new Map(parsed.data.map(item => [item.key, item]));
  const merged = DEFAULT_PAGE_SECTIONS.map(def => byKey.get(def.key) ?? def);
  return [...merged].sort((a, b) => a.order - b.order);
}

export function parseParticipantServices(
  raw: unknown,
): CohortParticipantServicesConfig {
  const parsed = cohortParticipantServicesSchema.safeParse(raw);
  if (!parsed.success) {
    return DEFAULT_PARTICIPANT_SERVICES;
  }
  return parsed.data;
}

/**
 * State-aware Cohort Public Actions Resolver (`phase2.md` §3.2):
 * - Attendance MUST remain hidden before `startsAt` / cohort start (and while status is draft/upcoming with no passed start time).
 * - Get Certificate MUST remain hidden before `certificateReleaseAt`.
 */
export function resolveCohortPublicActions(
  cohort: Pick<
    IiCohort,
    "status" | "startsAt" | "registrationOpensAt" | "registrationClosesAt" | "publishedAt"
  >,
  config: Pick<
    IiCohortConfiguration,
    | "attendanceEnabled"
    | "dpEnabled"
    | "galleryEnabled"
    | "certificateReleaseAt"
    | "participantServices"
  > | null,
  now: Date = new Date(),
): CohortPublicActions {
  const services = parseParticipantServices(config?.participantServices);
  const nowMs = now.getTime();
  const isPublishedLive = cohort.status !== "draft";

  let canRegister = false;
  let registrationClosedReason: string | null = null;

  if (!isPublishedLive) {
    registrationClosedReason = "This cohort is not yet published.";
  } else if (cohort.status === "completed" || cohort.status === "archived") {
    registrationClosedReason =
      cohort.status === "completed"
        ? "This cohort has been completed."
        : "This cohort has been archived.";
  } else if (!services.registrationEnabled) {
    registrationClosedReason = "Registration is currently closed.";
  } else if (
    cohort.registrationOpensAt &&
    nowMs < new Date(cohort.registrationOpensAt).getTime()
  ) {
    registrationClosedReason = "Registration has not opened yet.";
  } else if (
    cohort.registrationClosesAt &&
    nowMs > new Date(cohort.registrationClosesAt).getTime()
  ) {
    registrationClosedReason = "Registration deadline has passed.";
  } else {
    canRegister = true;
  }

  const hasStarted =
    cohort.startsAt !== null
      ? nowMs >= new Date(cohort.startsAt).getTime()
      : cohort.status === "active" || cohort.status === "completed";

  const showAttendance = Boolean(
    isPublishedLive &&
      cohort.status !== "archived" &&
      config?.attendanceEnabled &&
      services.attendanceVisible &&
      hasStarted,
  );

  const showDp = Boolean(
    isPublishedLive &&
      cohort.status !== "archived" &&
      config?.dpEnabled &&
      services.dpVisible,
  );

  const certificateReleased =
    config?.certificateReleaseAt !== null &&
    config?.certificateReleaseAt !== undefined &&
    nowMs >= new Date(config.certificateReleaseAt).getTime();

  const showCertificate = Boolean(
    isPublishedLive &&
      services.certificateVisible &&
      certificateReleased,
  );

  const showGallery = Boolean(
    isPublishedLive &&
      config?.galleryEnabled &&
      services.galleryVisible,
  );

  return {
    canRegister,
    registrationLabel: services.registrationLabel || "Register for cohort",
    registrationClosedReason,
    showAttendance,
    showDp,
    showCertificate,
    showGallery,
  };
}

/**
 * Combines multiple category/role rows for the same person inside a cohort
 * into a single non-duplicated display card (`phase2.md` §3.1, §5).
 */
export function groupCohortPeopleWithoutDuplicates(
  rows: Array<{ assignment: IiCohortPerson; person: IiPerson }>,
): GroupedCohortPerson[] {
  const byPersonId = new Map<string, GroupedCohortPerson>();

  for (const { assignment, person } of rows) {
    if (!assignment.published || !person.isPublished) continue;
    const existing = byPersonId.get(person.id);
    const roleEntry = {
      assignmentId: assignment.id,
      category: assignment.category,
      roleTitle: assignment.roleTitle,
      sessionTopic: assignment.sessionTopic,
      displayOrder: assignment.displayOrder,
    };

    if (!existing) {
      byPersonId.set(person.id, {
        person,
        roles: [roleEntry],
        minDisplayOrder: assignment.displayOrder,
      });
    } else {
      existing.roles.push(roleEntry);
      if (assignment.displayOrder < existing.minDisplayOrder) {
        existing.minDisplayOrder = assignment.displayOrder;
      }
    }
  }

  return Array.from(byPersonId.values()).sort(
    (a, b) => a.minDisplayOrder - b.minDisplayOrder,
  );
}

export function groupCohortOrganisationsWithoutDuplicates(
  rows: Array<{
    assignment: IiCohortOrganisation;
    organisation: IiOrganisation;
  }>,
): GroupedCohortOrganisation[] {
  const byOrgId = new Map<string, GroupedCohortOrganisation>();

  for (const { assignment, organisation } of rows) {
    if (!assignment.published || organisation.profileStatus !== "published") {
      continue;
    }
    const existing = byOrgId.get(organisation.id);
    const roleEntry = {
      assignmentId: assignment.id,
      category: assignment.category,
      roleTitle: assignment.roleTitle,
      displayOrder: assignment.displayOrder,
    };

    if (!existing) {
      byOrgId.set(organisation.id, {
        organisation,
        roles: [roleEntry],
        minDisplayOrder: assignment.displayOrder,
      });
    } else {
      existing.roles.push(roleEntry);
      if (assignment.displayOrder < existing.minDisplayOrder) {
        existing.minDisplayOrder = assignment.displayOrder;
      }
    }
  }

  return Array.from(byOrgId.values()).sort(
    (a, b) => a.minDisplayOrder - b.minDisplayOrder,
  );
}

/**
 * Empty-section suppression (`phase2.md` §3.2):
 * Returns only ordered section keys configured visible AND possessing non-empty content.
 */
export function resolveVisibleCohortSections(input: {
  cohort: IiCohort;
  config: IiCohortConfiguration | null;
  actions: CohortPublicActions;
  announcements: IiCohortAnnouncement[];
  people: GroupedCohortPerson[];
  organisations: GroupedCohortOrganisation[];
  faqs: IiCohortFaq[];
  galleryCount?: number;
}): CohortSectionKey[] {
  const ordered = parsePageSections(input.config?.pageSections);

  const hasContent: Record<CohortSectionKey, boolean> = {
    overview: Boolean(input.cohort.summary.trim() || input.cohort.description.trim()),
    objectives: input.cohort.objectives.length > 0,
    audience: input.cohort.audience.length > 0,
    eligibility: input.cohort.eligibility.length > 0,
    delivery: Boolean(input.cohort.deliveryMode.trim()),
    schedule: Boolean(
      input.cohort.startsAt ||
        input.cohort.endsAt ||
        input.cohort.registrationOpensAt ||
        input.cohort.registrationClosesAt,
    ),
    registration:
      input.actions.canRegister || Boolean(input.actions.registrationClosedReason),
    announcements: input.announcements.some(a => a.isPublished),
    services:
      input.actions.showAttendance ||
      input.actions.showDp ||
      input.actions.showCertificate,
    gallery: input.actions.showGallery && (input.galleryCount ?? 0) > 0,
    partners: input.organisations.length > 0,
    people: input.people.length > 0,
    faqs: input.faqs.some(f => f.isPublished),
  };

  return ordered
    .filter(item => item.visible && hasContent[item.key])
    .map(item => item.key);
}
