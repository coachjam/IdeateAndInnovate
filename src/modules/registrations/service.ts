import crypto from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getIiDb, type IiTxOrDb, withTransaction } from "../../shared/db";
import {
  iiCohortConfigurations,
  iiCohorts,
  iiParticipants,
  iiRegistrationAnswers,
  iiRegistrationFormFields,
  iiRegistrationFormVersions,
  iiRegistrations,
  type IiCohort,
  type IiCohortConfiguration,
  type IiParticipant,
  type IiRegistration,
  type IiRegistrationAnswer,
  type IiRegistrationFormField,
  type IiRegistrationFormVersion,
  type RegistrationStatus,
} from "../../shared/db/schema/ii";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors";
import { logStructuredEvent } from "../../shared/logging";
import type { AdminSessionContext } from "../administration/permissions";
import { getIiMemoryStore } from "../administration/memoryStore";
import { recordAuditEvent } from "../audit";
import { resolveCohortPublicActions } from "../cohorts/actions";
import {
  enqueueOutboxEvent,
  processOutboxEventById,
  type RegistrationOutboxPayload,
} from "../outbox/service";
import {
  buildRegistrationSubmissionSchema,
  CONSENT_VERSION_CURRENT,
  DEFAULT_COHORT_FORM_FIELDS,
  normalizeParticipantEmail,
  normalizeParticipantName,
  normalizeParticipantPhone,
  reviewRegistrationSchema,
  sanitizeFieldKey,
  saveFormBuilderSchema,
  type EditableFormField,
} from "./schemas";

export type PublicCohortRegistrationFormPayload = {
  cohort: {
    id: string;
    slug: string;
    title: string;
    editionLabel: string;
    theme: string;
    summary: string;
    deliveryMode: string;
    timezone: string;
    status: IiCohort["status"];
    startsAt: string | null;
    endsAt: string | null;
    registrationOpensAt: string | null;
    registrationClosesAt: string | null;
  };
  registration: {
    isOpen: boolean;
    closedReason: string | null;
    mode: "automatic" | "manual";
    ctaLabel: string;
    consentVersion: string;
  };
  formVersion: {
    id: string;
    versionNumber: number;
    publishedAt: string | null;
  };
  fields: IiRegistrationFormField[];
};

export type SubmitCohortRegistrationResult = {
  registrationId: string;
  registrationReference: string;
  status: RegistrationStatus;
  submittedAt: string;
  cohortTitle: string;
  cohortSlug: string;
  cohortTimezone: string;
  officialGroupLink: string | null;
  officialChannelLink: string | null;
};

export type FormVersionWithFields = {
  version: IiRegistrationFormVersion;
  fields: IiRegistrationFormField[];
  submissionCount: number;
};

export type CohortFormBuilderState = {
  cohort: IiCohort;
  registrationMode: "automatic" | "manual";
  activePublishedVersion: FormVersionWithFields | null;
  latestDraftVersion: FormVersionWithFields | null;
  versions: FormVersionWithFields[];
};

export type RegistrationListItem = {
  registration: IiRegistration;
  participant: IiParticipant;
  cohort: {
    id: string;
    slug: string;
    title: string;
    timezone: string;
  };
};

export type PaginatedRegistrationsResult = {
  rows: RegistrationListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  cohorts: Array<{ id: string; slug: string; title: string }>;
  countsByStatus: Record<RegistrationStatus | "all", number>;
};

export type RegistrationDetailResult = {
  registration: IiRegistration;
  participant: IiParticipant;
  cohort: IiCohort;
  config: IiCohortConfiguration | null;
  formVersion: IiRegistrationFormVersion | null;
  answers: Array<{
    fieldKey: string;
    label: string;
    fieldType: string;
    valueText: string | null;
    valueJson: unknown;
    displayOrder: number;
  }>;
};

function generateRegistrationReference(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `II-REG-${suffix}`;
}

function escapeCsvCell(value: unknown): string {
  let str =
    value === null || value === undefined
      ? ""
      : value instanceof Date
        ? value.toISOString()
        : Array.isArray(value)
          ? value.join("; ")
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);

  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function extractCoreParticipantFromAnswers(
  fields: IiRegistrationFormField[],
  answers: Record<string, unknown>,
): {
  fullName: string;
  email: string;
  phone: string;
  location: string;
} {
  const byKey = new Map(fields.map(f => [f.fieldKey, f]));

  const emailField =
    byKey.get("email") ?? fields.find(f => f.fieldType === "email");
  const phoneField =
    byKey.get("phone") ??
    byKey.get("whatsapp") ??
    fields.find(f => f.fieldType === "phone");
  const nameField =
    byKey.get("full_name") ??
    byKey.get("name") ??
    fields.find(f => f.fieldType === "text");
  const locationField =
    byKey.get("location") ??
    byKey.get("country") ??
    fields.find(f => f.fieldType === "country");

  const readString = (key?: string) => {
    if (!key) return "";
    const v = answers[key];
    return typeof v === "string" ? v.trim() : "";
  };

  const email = readString(emailField?.fieldKey);
  const fullName =
    readString(nameField?.fieldKey) || (email ? email.split("@")[0] : "Participant");
  const phone = readString(phoneField?.fieldKey);
  const location = readString(locationField?.fieldKey);

  if (!email) {
    throw new ValidationError(
      "Registration form must collect a valid email address.",
    );
  }

  return { fullName, email, phone, location };
}

