import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GET as formBuilderGet,
  POST as formBuilderPost,
} from "../../../app/api/admin/cohorts/[cohortId]/registration-form/route";
import {
  GET as adminRegsGet,
  PATCH as adminRegsPatch,
} from "../../../app/api/admin/registrations/route";
import { GET as adminRegsExportGet } from "../../../app/api/admin/registrations/export/route";
import { GET as publicFormGet } from "../../../app/api/cohorts/[slug]/registration-form/route";
import { POST as publicRegisterPost } from "../../../app/api/cohorts/[slug]/register/route";
import { setTestAdminSessionOverride } from "../../shared/auth/session";
import {
  iiOutboxEvents,
  iiParticipants,
  iiRegistrationAnswers,
  iiRegistrationFormFields,
  iiRegistrationFormVersions,
  iiRegistrations,
} from "../../shared/db/schema/ii";
import { resetRateLimitsForTests } from "../../shared/rate-limit";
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
  buildRegistrationEmailContent,
  dispatchPendingOutboxEvents,
  enqueueOutboxEvent,
  processOutboxEventById,
} from "../outbox/service";
import { buildRegistrationSubmissionSchema } from "./schemas";
import {
  getPublicCohortRegistrationForm,
  getRegistrationDetail,
  submitCohortRegistration,
} from "./service";

const COHORT_1_ID = "c1000000-0000-4000-8000-000000000001";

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