export async function ensureDefaultPublishedFormForCohort(
  cohortId: string,
  actorProfileId: string | null = null,
  txOrDb?: IiTxOrDb | null,
): Promise<FormVersionWithFields> {
  const now = new Date();

  if (txOrDb === null) {
    const store = getIiMemoryStore();
    const existing = store.registrationFormVersions
      .filter(v => v.cohortId === cohortId && v.status === "published")
      .sort((a, b) => b.versionNumber - a.versionNumber)[0];

    if (existing) {
      const fields = store.registrationFormFields
        .filter(f => f.formVersionId === existing.id)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      const submissionCount = store.registrations.filter(
        r => r.formVersionId === existing.id,
      ).length;
      return { version: existing, fields, submissionCount };
    }

    const maxVersion = store.registrationFormVersions
      .filter(v => v.cohortId === cohortId)
      .reduce((m, v) => Math.max(m, v.versionNumber), 0);

    const version: IiRegistrationFormVersion = {
      id: crypto.randomUUID(),
      cohortId,
      versionNumber: maxVersion + 1,
      status: "published",
      publishedAt: now,
      createdBy: actorProfileId,
      createdAt: now,
    };
    store.registrationFormVersions.push(version);

    const fields: IiRegistrationFormField[] = DEFAULT_COHORT_FORM_FIELDS.map(
      (f, idx) => ({
        id: crypto.randomUUID(),
        formVersionId: version.id,
        fieldKey: f.fieldKey,
        label: f.label,
        fieldType: f.fieldType,
        placeholder: f.placeholder,
        helpText: f.helpText,
        options: [...f.options],
        isRequired: f.isRequired,
        validationRules: { ...f.validationRules },
        displayOrder: idx + 1,
      }),
    );
    store.registrationFormFields.push(...fields);
    return { version, fields, submissionCount: 0 };
  }

  const db = txOrDb ?? (await getIiDb());
  if (!db) {
    return ensureDefaultPublishedFormForCohort(cohortId, actorProfileId, null);
  }

  const [existing] = await db
    .select()
    .from(iiRegistrationFormVersions)
    .where(
      and(
        eq(iiRegistrationFormVersions.cohortId, cohortId),
        eq(iiRegistrationFormVersions.status, "published"),
      ),
    )
    .orderBy(desc(iiRegistrationFormVersions.versionNumber))
    .limit(1);

  if (existing) {
    const fields = await db
      .select()
      .from(iiRegistrationFormFields)
      .where(eq(iiRegistrationFormFields.formVersionId, existing.id))
      .orderBy(asc(iiRegistrationFormFields.displayOrder));
    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(iiRegistrations)
      .where(eq(iiRegistrations.formVersionId, existing.id));
    return {
      version: existing,
      fields,
      submissionCount: countRow?.count ?? 0,
    };
  }

  const [maxRow] = await db
    .select({
      maxVer: sql<number>`coalesce(max(${iiRegistrationFormVersions.versionNumber}), 0)::int`,
    })
    .from(iiRegistrationFormVersions)
    .where(eq(iiRegistrationFormVersions.cohortId, cohortId));

  const [version] = await db
    .insert(iiRegistrationFormVersions)
    .values({
      cohortId,
      versionNumber: (maxRow?.maxVer ?? 0) + 1,
      status: "published",
      publishedAt: now,
      createdBy: actorProfileId,
    })
    .returning();

  const fields = await db
    .insert(iiRegistrationFormFields)
    .values(
      DEFAULT_COHORT_FORM_FIELDS.map((f, idx) => ({
        formVersionId: version.id,
        fieldKey: f.fieldKey,
        label: f.label,
        fieldType: f.fieldType,
        placeholder: f.placeholder,
        helpText: f.helpText,
        options: f.options,
        isRequired: f.isRequired,
        validationRules: f.validationRules,
        displayOrder: idx + 1,
      })),
    )
    .returning();

  fields.sort((a, b) => a.displayOrder - b.displayOrder);
  return { version, fields, submissionCount: 0 };
}

export async function getPublicCohortRegistrationForm(
  slug: string,
): Promise<PublicCohortRegistrationFormPayload | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;
  const db = await getIiDb();
  const now = new Date();

  let cohort: IiCohort | undefined;
  let config: IiCohortConfiguration | null = null;

  if (!db) {
    const store = getIiMemoryStore();
    cohort = store.cohorts.find(
      c => c.slug.toLowerCase() === cleanSlug && c.status !== "draft" && c.publishedAt !== null,
    );
    if (!cohort) return null;
    config =
      store.cohortConfigurations.find(cfg => cfg.cohortId === cohort!.id) ?? null;
  } else {
    const [row] = await db
      .select()
      .from(iiCohorts)
      .where(
        and(
          eq(iiCohorts.slug, cleanSlug),
          sql`${iiCohorts.status} <> 'draft'`,
          sql`${iiCohorts.publishedAt} IS NOT NULL`,
        ),
      )
      .limit(1);
    if (!row) return null;
    cohort = row;

    const [cfgRow] = await db
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, row.id))
      .limit(1);
    config = cfgRow ?? null;
  }

  const actions = resolveCohortPublicActions(cohort, config, now);
  const activeForm = await ensureDefaultPublishedFormForCohort(cohort.id);

  return {
    cohort: {
      id: cohort.id,
      slug: cohort.slug,
      title: cohort.title,
      editionLabel: cohort.editionLabel,
      theme: cohort.theme,
      summary: cohort.summary,
      deliveryMode: cohort.deliveryMode,
      timezone: cohort.timezone,
      status: cohort.status,
      startsAt: cohort.startsAt ? cohort.startsAt.toISOString() : null,
      endsAt: cohort.endsAt ? cohort.endsAt.toISOString() : null,
      registrationOpensAt: cohort.registrationOpensAt
        ? cohort.registrationOpensAt.toISOString()
        : null,
      registrationClosesAt: cohort.registrationClosesAt
        ? cohort.registrationClosesAt.toISOString()
        : null,
    },
    registration: {
      isOpen: actions.canRegister,
      closedReason: actions.registrationClosedReason,
      mode: config?.registrationMode === "manual" ? "manual" : "automatic",
      ctaLabel: actions.registrationLabel,
      consentVersion: CONSENT_VERSION_CURRENT,
    },
    formVersion: {
      id: activeForm.version.id,
      versionNumber: activeForm.version.versionNumber,
      publishedAt: activeForm.version.publishedAt
        ? activeForm.version.publishedAt.toISOString()
        : null,
    },
    fields: activeForm.fields,
  };
}

export async function submitCohortRegistration(input: {
  slug: string;
  payload: unknown;
  ipHash?: string | null;
  correlationId?: string;
}): Promise<SubmitCohortRegistrationResult> {
  const cleanSlug = input.slug.trim().toLowerCase();
  if (!cleanSlug) {
    throw new NotFoundError("Cohort not found.");
  }

  const now = new Date();
  let cohort: IiCohort | undefined;
  let config: IiCohortConfiguration | null = null;

  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    cohort = store.cohorts.find(
      c => c.slug.toLowerCase() === cleanSlug && c.status !== "draft" && c.publishedAt !== null,
    );
    if (cohort) {
      config =
        store.cohortConfigurations.find(cfg => cfg.cohortId === cohort!.id) ??
        null;
    }
  } else {
    const [row] = await db
      .select()
      .from(iiCohorts)
      .where(
        and(
          eq(iiCohorts.slug, cleanSlug),
          sql`${iiCohorts.status} <> 'draft'`,
          sql`${iiCohorts.publishedAt} IS NOT NULL`,
        ),
      )
      .limit(1);
    cohort = row;
    if (cohort) {
      const [cfg] = await db
        .select()
        .from(iiCohortConfigurations)
        .where(eq(iiCohortConfigurations.cohortId, cohort.id))
        .limit(1);
      config = cfg ?? null;
    }
  }

  if (!cohort) {
    throw new NotFoundError("Cohort not found or not published.");
  }

  const actions = resolveCohortPublicActions(cohort, config, now);
  if (!actions.canRegister) {
    throw new ValidationError(
      actions.registrationClosedReason ||
        "Registration is currently closed for this cohort.",
    );
  }

  const activeForm = await ensureDefaultPublishedFormForCohort(cohort.id);
  const submissionSchema = buildRegistrationSubmissionSchema(activeForm.fields);
  const parsed = submissionSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ||
        "Please check your registration details and try again.",
    );
  }

  const { answers, consentVersion, source } = parsed.data;
  const participantCore = extractCoreParticipantFromAnswers(
    activeForm.fields,
    answers,
  );
  const normalizedName = normalizeParticipantName(participantCore.fullName);
  const normalizedEmail = normalizeParticipantEmail(participantCore.email);
  const normalizedPhone = normalizeParticipantPhone(participantCore.phone);

  const initialStatus: RegistrationStatus =
    config?.registrationMode === "manual" ? "pending" : "accepted";
  const outboxEventType =
    initialStatus === "accepted"
      ? "registration.accepted"
      : "registration.submitted";

  const committed = await withTransaction(async tx => {
    const registrationId = crypto.randomUUID();
    const registrationReference = generateRegistrationReference();

    if (!tx) {
      const store = getIiMemoryStore();
      let participant = store.participants.find(
        p => p.normalizedEmail === normalizedEmail,
      );
      if (!participant) {
        participant = {
          id: crypto.randomUUID(),
          fullName: participantCore.fullName,
          normalizedName,
          email: participantCore.email,
          normalizedEmail,
          phone: participantCore.phone,
          normalizedPhone,
          location: participantCore.location,
          createdAt: now,
          updatedAt: now,
        };
        store.participants.push(participant);
      } else {
        participant.fullName = participantCore.fullName;
        participant.normalizedName = normalizedName;
        participant.email = participantCore.email;
        if (participantCore.phone) {
          participant.phone = participantCore.phone;
          participant.normalizedPhone = normalizedPhone;
        }
        if (participantCore.location) {
          participant.location = participantCore.location;
        }
        participant.updatedAt = now;
      }

      const duplicate = store.registrations.find(
        r =>
          r.cohortId === cohort!.id &&
          r.participantId === participant!.id &&
          (r.status === "pending" ||
            r.status === "accepted" ||
            r.status === "waitlisted"),
      );
      if (duplicate) {
        throw new ConflictError(
          "You already have an active registration for this cohort. Please check your confirmation email or contact support.",
        );
      }

      const regRow: IiRegistration = {
        id: registrationId,
        cohortId: cohort!.id,
        participantId: participant.id,
        formVersionId: activeForm.version.id,
        registrationReference,
        status: initialStatus,
        submittedAt: now,
        reviewedAt: initialStatus === "accepted" ? now : null,
        reviewedBy: null,
        reviewNote: "",
        source,
        consentVersion,
        consentAcceptedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      store.registrations.push(regRow);

      for (const field of activeForm.fields) {
        const rawVal = answers[field.fieldKey];
        const isComplex =
          Array.isArray(rawVal) ||
          typeof rawVal === "boolean" ||
          (typeof rawVal === "object" && rawVal !== null);
        const answerRow: IiRegistrationAnswer = {
          id: crypto.randomUUID(),
          registrationId,
          formVersionId: activeForm.version.id,
          fieldKey: field.fieldKey,
          valueText: isComplex
            ? null
            : rawVal === undefined || rawVal === null
              ? ""
              : String(rawVal),
          valueJson: isComplex ? rawVal : null,
          createdAt: now,
        };
        store.registrationAnswers.push(answerRow);
      }

      const outboxPayload: RegistrationOutboxPayload = {
        registrationId,
        registrationReference,
        cohortId: cohort!.id,
        cohortSlug: cohort!.slug,
        cohortTitle: cohort!.title,
        cohortTimezone: cohort!.timezone,
        startsAtIso: cohort!.startsAt ? cohort!.startsAt.toISOString() : null,
        participantName: participant.fullName,
        participantEmail: participant.email,
        status: initialStatus,
        officialGroupLink:
          initialStatus === "accepted"
            ? (config?.officialGroupLink ?? null)
            : null,
        officialChannelLink:
          initialStatus === "accepted"
            ? (config?.officialChannelLink ?? null)
            : null,
      };

      const outboxEvent = await enqueueOutboxEvent(null, {
        eventType: outboxEventType,
        payload: outboxPayload,
        idempotencyKey: `reg:${registrationId}:${outboxEventType}:v1`,
      });

      return { regRow, outboxEventId: outboxEvent.id };
    }

    const [existingParticipant] = await tx
      .select()
      .from(iiParticipants)
      .where(eq(iiParticipants.normalizedEmail, normalizedEmail))
      .limit(1);

    let participant: IiParticipant;
    if (!existingParticipant) {
      const [inserted] = await tx
        .insert(iiParticipants)
        .values({
          fullName: participantCore.fullName,
          normalizedName,
          email: participantCore.email,
          normalizedEmail,
          phone: participantCore.phone,
          normalizedPhone,
          location: participantCore.location,
        })
        .returning();
      participant = inserted;
    } else {
      const [updated] = await tx
        .update(iiParticipants)
        .set({
          fullName: participantCore.fullName,
          normalizedName,
          email: participantCore.email,
          phone: participantCore.phone || existingParticipant.phone,
          normalizedPhone:
            normalizedPhone || existingParticipant.normalizedPhone,
          location: participantCore.location || existingParticipant.location,
          updatedAt: now,
        })
        .where(eq(iiParticipants.id, existingParticipant.id))
        .returning();
      participant = updated;
    }

    const [duplicate] = await tx
      .select({ id: iiRegistrations.id })
      .from(iiRegistrations)
      .where(
        and(
          eq(iiRegistrations.cohortId, cohort!.id),
          eq(iiRegistrations.participantId, participant.id),
          inArray(iiRegistrations.status, ["pending", "accepted", "waitlisted"]),
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError(
        "You already have an active registration for this cohort. Please check your confirmation email or contact support.",
      );
    }

    const [regRow] = await tx
      .insert(iiRegistrations)
      .values({
        id: registrationId,
        cohortId: cohort!.id,
        participantId: participant.id,
        formVersionId: activeForm.version.id,
        registrationReference,
        status: initialStatus,
        submittedAt: now,
        reviewedAt: initialStatus === "accepted" ? now : null,
        source,
        consentVersion,
        consentAcceptedAt: now,
      })
      .returning();

    if (activeForm.fields.length > 0) {
      await tx.insert(iiRegistrationAnswers).values(
        activeForm.fields.map(field => {
          const rawVal = answers[field.fieldKey];
          const isComplex =
            Array.isArray(rawVal) ||
            typeof rawVal === "boolean" ||
            (typeof rawVal === "object" && rawVal !== null);
          return {
            registrationId: regRow.id,
            formVersionId: activeForm.version.id,
            fieldKey: field.fieldKey,
            valueText: isComplex
              ? null
              : rawVal === undefined || rawVal === null
                ? ""
                : String(rawVal),
            valueJson: isComplex ? rawVal : null,
          };
        }),
      );
    }

    const outboxPayload: RegistrationOutboxPayload = {
      registrationId: regRow.id,
      registrationReference: regRow.registrationReference,
      cohortId: cohort!.id,
      cohortSlug: cohort!.slug,
      cohortTitle: cohort!.title,
      cohortTimezone: cohort!.timezone,
      startsAtIso: cohort!.startsAt ? cohort!.startsAt.toISOString() : null,
      participantName: participant.fullName,
      participantEmail: participant.email,
      status: initialStatus,
      officialGroupLink:
        initialStatus === "accepted"
          ? (config?.officialGroupLink ?? null)
          : null,
      officialChannelLink:
        initialStatus === "accepted"
          ? (config?.officialChannelLink ?? null)
          : null,
    };

    const outboxEvent = await enqueueOutboxEvent(tx, {
      eventType: outboxEventType,
      payload: outboxPayload,
      idempotencyKey: `reg:${regRow.id}:${outboxEventType}:v1`,
    });

    return { regRow, outboxEventId: outboxEvent.id };
  });

  // Trigger non-blocking immediate notification flush
  processOutboxEventById(committed.outboxEventId).catch(err => {
    logStructuredEvent({
      severity: "warn",
      module: "registrations",
      action: "registration.outbox_immediate_failed",
      correlationId: input.correlationId,
      errorCode: err instanceof Error ? err.name : "OUTBOX_ERR",
    });
  });

  return {
    registrationId: committed.regRow.id,
    registrationReference: committed.regRow.registrationReference,
    status: committed.regRow.status,
    submittedAt: committed.regRow.submittedAt.toISOString(),
    cohortTitle: cohort.title,
    cohortSlug: cohort.slug,
    cohortTimezone: cohort.timezone,
    officialGroupLink:
      committed.regRow.status === "accepted"
        ? (config?.officialGroupLink ?? null)
        : null,
    officialChannelLink:
      committed.regRow.status === "accepted"
        ? (config?.officialChannelLink ?? null)
        : null,
  };
}

export async function getCohortFormBuilderState(
  cohortId: string,
): Promise<CohortFormBuilderState> {
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === cohortId);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const cfg =
      store.cohortConfigurations.find(c => c.cohortId === cohortId) ?? null;

    const existingCount = store.registrationFormVersions.filter(
      v => v.cohortId === cohortId,
    ).length;
    if (existingCount === 0) {
      await ensureDefaultPublishedFormForCohort(cohortId, null, null);
    }

    const versionsRaw = store.registrationFormVersions
      .filter(v => v.cohortId === cohortId)
      .sort((a, b) => b.versionNumber - a.versionNumber);

    const versions: FormVersionWithFields[] = versionsRaw.map(v => ({
      version: v,
      fields: store.registrationFormFields
        .filter(f => f.formVersionId === v.id)
        .sort((a, b) => a.displayOrder - b.displayOrder),
      submissionCount: store.registrations.filter(r => r.formVersionId === v.id)
        .length,
    }));

    return {
      cohort,
      registrationMode: cfg?.registrationMode === "manual" ? "manual" : "automatic",
      activePublishedVersion:
        versions.find(v => v.version.status === "published") ?? null,
      latestDraftVersion:
        versions.find(v => v.version.status === "draft") ?? null,
      versions,
    };
  }

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.id, cohortId))
    .limit(1);
  if (!cohort) throw new NotFoundError("Cohort not found.");

  const [cfg] = await db
    .select()
    .from(iiCohortConfigurations)
    .where(eq(iiCohortConfigurations.cohortId, cohortId))
    .limit(1);

  let versionsRaw = await db
    .select()
    .from(iiRegistrationFormVersions)
    .where(eq(iiRegistrationFormVersions.cohortId, cohortId))
    .orderBy(desc(iiRegistrationFormVersions.versionNumber));

  if (versionsRaw.length === 0) {
    await ensureDefaultPublishedFormForCohort(cohortId, null, db);
    versionsRaw = await db
      .select()
      .from(iiRegistrationFormVersions)
      .where(eq(iiRegistrationFormVersions.cohortId, cohortId))
      .orderBy(desc(iiRegistrationFormVersions.versionNumber));
  }

  const versionIds = versionsRaw.map(v => v.id);
  const allFields = versionIds.length
    ? await db
        .select()
        .from(iiRegistrationFormFields)
        .where(inArray(iiRegistrationFormFields.formVersionId, versionIds))
        .orderBy(asc(iiRegistrationFormFields.displayOrder))
    : [];

  const countsRows = versionIds.length
    ? await db
        .select({
          formVersionId: iiRegistrations.formVersionId,
          count: sql<number>`count(*)::int`,
        })
        .from(iiRegistrations)
        .where(inArray(iiRegistrations.formVersionId, versionIds))
        .groupBy(iiRegistrations.formVersionId)
    : [];
  const countsMap = new Map(countsRows.map(r => [r.formVersionId, r.count]));

  const versions: FormVersionWithFields[] = versionsRaw.map(v => ({
    version: v,
    fields: allFields.filter(f => f.formVersionId === v.id),
    submissionCount: countsMap.get(v.id) ?? 0,
  }));

  return {
    cohort,
    registrationMode: cfg?.registrationMode === "manual" ? "manual" : "automatic",
    activePublishedVersion:
      versions.find(v => v.version.status === "published") ?? null,
    latestDraftVersion:
      versions.find(v => v.version.status === "draft") ?? null,
    versions,
  };
}