function sameOriginRequest(
  url: string,
  method: string,
  body?: unknown,
  origin = "http://localhost:3000",
): Request {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      host: "localhost:3000",
      origin,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Phase 3 — Configurable Cohort Registration & Participant Management", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
    resetRateLimitsForTests();
    setTestAdminSessionOverride(null);
  });

  it("validates every form field type dynamically via buildRegistrationSubmissionSchema", () => {
    const schema = buildRegistrationSubmissionSchema([
      {
        fieldKey: "full_name",
        label: "Full Name",
        fieldType: "text",
        options: [],
        isRequired: true,
        validationRules: { minLength: 2, maxLength: 50 },
      },
      {
        fieldKey: "bio",
        label: "Short Bio",
        fieldType: "textarea",
        options: [],
        isRequired: false,
        validationRules: { maxLength: 200 },
      },
      {
        fieldKey: "email",
        label: "Email",
        fieldType: "email",
        options: [],
        isRequired: true,
      },
      {
        fieldKey: "phone",
        label: "Phone",
        fieldType: "phone",
        options: [],
        isRequired: true,
      },
      {
        fieldKey: "track",
        label: "Track",
        fieldType: "select",
        options: ["Design", "Engineering"],
        isRequired: true,
      },
      {
        fieldKey: "interests",
        label: "Interests",
        fieldType: "multiselect",
        options: ["AI", "Web", "Hardware"],
        isRequired: true,
      },
      {
        fieldKey: "agree_code",
        label: "Code of Conduct",
        fieldType: "checkbox",
        options: [],
        isRequired: true,
      },
      {
        fieldKey: "portfolio",
        label: "Portfolio",
        fieldType: "url",
        options: [],
        isRequired: false,
      },
      {
        fieldKey: "country",
        label: "Country",
        fieldType: "country",
        options: ["Nigeria", "Ghana"],
        isRequired: true,
      },
    ]);

    const invalid = schema.safeParse({
      answers: {
        full_name: "A",
        email: "bad-email",
        phone: "123",
        track: "UnknownOption",
        interests: [],
        agree_code: false,
        portfolio: "javascript:alert(1)",
        country: "Mars",
      },
      consentAccepted: false,
    });
    expect(invalid.success).toBe(false);

    const valid = schema.safeParse({
      answers: {
        full_name: "Ada Lovelace",
        bio: "Exploring computing engines.",
        email: "ada@example.com",
        phone: "+234 801 234 5678",
        track: "Engineering",
        interests: ["AI", "Web"],
        agree_code: true,
        portfolio: "https://ada.dev",
        country: "Nigeria",
      },
      consentAccepted: true,
      consentVersion: "2026-01",
    });
    expect(valid.success).toBe(true);
  });

  it("enforces cohort lifecycle and registration windows on submission", async () => {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(c => c.id === COHORT_1_ID)!;
    const cfg = store.cohortConfigurations.find(c => c.cohortId === COHORT_1_ID)!;
    cfg.registrationMode = "automatic";

    // Window in the future
    cohort.registrationOpensAt = new Date(Date.now() + 86_400_000);
    await expect(
      submitCohortRegistration({
        slug: "1.0",
        payload: {
          answers: {
            full_name: "Early Bird",
            email: "early@example.com",
            phone: "+234 801 000 1111",
            location: "Nigeria",
            experience_level: "Beginner / Career Explorer",
          },
          consentAccepted: true,
        },
      }),
    ).rejects.toThrow(/not opened/i);

    // Completed cohort blocks registration
    cohort.registrationOpensAt = null;
    cohort.status = "completed";
    await expect(
      submitCohortRegistration({
        slug: "1.0",
        payload: {
          answers: {
            full_name: "Late Bird",
            email: "late@example.com",
            phone: "+234 801 000 1111",
            location: "Nigeria",
            experience_level: "Beginner / Career Explorer",
          },
          consentAccepted: true,
        },
      }),
    ).rejects.toThrow(/completed/i);
  });

  it("handles automatic acceptance vs manual review, community link gating, duplicate guard, and re-registration after withdrawal", async () => {
    const store = getIiMemoryStore();
    const cfg = store.cohortConfigurations.find(c => c.cohortId === COHORT_1_ID)!;
    cfg.officialGroupLink = "https://chat.whatsapp.com/ii-cohort-1";
    cfg.officialChannelLink = "https://whatsapp.com/channel/ii-1";
    cfg.registrationMode = "automatic";

    const autoRes = await publicRegisterPost(
      new Request("http://localhost:3000/api/cohorts/1.0/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          answers: {
            full_name: "Grace Hopper",
            email: "Grace@Example.com",
            phone: "+234 801 111 2222",
            location: "Nigeria",
            school_or_organisation: "Vassar College",
            experience_level: "Working Professional",
            learning_goals: "Build compilers",
          },
          consentAccepted: true,
          consentVersion: "2026-01",
        }),
      }),
      { params: Promise.resolve({ slug: "1.0" }) },
    );

    expect(autoRes.status).toBe(201);
    const autoBody = await autoRes.json();
    expect(autoBody.registration.status).toBe("accepted");
    expect(autoBody.registration.registrationReference).toMatch(/^II-REG-[A-Z0-9]{6}$/);
    expect(autoBody.registration.officialGroupLink).toBe(
      "https://chat.whatsapp.com/ii-cohort-1",
    );
    expect(store.outboxEvents[0]?.eventType).toBe("registration.accepted");

    // Duplicate email in same cohort rejected safely
    const dupRes = await publicRegisterPost(
      new Request("http://localhost:3000/api/cohorts/1.0/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          answers: {
            full_name: "Grace Duplicate",
            email: "grace@example.com",
            phone: "+234 801 111 2222",
            location: "Nigeria",
            experience_level: "Working Professional",
          },
          consentAccepted: true,
        }),
      }),
      { params: Promise.resolve({ slug: "1.0" }) },
    );
    expect(dupRes.status).toBe(409);

    // Second cohort with MANUAL review mode: same participant can register across cohorts,
    // and links are withheld until accepted!
    const actor = makeActor();
    setTestAdminSessionOverride(() => actor);
    const cohort2 = await createCohort({
      actor,
      payload: {
        slug: "2.0",
        title: "Ideate & Innovate 2.0",
        status: "upcoming",
        timezone: "Africa/Lagos",
      },
    });
    const cfg2 = store.cohortConfigurations.find(
      c => c.cohortId === cohort2.cohort.id,
    )!;
    cfg2.registrationMode = "manual";
    cfg2.officialGroupLink = "https://chat.whatsapp.com/ii-cohort-2";

    const manualRes = await submitCohortRegistration({
      slug: "2.0",
      payload: {
        answers: {
          full_name: "Grace Hopper",
          email: "grace@example.com",
          phone: "+234 801 111 2222",
          location: "Nigeria",
          experience_level: "Working Professional",
        },
        consentAccepted: true,
      },
    });
    expect(manualRes.status).toBe("pending");
    expect(manualRes.officialGroupLink).toBeNull();

    // Mark registration 1 withdrawn via admin review; verify row preserved AND re-registration works
    const withdrawRes = await adminRegsPatch(
      sameOriginRequest("http://localhost:3000/api/admin/registrations", "PATCH", {
        registrationId: autoBody.registration.registrationId,
        status: "withdrawn",
        reviewNote: "Requested withdrawal",
      }),
    );
    expect(withdrawRes.status).toBe(200);
    const withdrawnRow = store.registrations.find(
      r => r.id === autoBody.registration.registrationId,
    );
    expect(withdrawnRow?.status).toBe("withdrawn");

    const reReg = await submitCohortRegistration({
      slug: "1.0",
      payload: {
        answers: {
          full_name: "Grace Hopper",
          email: "grace@example.com",
          phone: "+234 801 111 2222",
          location: "Nigeria",
          experience_level: "Working Professional",
        },
        consentAccepted: true,
      },
    });
    expect(reReg.status).toBe("accepted");
    expect(reReg.registrationId).not.toBe(autoBody.registration.registrationId);
  });

  it("enforces immutable form versioning when published version already has submissions", async () => {
    const actor = makeActor();
    setTestAdminSessionOverride(() => actor);

    // Submit once against v1
    const reg = await submitCohortRegistration({
      slug: "1.0",
      payload: {
        answers: {
          full_name: "Alan Turing",
          email: "alan@example.com",
          phone: "+44 7700 900077",
          location: "United Kingdom",
          experience_level: "Working Professional",
        },
        consentAccepted: true,
      },
    });

    const initialForm = await getPublicCohortRegistrationForm("1.0");
    expect(initialForm?.formVersion.versionNumber).toBe(1);
    const v1Id = initialForm!.formVersion.id;

    // Publish an updated form adding a custom field via Admin API
    const builderRes = await formBuilderPost(
      sameOriginRequest(
        `http://localhost:3000/api/admin/cohorts/${COHORT_1_ID}/registration-form`,
        "POST",
        {
          registrationMode: "manual",
          publish: true,
          fields: [
            {
              fieldKey: "full_name",
              label: "Legal Full Name",
              fieldType: "text",
              isRequired: true,
            },
            {
              fieldKey: "email",
              label: "Email Address",
              fieldType: "email",
              isRequired: true,
            },
            {
              fieldKey: "github_url",
              label: "GitHub Profile",
              fieldType: "url",
              isRequired: true,
            },
          ],
        },
      ),
      { params: Promise.resolve({ cohortId: COHORT_1_ID }) },
    );

    expect(builderRes.status).toBe(200);
    const builderState = await builderRes.json();
    expect(builderState.activePublishedVersion.version.versionNumber).toBe(2);
    expect(builderState.registrationMode).toBe("manual");

    const v1Record = builderState.versions.find(
      (v: any) => v.version.id === v1Id,
    );
    expect(v1Record.version.status).toBe("archived");
    expect(v1Record.submissionCount).toBe(1);

    // Original registration detail still resolves historical v1 field label ("Full Name")
    const detail = await getRegistrationDetail(reg.registrationId);
    expect(detail.formVersion?.versionNumber).toBe(1);
    expect(detail.answers.find(a => a.fieldKey === "full_name")?.label).toBe(
      "Full Name",
    );

    // Public GET form now serves v2 with github_url
    const publicRes = await publicFormGet(
      new Request("http://localhost:3000/api/cohorts/1.0/registration-form"),
      { params: Promise.resolve({ slug: "1.0" }) },
    );
    const publicJson = await publicRes.json();
    expect(publicJson.formVersion.versionNumber).toBe(2);
    expect(publicJson.fields.some((f: any) => f.fieldKey === "github_url")).toBe(
      true,
    );
  });

  it("delivers outbox emails idempotently, retries failures into dead_letter, and escapes HTML in email bodies", async () => {
    const htmlCheck = buildRegistrationEmailContent("registration.accepted", {
      registrationId: "r-1",
      registrationReference: "II-REG-ABC123",
      cohortId: COHORT_1_ID,
      cohortSlug: "1.0",
      cohortTitle: "Cohort <script>alert(1)</script>",
      cohortTimezone: "Africa/Lagos",
      startsAtIso: null,
      participantName: "<img src=x onerror=alert(1)>",
      participantEmail: "safe@example.com",
      status: "accepted",
      officialGroupLink: "https://chat.whatsapp.com/safe",
      officialChannelLink: "javascript:alert(1)",
    });

    expect(htmlCheck.html).not.toContain("<script>");
    expect(htmlCheck.html).not.toContain("javascript:alert(1)");
    expect(htmlCheck.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(htmlCheck.html).toContain("https://chat.whatsapp.com/safe");

    const event = await enqueueOutboxEvent(null, {
      eventType: "registration.accepted",
      idempotencyKey: "test-outbox-retry-1",
      payload: {
        registrationId: "r-1",
        registrationReference: "II-REG-ABC123",
        cohortId: COHORT_1_ID,
        cohortSlug: "1.0",
        cohortTitle: "Ideate & Innovate 1.0",
        cohortTimezone: "Africa/Lagos",
        startsAtIso: null,
        participantName: "Test User",
        participantEmail: "test@example.com",
        status: "accepted",
      },
    });

    // Idempotent duplicate enqueue returns same row
    const duplicateEvent = await enqueueOutboxEvent(null, {
      eventType: "registration.accepted",
      idempotencyKey: "test-outbox-retry-1",
      payload: { participantEmail: "test@example.com" },
    });
    expect(duplicateEvent.id).toBe(event.id);

    // 4 failures keep status as "failed", 5th failure transitions to "dead_letter"
    const failingSender = async () => ({
      ok: false as const,
      error: "SMTP timeout",
    });

    for (let i = 1; i <= 4; i += 1) {
      const res = await processOutboxEventById(event.id, {
        sender: failingSender,
      });
      expect(res?.status).toBe("failed");
      expect(res?.attemptCount).toBe(i);
    }

    const dead = await processOutboxEventById(event.id, {
      sender: failingSender,
    });
    expect(dead?.status).toBe("dead_letter");
    expect(dead?.attemptCount).toBe(5);

    // Second event delivers cleanly via dispatcher
    const successEvent = await enqueueOutboxEvent(null, {
      eventType: "registration.submitted",
      idempotencyKey: "test-outbox-success-1",
      payload: {
        registrationId: "r-2",
        registrationReference: "II-REG-XYZ789",
        cohortId: COHORT_1_ID,
        cohortSlug: "1.0",
        cohortTitle: "Ideate & Innovate 1.0",
        cohortTimezone: "Africa/Lagos",
        startsAtIso: null,
        participantName: "Jane Doe",
        participantEmail: "jane@example.com",
        status: "pending",
      },
    });

    let sentCount = 0;
    const stats = await dispatchPendingOutboxEvents({
      sender: async () => {
        sentCount += 1;
        return { ok: true as const, id: "msg-1" };
      },
    });
    expect(stats.completed).toBeGreaterThanOrEqual(1);
    expect(sentCount).toBe(1);

    // Re-running on completed event does not send again
    await processOutboxEventById(successEvent.id, {
      sender: async () => {
        sentCount += 1;
        return { ok: true as const, id: "msg-2" };
      },
    });
    expect(sentCount).toBe(1);
  });

  it("paginates admin registrations, enforces RBAC, neutralizes CSV formula injection, and records audit logs", async () => {
    await submitCohortRegistration({
      slug: "1.0",
      payload: {
        answers: {
          full_name: "=CMD('calc') Formula Tester",
          email: "formula@example.com",
          phone: "+234 801 999 0000",
          location: "Nigeria",
          school_or_organisation: "+1+1 School",
          experience_level: "Secondary School Student",
          learning_goals: "@admin hello",
        },
        consentAccepted: true,
      },
    });

    // Read-only admin without EXPORT or REVIEW permissions
    const readonlyActor = makeActor({
      permissions: [PERMISSIONS.REGISTRATIONS_READ, PERMISSIONS.COHORTS_READ],
    });
    setTestAdminSessionOverride(() => readonlyActor);

    const listRes = await adminRegsGet(
      new Request("http://localhost:3000/api/admin/registrations?page=1&pageSize=10"),
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.total).toBe(1);
    expect(listJson.rows[0].participant.email).toBe("formula@example.com");

    // Denied export without REGISTRATIONS_EXPORT
    const deniedExport = await adminRegsExportGet(
      new Request("http://localhost:3000/api/admin/registrations/export"),
    );
    expect(deniedExport.status).toBe(403);

    // Denied form save without COHORTS_UPDATE
    const deniedBuilder = await formBuilderPost(
      sameOriginRequest(
        `http://localhost:3000/api/admin/cohorts/${COHORT_1_ID}/registration-form`,
        "POST",
        {
          publish: true,
          fields: [{ fieldKey: "email", label: "Email", fieldType: "email", isRequired: true }],
        },
      ),
      { params: Promise.resolve({ cohortId: COHORT_1_ID }) },
    );
    expect(deniedBuilder.status).toBe(403);

    // Grant export permission and verify CSV formula neutralization + audit log
    const superActor = makeActor();
    setTestAdminSessionOverride(() => superActor);
    const builderGetRes = await formBuilderGet(
      new Request(`http://localhost:3000/api/admin/cohorts/${COHORT_1_ID}/registration-form`),
      { params: Promise.resolve({ cohortId: COHORT_1_ID }) },
    );
    expect(builderGetRes.status).toBe(200);

    const exportRes = await adminRegsExportGet(
      new Request("http://localhost:3000/api/admin/registrations/export"),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");

    const csvText = await exportRes.text();
    expect(csvText).toContain("\"'=CMD('calc') Formula Tester\"");
    expect(csvText).toContain("\"'+1+1 School\"");
    expect(csvText).toContain("\"'@admin hello\"");

    const audits = await listAuditEvents({ action: "registrations.exported" });
    expect(audits.length).toBe(1);
    expect(audits[0].summary).toMatchObject({ exportedCount: 1 });
  });

  it("defines Phase 3 tables in `ii` schema and enables strict RLS + partial unique index in SQL migration", () => {
    const tables = [
      [iiParticipants, "participants"],
      [iiRegistrations, "registrations"],
      [iiRegistrationFormVersions, "registration_form_versions"],
      [iiRegistrationFormFields, "registration_form_fields"],
      [iiRegistrationAnswers, "registration_answers"],
      [iiOutboxEvents, "outbox_events"],
    ] as const;

    for (const [table, expectedName] of tables) {
      const cfg = getTableConfig(table);
      expect(cfg.schema).toBe("ii");
      expect(cfg.name).toBe(expectedName);
    }

    const migrationSql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/0003_phase3_ii_registration_outbox.sql",
      ),
      "utf8",
    );

    expect(migrationSql).toContain("uq_ii_registrations_active_cohort_participant");
    expect(migrationSql).toContain("WHERE status IN ('pending', 'accepted', 'waitlisted')");
    expect(migrationSql).toContain("ALTER TABLE ii.participants ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("ALTER TABLE ii.registrations ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("ALTER TABLE ii.registration_answers ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("ALTER TABLE ii.outbox_events ENABLE ROW LEVEL SECURITY;");
    expect(migrationSql).toContain("ii_public_read_published_form_versions");
    expect(migrationSql).toContain("ii_admin_manage_registrations");
  });
});