export async function saveCohortFormConfiguration(input: {
  actor: AdminSessionContext;
  cohortId: string;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<CohortFormBuilderState> {
  const parsed = saveFormBuilderSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid registration form definition.",
    );
  }

  // Ensure unique sanitized fieldKeys and clean displayOrder
  const seenKeys = new Set<string>();
  const normalizedFields: EditableFormField[] = parsed.data.fields.map(
    (field, idx) => {
      const cleanKey = sanitizeFieldKey(field.fieldKey);
      if (seenKeys.has(cleanKey)) {
        throw new ValidationError(
          `Duplicate field key "${cleanKey}". Each field must have a unique key.`,
        );
      }
      seenKeys.add(cleanKey);
      return {
        fieldKey: cleanKey,
        label: field.label.trim(),
        fieldType: field.fieldType,
        placeholder: field.placeholder ?? "",
        helpText: field.helpText ?? "",
        options: (field.options ?? []).map(o => o.trim()).filter(Boolean),
        isRequired: field.isRequired,
        validationRules: field.validationRules ?? {},
        displayOrder: idx + 1,
      };
    },
  );

  // Enforce at least one email field so notifications and participant deduplication work cleanly
  const hasEmailField = normalizedFields.some(
    f => f.fieldKey === "email" || f.fieldType === "email",
  );
  if (!hasEmailField) {
    throw new ValidationError(
      "Every cohort registration form must include an Email Address field.",
    );
  }

  const now = new Date();
  let createdNewVersionNumber: number | null = null;

  await withTransaction(async tx => {
    if (!tx) {
      const store = getIiMemoryStore();
      const cohort = store.cohorts.find(c => c.id === input.cohortId);
      if (!cohort) throw new NotFoundError("Cohort not found.");

      if (parsed.data.registrationMode) {
        const cfg = store.cohortConfigurations.find(
          c => c.cohortId === input.cohortId,
        );
        if (cfg) {
          cfg.registrationMode = parsed.data.registrationMode;
          cfg.updatedAt = now;
        }
      }

      const cohortVersions = store.registrationFormVersions
        .filter(v => v.cohortId === input.cohortId)
        .sort((a, b) => b.versionNumber - a.versionNumber);

      const currentPublished = cohortVersions.find(v => v.status === "published");
      const currentDraft = cohortVersions.find(v => v.status === "draft");
      const publishedSubmissions = currentPublished
        ? store.registrations.filter(r => r.formVersionId === currentPublished.id)
            .length
        : 0;
      const maxVersion = cohortVersions.reduce(
        (m, v) => Math.max(m, v.versionNumber),
        0,
      );

      let targetVersion: IiRegistrationFormVersion;

      if (parsed.data.publish) {
        if (currentPublished && publishedSubmissions === 0 && !currentDraft) {
          // Mutate unpublished-submission published version safely in-place
          targetVersion = currentPublished;
          targetVersion.publishedAt = now;
          store.registrationFormFields = store.registrationFormFields.filter(
            f => f.formVersionId !== targetVersion.id,
          );
        } else {
          if (currentPublished) {
            currentPublished.status = "archived";
          }
          if (currentDraft) {
            targetVersion = currentDraft;
            targetVersion.status = "published";
            targetVersion.publishedAt = now;
            store.registrationFormFields = store.registrationFormFields.filter(
              f => f.formVersionId !== targetVersion.id,
            );
          } else {
            createdNewVersionNumber = maxVersion + 1;
            targetVersion = {
              id: crypto.randomUUID(),
              cohortId: input.cohortId,
              versionNumber: createdNewVersionNumber,
              status: "published",
              publishedAt: now,
              createdBy: input.actor.profileId,
              createdAt: now,
            };
            store.registrationFormVersions.push(targetVersion);
          }
        }
      } else {
        if (currentDraft) {
          targetVersion = currentDraft;
          store.registrationFormFields = store.registrationFormFields.filter(
            f => f.formVersionId !== targetVersion.id,
          );
        } else {
          createdNewVersionNumber = maxVersion + 1;
          targetVersion = {
            id: crypto.randomUUID(),
            cohortId: input.cohortId,
            versionNumber: createdNewVersionNumber,
            status: "draft",
            publishedAt: null,
            createdBy: input.actor.profileId,
            createdAt: now,
          };
          store.registrationFormVersions.push(targetVersion);
        }
      }

      store.registrationFormFields.push(
        ...normalizedFields.map(f => ({
          id: crypto.randomUUID(),
          formVersionId: targetVersion.id,
          fieldKey: f.fieldKey,
          label: f.label,
          fieldType: f.fieldType,
          placeholder: f.placeholder,
          helpText: f.helpText,
          options: [...f.options],
          isRequired: f.isRequired,
          validationRules: { ...f.validationRules },
          displayOrder: f.displayOrder,
        })),
      );
      return;
    }

    const [cohort] = await tx
      .select()
      .from(iiCohorts)
      .where(eq(iiCohorts.id, input.cohortId))
      .limit(1);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    if (parsed.data.registrationMode) {
      await tx
        .update(iiCohortConfigurations)
        .set({
          registrationMode: parsed.data.registrationMode,
          updatedAt: now,
        })
        .where(eq(iiCohortConfigurations.cohortId, input.cohortId));
    }

    const cohortVersions = await tx
      .select()
      .from(iiRegistrationFormVersions)
      .where(eq(iiRegistrationFormVersions.cohortId, input.cohortId))
      .orderBy(desc(iiRegistrationFormVersions.versionNumber));

    const currentPublished = cohortVersions.find(v => v.status === "published");
    const currentDraft = cohortVersions.find(v => v.status === "draft");

    let publishedSubmissions = 0;
    if (currentPublished) {
      const [cnt] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(iiRegistrations)
        .where(eq(iiRegistrations.formVersionId, currentPublished.id));
      publishedSubmissions = cnt?.count ?? 0;
    }

    const maxVersion = cohortVersions.reduce(
      (m, v) => Math.max(m, v.versionNumber),
      0,
    );

    let targetVersionId: string;

    if (parsed.data.publish) {
      if (currentPublished && publishedSubmissions === 0 && !currentDraft) {
        targetVersionId = currentPublished.id;
        await tx
          .update(iiRegistrationFormVersions)
          .set({ publishedAt: now })
          .where(eq(iiRegistrationFormVersions.id, targetVersionId));
        await tx
          .delete(iiRegistrationFormFields)
          .where(eq(iiRegistrationFormFields.formVersionId, targetVersionId));
      } else {
        if (currentPublished) {
          await tx
            .update(iiRegistrationFormVersions)
            .set({ status: "archived" })
            .where(eq(iiRegistrationFormVersions.id, currentPublished.id));
        }
        if (currentDraft) {
          targetVersionId = currentDraft.id;
          await tx
            .update(iiRegistrationFormVersions)
            .set({ status: "published", publishedAt: now })
            .where(eq(iiRegistrationFormVersions.id, targetVersionId));
          await tx
            .delete(iiRegistrationFormFields)
            .where(eq(iiRegistrationFormFields.formVersionId, targetVersionId));
        } else {
          createdNewVersionNumber = maxVersion + 1;
          const [insertedVersion] = await tx
            .insert(iiRegistrationFormVersions)
            .values({
              cohortId: input.cohortId,
              versionNumber: createdNewVersionNumber,
              status: "published",
              publishedAt: now,
              createdBy: input.actor.profileId,
            })
            .returning();
          targetVersionId = insertedVersion.id;
        }
      }
    } else {
      if (currentDraft) {
        targetVersionId = currentDraft.id;
        await tx
          .delete(iiRegistrationFormFields)
          .where(eq(iiRegistrationFormFields.formVersionId, targetVersionId));
      } else {
        createdNewVersionNumber = maxVersion + 1;
        const [insertedDraft] = await tx
          .insert(iiRegistrationFormVersions)
          .values({
            cohortId: input.cohortId,
            versionNumber: createdNewVersionNumber,
            status: "draft",
            createdBy: input.actor.profileId,
          })
          .returning();
        targetVersionId = insertedDraft.id;
      }
    }

    await tx.insert(iiRegistrationFormFields).values(
      normalizedFields.map(f => ({
        formVersionId: targetVersionId,
        fieldKey: f.fieldKey,
        label: f.label,
        fieldType: f.fieldType,
        placeholder: f.placeholder,
        helpText: f.helpText,
        options: f.options,
        isRequired: f.isRequired,
        validationRules: f.validationRules,
        displayOrder: f.displayOrder,
      })),
    );
  });

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: parsed.data.publish ? "cohort_form.published" : "cohort_form.draft_saved",
    entityType: "registration_form_version",
    entityId: input.cohortId,
    summary: {
      cohortId: input.cohortId,
      fieldCount: normalizedFields.length,
      createdNewVersionNumber,
      registrationMode: parsed.data.registrationMode ?? null,
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return getCohortFormBuilderState(input.cohortId);
}

export async function listRegistrationsPaginated(input: {
  page?: number;
  pageSize?: number;
  cohortId?: string;
  status?: RegistrationStatus | "";
  search?: string;
}): Promise<PaginatedRegistrationsResult> {
  const page = Math.max(1, Number(input.page) || 1);
  const pageSize = Math.min(Math.max(Number(input.pageSize) || 20, 1), 100);
  const search = (input.search ?? "").trim().toLowerCase();
  const status = input.status || "";
  const cohortId = input.cohortId || "";

  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohortMap = new Map(store.cohorts.map(c => [c.id, c]));
    const participantMap = new Map(store.participants.map(p => [p.id, p]));

    const countsByStatus: Record<RegistrationStatus | "all", number> = {
      all: 0,
      pending: 0,
      accepted: 0,
      rejected: 0,
      waitlisted: 0,
      withdrawn: 0,
    };

    const allJoined: RegistrationListItem[] = store.registrations
      .map(reg => {
        const participant = participantMap.get(reg.participantId);
        const cohort = cohortMap.get(reg.cohortId);
        if (!participant || !cohort) return null;
        return {
          registration: reg,
          participant,
          cohort: {
            id: cohort.id,
            slug: cohort.slug,
            title: cohort.title,
            timezone: cohort.timezone,
          },
        };
      })
      .filter((item): item is RegistrationListItem => item !== null)
      .sort(
        (a, b) =>
          b.registration.submittedAt.getTime() -
          a.registration.submittedAt.getTime(),
      );

    for (const item of allJoined) {
      if (cohortId && item.cohort.id !== cohortId) continue;
      countsByStatus.all += 1;
      countsByStatus[item.registration.status] += 1;
    }

    const filtered = allJoined.filter(item => {
      if (cohortId && item.cohort.id !== cohortId) return false;
      if (status && item.registration.status !== status) return false;
      if (search) {
        const matchesRef = item.registration.registrationReference
          .toLowerCase()
          .includes(search);
        const matchesName = item.participant.normalizedName.includes(search);
        const matchesEmail = item.participant.normalizedEmail.includes(search);
        if (!matchesRef && !matchesName && !matchesEmail) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;

    return {
      rows: filtered.slice(offset, offset + pageSize),
      total,
      page,
      pageSize,
      totalPages,
      cohorts: store.cohorts.map(c => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
      })),
      countsByStatus,
    };
  }

  const baseConditions = [];
  if (cohortId) baseConditions.push(eq(iiRegistrations.cohortId, cohortId));
  if (status) baseConditions.push(eq(iiRegistrations.status, status));
  if (search) {
    baseConditions.push(
      or(
        ilike(iiRegistrations.registrationReference, `%${search}%`),
        ilike(iiParticipants.normalizedName, `%${search}%`),
        ilike(iiParticipants.normalizedEmail, `%${search}%`),
      )!,
    );
  }

  const whereClause = baseConditions.length ? and(...baseConditions) : undefined;

  const [countResult] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(iiRegistrations)
    .innerJoin(
      iiParticipants,
      eq(iiRegistrations.participantId, iiParticipants.id),
    )
    .where(whereClause);

  const total = countResult?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;

  const joined = await db
    .select({
      registration: iiRegistrations,
      participant: iiParticipants,
      cohort: {
        id: iiCohorts.id,
        slug: iiCohorts.slug,
        title: iiCohorts.title,
        timezone: iiCohorts.timezone,
      },
    })
    .from(iiRegistrations)
    .innerJoin(
      iiParticipants,
      eq(iiRegistrations.participantId, iiParticipants.id),
    )
    .innerJoin(iiCohorts, eq(iiRegistrations.cohortId, iiCohorts.id))
    .where(whereClause)
    .orderBy(desc(iiRegistrations.submittedAt))
    .limit(pageSize)
    .offset(offset);

  const cohortRows = await db
    .select({ id: iiCohorts.id, slug: iiCohorts.slug, title: iiCohorts.title })
    .from(iiCohorts)
    .orderBy(desc(iiCohorts.createdAt));

  const statusCountsRows = await db
    .select({
      status: iiRegistrations.status,
      count: sql<number>`count(*)::int`,
    })
    .from(iiRegistrations)
    .where(cohortId ? eq(iiRegistrations.cohortId, cohortId) : undefined)
    .groupBy(iiRegistrations.status);

  const countsByStatus: Record<RegistrationStatus | "all", number> = {
    all: 0,
    pending: 0,
    accepted: 0,
    rejected: 0,
    waitlisted: 0,
    withdrawn: 0,
  };
  for (const row of statusCountsRows) {
    countsByStatus[row.status] = row.count;
    countsByStatus.all += row.count;
  }

  return {
    rows: joined,
    total,
    page,
    pageSize,
    totalPages,
    cohorts: cohortRows,
    countsByStatus,
  };
}

export async function getRegistrationDetail(
  registrationId: string,
): Promise<RegistrationDetailResult> {
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const registration = store.registrations.find(r => r.id === registrationId);
    if (!registration) throw new NotFoundError("Registration not found.");
    const participant = store.participants.find(
      p => p.id === registration.participantId,
    );
    const cohort = store.cohorts.find(c => c.id === registration.cohortId);
    if (!participant || !cohort) {
      throw new NotFoundError("Registration record is incomplete.");
    }
    const config =
      store.cohortConfigurations.find(c => c.cohortId === cohort.id) ?? null;
    const formVersion =
      store.registrationFormVersions.find(
        v => v.id === registration.formVersionId,
      ) ?? null;
    const versionFields = store.registrationFormFields
      .filter(f => f.formVersionId === registration.formVersionId)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const fieldByKey = new Map(versionFields.map(f => [f.fieldKey, f]));
    const rawAnswers = store.registrationAnswers.filter(
      a => a.registrationId === registration.id,
    );

    const answers = rawAnswers
      .map(a => {
        const meta = fieldByKey.get(a.fieldKey);
        return {
          fieldKey: a.fieldKey,
          label: meta?.label ?? a.fieldKey,
          fieldType: meta?.fieldType ?? "text",
          valueText: a.valueText,
          valueJson: a.valueJson,
          displayOrder: meta?.displayOrder ?? 999,
        };
      })
      .sort((a, b) => a.displayOrder - b.displayOrder);

    return {
      registration,
      participant,
      cohort,
      config,
      formVersion,
      answers,
    };
  }

  const [row] = await db
    .select({
      registration: iiRegistrations,
      participant: iiParticipants,
      cohort: iiCohorts,
    })
    .from(iiRegistrations)
    .innerJoin(
      iiParticipants,
      eq(iiRegistrations.participantId, iiParticipants.id),
    )
    .innerJoin(iiCohorts, eq(iiRegistrations.cohortId, iiCohorts.id))
    .where(eq(iiRegistrations.id, registrationId))
    .limit(1);

  if (!row) throw new NotFoundError("Registration not found.");

  const [[config], [formVersion], fields, rawAnswers] = await Promise.all([
    db
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, row.cohort.id))
      .limit(1),
    db
      .select()
      .from(iiRegistrationFormVersions)
      .where(eq(iiRegistrationFormVersions.id, row.registration.formVersionId))
      .limit(1),
    db
      .select()
      .from(iiRegistrationFormFields)
      .where(
        eq(
          iiRegistrationFormFields.formVersionId,
          row.registration.formVersionId,
        ),
      )
      .orderBy(asc(iiRegistrationFormFields.displayOrder)),
    db
      .select()
      .from(iiRegistrationAnswers)
      .where(eq(iiRegistrationAnswers.registrationId, row.registration.id)),
  ]);

  const fieldByKey = new Map(fields.map(f => [f.fieldKey, f]));
  const answers = rawAnswers
    .map(a => {
      const meta = fieldByKey.get(a.fieldKey);
      return {
        fieldKey: a.fieldKey,
        label: meta?.label ?? a.fieldKey,
        fieldType: meta?.fieldType ?? "text",
        valueText: a.valueText,
        valueJson: a.valueJson,
        displayOrder: meta?.displayOrder ?? 999,
      };
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);

  return {
    registration: row.registration,
    participant: row.participant,
    cohort: row.cohort,
    config: config ?? null,
    formVersion: formVersion ?? null,
    answers,
  };
}

export async function reviewRegistration(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<RegistrationDetailResult> {
  const parsed = reviewRegistrationSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid registration decision.",
    );
  }

  const { registrationId, status, reviewNote } = parsed.data;
  const now = new Date();
  let previousStatus: RegistrationStatus = "pending";
  let outboxEventId: string | null = null;

  await withTransaction(async tx => {
    if (!tx) {
      const store = getIiMemoryStore();
      const reg = store.registrations.find(r => r.id === registrationId);
      if (!reg) throw new NotFoundError("Registration not found.");
      const participant = store.participants.find(
        p => p.id === reg.participantId,
      );
      const cohort = store.cohorts.find(c => c.id === reg.cohortId);
      if (!participant || !cohort) throw new NotFoundError("Cohort not found.");
      const cfg = store.cohortConfigurations.find(
        c => c.cohortId === cohort.id,
      );

      previousStatus = reg.status;
      reg.status = status;
      reg.reviewedAt = now;
      reg.reviewedBy = input.actor.profileId;
      reg.reviewNote = reviewNote;
      reg.updatedAt = now;

      const eventType = `registration.${status}`;
      const outbox = await enqueueOutboxEvent(null, {
        eventType,
        payload: {
          registrationId: reg.id,
          registrationReference: reg.registrationReference,
          cohortId: cohort.id,
          cohortSlug: cohort.slug,
          cohortTitle: cohort.title,
          cohortTimezone: cohort.timezone,
          startsAtIso: cohort.startsAt ? cohort.startsAt.toISOString() : null,
          participantName: participant.fullName,
          participantEmail: participant.email,
          status,
          reviewNote,
          officialGroupLink:
            status === "accepted" ? (cfg?.officialGroupLink ?? null) : null,
          officialChannelLink:
            status === "accepted" ? (cfg?.officialChannelLink ?? null) : null,
        } satisfies RegistrationOutboxPayload,
        idempotencyKey: `reg:${reg.id}:${eventType}:${now.getTime()}`,
      });
      outboxEventId = outbox.id;
      return;
    }

    const [row] = await tx
      .select({
        registration: iiRegistrations,
        participant: iiParticipants,
        cohort: iiCohorts,
      })
      .from(iiRegistrations)
      .innerJoin(
        iiParticipants,
        eq(iiRegistrations.participantId, iiParticipants.id),
      )
      .innerJoin(iiCohorts, eq(iiRegistrations.cohortId, iiCohorts.id))
      .where(eq(iiRegistrations.id, registrationId))
      .limit(1);

    if (!row) throw new NotFoundError("Registration not found.");
    previousStatus = row.registration.status;

    const [cfg] = await tx
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, row.cohort.id))
      .limit(1);

    await tx
      .update(iiRegistrations)
      .set({
        status,
        reviewedAt: now,
        reviewedBy: input.actor.profileId,
        reviewNote,
        updatedAt: now,
      })
      .where(eq(iiRegistrations.id, registrationId));

    const eventType = `registration.${status}`;
    const outbox = await enqueueOutboxEvent(tx, {
      eventType,
      payload: {
        registrationId: row.registration.id,
        registrationReference: row.registration.registrationReference,
        cohortId: row.cohort.id,
        cohortSlug: row.cohort.slug,
        cohortTitle: row.cohort.title,
        cohortTimezone: row.cohort.timezone,
        startsAtIso: row.cohort.startsAt
          ? row.cohort.startsAt.toISOString()
          : null,
        participantName: row.participant.fullName,
        participantEmail: row.participant.email,
        status,
        reviewNote,
        officialGroupLink:
          status === "accepted" ? (cfg?.officialGroupLink ?? null) : null,
        officialChannelLink:
          status === "accepted" ? (cfg?.officialChannelLink ?? null) : null,
      } satisfies RegistrationOutboxPayload,
      idempotencyKey: `reg:${row.registration.id}:${eventType}:${now.getTime()}`,
    });
    outboxEventId = outbox.id;
  });

  if (outboxEventId) {
    processOutboxEventById(outboxEventId).catch(err => {
      logStructuredEvent({
        severity: "warn",
        module: "registrations",
        action: "registration.review_outbox_failed",
        correlationId: input.correlationId,
        errorCode: err instanceof Error ? err.name : "OUTBOX_ERR",
      });
    });
  }

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: `registration.${status}`,
    entityType: "registration",
    entityId: registrationId,
    summary: {
      previousStatus,
      nextStatus: status,
      hasReviewNote: Boolean(reviewNote),
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return getRegistrationDetail(registrationId);
}

export async function exportRegistrationsCsv(input: {
  actor: AdminSessionContext;
  cohortId?: string;
  status?: RegistrationStatus | "";
  search?: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<{ filename: string; csv: string; count: number }> {
  const result = await listRegistrationsPaginated({
    page: 1,
    pageSize: 5000,
    cohortId: input.cohortId,
    status: input.status,
    search: input.search,
  });

  const registrationIds = result.rows.map(r => r.registration.id);
  const db = await getIiDb();

  let answersList: IiRegistrationAnswer[] = [];
  if (registrationIds.length > 0) {
    if (!db) {
      const store = getIiMemoryStore();
      const regSet = new Set(registrationIds);
      answersList = store.registrationAnswers.filter(a =>
        regSet.has(a.registrationId),
      );
    } else {
      answersList = await db
        .select()
        .from(iiRegistrationAnswers)
        .where(inArray(iiRegistrationAnswers.registrationId, registrationIds));
    }
  }

  const answersByReg = new Map<string, Map<string, string>>();
  const extraKeys: string[] = [];
  const baseSkipKeys = new Set(["full_name", "email", "phone", "location"]);

  for (const ans of answersList) {
    let map = answersByReg.get(ans.registrationId);
    if (!map) {
      map = new Map();
      answersByReg.set(ans.registrationId, map);
    }
    const serialized =
      ans.valueJson !== null && ans.valueJson !== undefined
        ? Array.isArray(ans.valueJson)
          ? ans.valueJson.join("; ")
          : String(ans.valueJson)
        : (ans.valueText ?? "");
    map.set(ans.fieldKey, serialized);
    if (!baseSkipKeys.has(ans.fieldKey) && !extraKeys.includes(ans.fieldKey)) {
      extraKeys.push(ans.fieldKey);
    }
  }

  const headers = [
    "Reference",
    "Cohort",
    "Cohort Slug",
    "Full Name",
    "Email",
    "Phone",
    "Location",
    "Status",
    "Submitted At (UTC)",
    "Consent Version",
    "Review Note",
    ...extraKeys,
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const item of result.rows) {
    const ansMap = answersByReg.get(item.registration.id);
    const rowCells = [
      item.registration.registrationReference,
      item.cohort.title,
      item.cohort.slug,
      item.participant.fullName,
      item.participant.email,
      item.participant.phone,
      item.participant.location,
      item.registration.status,
      item.registration.submittedAt.toISOString(),
      item.registration.consentVersion,
      item.registration.reviewNote,
      ...extraKeys.map(k => ansMap?.get(k) ?? ""),
    ];
    lines.push(rowCells.map(escapeCsvCell).join(","));
  }

  const csv = "\ufeff" + lines.join("\r\n");
  const filename = `ii-registrations-${new Date().toISOString().slice(0, 10)}.csv`;

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: "registrations.exported",
    entityType: "registration_export",
    entityId: input.cohortId || "all",
    summary: {
      cohortId: input.cohortId || null,
      status: input.status || null,
      exportedCount: result.rows.length,
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return {
    filename,
    csv,
    count: result.rows.length,
  };
}
