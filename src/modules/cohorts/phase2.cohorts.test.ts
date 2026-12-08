import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GET as cohortsGet,
  PATCH as cohortsPatch,
  POST as cohortsPost,
} from "../../../app/api/admin/cohorts/route";
import {
  DELETE as contentDelete,
  GET as contentGet,
  PATCH as contentPatch,
  POST as contentPost,
} from "../../../app/api/admin/content/route";
import {
  DELETE as peopleDelete,
  GET as peopleGet,
  POST as peoplePost,
} from "../../../app/api/admin/people/route";
import { setTestAdminSessionOverride } from "../../shared/auth/session";
import {
  iiCohortAnnouncements,
  iiCohortConfigurations,
  iiCohortFaqs,
  iiCohortOrganisations,
  iiCohortPeople,
  iiCohorts,
  iiOrganisations,
  iiPeople,
  iiSiteFaqs,
  iiSiteSettings,
} from "../../shared/db/schema/ii";
import { ValidationError } from "../../shared/errors";
import {
  formatInCohortTimezone,
  localDateTimeToUtc,
  utcToLocalDateTimeInput,
} from "../../shared/validation/timezone";
import { resetIiMemoryStoreForTests } from "../administration/memoryStore";
import {
  ROLE_KEYS,
  ROLE_PERMISSION_MAP,
  type AdminSessionContext,
} from "../administration/permissions";
import { listAuditEvents } from "../audit";
import {
  groupCohortOrganisationsWithoutDuplicates,
  groupCohortPeopleWithoutDuplicates,
  resolveCohortPublicActions,
  resolveVisibleCohortSections,
} from "./actions";
import {
  getPublicCohortBySlug,
  listPublicCohorts,
} from "./service";

function makeActor(overrides: Partial<AdminSessionContext> = {}): AdminSessionContext {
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
      { id: "role-super", key: ROLE_KEYS.SUPER_ADMIN, name: "Super Administrator" },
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

describe("Phase 2 — Cohorts, Timezones, Faces of I&I & Content Engine", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
    setTestAdminSessionOverride(null);
  });

  it("converts IANA local datetimes accurately across standard time and DST boundaries", () => {
    // Africa/Lagos is UTC+1 year-round
    const lagosUtc = localDateTimeToUtc("2026-06-15T10:00", "Africa/Lagos");
    expect(lagosUtc.toISOString()).toBe("2026-06-15T09:00:00.000Z");
    expect(utcToLocalDateTimeInput(lagosUtc, "Africa/Lagos")).toBe("2026-06-15T10:00");
    expect(formatInCohortTimezone(lagosUtc, "Africa/Lagos")).toContain("(Africa/Lagos)");

    // America/New_York EDT (UTC-4 in July) vs EST (UTC-5 in January)
    const nySummer = localDateTimeToUtc("2026-07-10T14:30", "America/New_York");
    expect(nySummer.toISOString()).toBe("2026-07-10T18:30:00.000Z");
    const nyWinter = localDateTimeToUtc("2026-01-10T14:30", "America/New_York");
    expect(nyWinter.toISOString()).toBe("2026-01-10T19:30:00.000Z");

    expect(() => localDateTimeToUtc("2026-06-15T10:00", "Mars/Olympus")).toThrow(
      ValidationError,
    );
  });

  it("hides Attendance before cohort start and hides Certificate before release date", () => {
    const startsAt = new Date("2026-08-01T09:00:00.000Z");
    const certificateReleaseAt = new Date("2026-08-20T12:00:00.000Z");

    const cohortBase = {
      status: "upcoming" as const,
      startsAt,
      registrationOpensAt: new Date("2026-07-01T00:00:00.000Z"),
      registrationClosesAt: new Date("2026-07-31T23:59:59.000Z"),
      publishedAt: new Date("2026-06-20T00:00:00.000Z"),
    };

    const configBase = {
      attendanceEnabled: true,
      dpEnabled: true,
      galleryEnabled: true,
      certificateReleaseAt,
      participantServices: {
        registrationEnabled: true,
        registrationLabel: "Register now",
        attendanceVisible: true,
        dpVisible: true,
        certificateVisible: true,
        galleryVisible: true,
      },
    };

    // Before cohort starts -> registration & DP visible, Attendance & Certificate strictly hidden
    const beforeStart = resolveCohortPublicActions(
      cohortBase,
      configBase,
      new Date("2026-07-15T12:00:00.000Z"),
    );
    expect(beforeStart.canRegister).toBe(true);
    expect(beforeStart.showDp).toBe(true);
    expect(beforeStart.showAttendance).toBe(false);
    expect(beforeStart.showCertificate).toBe(false);

    // After cohort start, before certificate release -> Attendance visible, Certificate still hidden
    const duringCohort = resolveCohortPublicActions(
      { ...cohortBase, status: "active" },
      configBase,
      new Date("2026-08-05T12:00:00.000Z"),
    );
    expect(duringCohort.showAttendance).toBe(true);
    expect(duringCohort.showCertificate).toBe(false);

    // After certificate release -> Certificate appears
    const afterRelease = resolveCohortPublicActions(
      { ...cohortBase, status: "completed" },
      configBase,
      new Date("2026-08-21T00:00:00.000Z"),
    );
    expect(afterRelease.canRegister).toBe(false);
    expect(afterRelease.showCertificate).toBe(true);
  });

  it("deduplicates multi-role people & organisations and suppresses empty page sections", async () => {
    const now = new Date();
    const person = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      fullName: "Ada Lovelace",
      normalizedName: "ada lovelace",
      portraitAssetUrl: null,
      portraitAssetId: null,
      roleDesignation: "Lead Mentor",
      bio: "Systems architect.",
      websiteUrl: null,
      socialLinks: [],
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    };

    const groupedPeople = groupCohortPeopleWithoutDuplicates([
      {
        person,
        assignment: {
          id: "1",
          cohortId: "c1",
          personId: person.id,
          category: "speaker",
          roleTitle: "Keynote Speaker",
          sessionTopic: "Creative Systems",
          displayOrder: 2,
          published: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        person,
        assignment: {
          id: "2",
          cohortId: "c1",
          personId: person.id,
          category: "host",
          roleTitle: "Program Host",
          sessionTopic: "",
          displayOrder: 1,
          published: true,
          createdAt: now,
          updatedAt: now,
        },
      },
    ]);

    expect(groupedPeople).toHaveLength(1);
    expect(groupedPeople[0].roles).toHaveLength(2);
    expect(groupedPeople[0].minDisplayOrder).toBe(1);

    const org = {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      officialName: "Aurelith Labs",
      normalizedName: "aurelith labs",
      logoAssetUrl: null,
      logoAssetId: null,
      websiteUrl: null,
      officialSocialLinks: [],
      approvedDescription: "Technical host partner.",
      profileStatus: "published" as const,
      createdAt: now,
      updatedAt: now,
    };
    const groupedOrgs = groupCohortOrganisationsWithoutDuplicates([
      {
        organisation: org,
        assignment: {
          id: "o1",
          cohortId: "c1",
          organisationId: org.id,
          category: "partner",
          roleTitle: "Organiser",
          displayOrder: 1,
          published: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        organisation: org,
        assignment: {
          id: "o2",
          cohortId: "c1",
          organisationId: org.id,
          category: "sponsor",
          roleTitle: "Infrastructure Sponsor",
          displayOrder: 2,
          published: true,
          createdAt: now,
          updatedAt: now,
        },
      },
    ]);
    expect(groupedOrgs).toHaveLength(1);
    expect(groupedOrgs[0].roles).toHaveLength(2);

    const detail = await getPublicCohortBySlug("1.0");
    expect(detail).not.toBeNull();
    // Empty gallery/announcements/partners/people should be pruned automatically on initial 1.0 seed
    expect(detail!.visibleSections).toContain("overview");
    expect(detail!.visibleSections).not.toContain("announcements");
    expect(detail!.visibleSections).not.toContain("gallery");

    const pruned = resolveVisibleCohortSections({
      cohort: detail!.cohort,
      config: detail!.config,
      actions: detail!.actions,
      announcements: [],
      people: groupedPeople,
      organisations: [],
      faqs: [],
      galleryCount: 0,
    });
    expect(pruned).toContain("people");
    expect(pruned).not.toContain("partners");
  });

  it("enforces RBAC, CSRF, draft isolation, and audit logging across Phase 2 routes", async () => {
    // 1. Unauthenticated rejected (401)
    setTestAdminSessionOverride(async () => null);
    expect((await cohortsGet()).status).toBe(401);
    expect((await peopleGet()).status).toBe(401);
    expect((await contentGet()).status).toBe(401);

    // 2. Scoped gallery_manager cannot mutate cohorts or settings (403)
    setTestAdminSessionOverride(async () =>
      makeActor({
        roles: [
          {
            id: "role-gallery",
            key: ROLE_KEYS.GALLERY_MANAGER,
            name: "Gallery Manager",
          },
        ],
        permissions: [...ROLE_PERMISSION_MAP.gallery_manager],
      }),
    );
    const forbiddenCreate = await cohortsPost(
      sameOriginRequest("http://localhost:3000/api/admin/cohorts", "POST", {
        action: "create_cohort",
        payload: { slug: "2.0", title: "Ideate & Innovate 2.0", timezone: "Africa/Lagos" },
      }),
    );
    expect(forbiddenCreate.status).toBe(403);

    const forbiddenSettings = await contentPatch(
      sameOriginRequest("http://localhost:3000/api/admin/content", "PATCH", {
        supportEmail: "help@aurelith.dev",
      }),
    );
    expect(forbiddenSettings.status).toBe(403);

    // 3. Cross-origin CSRF rejected even for super_admin
    setTestAdminSessionOverride(async () => makeActor());
    const csrfReject = await cohortsPost(
      sameOriginRequest(
        "http://localhost:3000/api/admin/cohorts",
        "POST",
        {
          action: "create_cohort",
          payload: { slug: "2.0", title: "Ideate & Innovate 2.0" },
        },
        "https://attacker.example",
      ),
    );
    expect(csrfReject.status).toBe(403);

    // 4. Super Admin creates a DRAFT cohort -> public directory must NOT show draft
    const createRes = await cohortsPost(
      sameOriginRequest("http://localhost:3000/api/admin/cohorts", "POST", {
        action: "create_cohort",
        payload: {
          slug: "2.0",
          title: "Ideate & Innovate 2.0",
          editionLabel: "Edition 2.0",
          summary: "Next youth builder cohort.",
          timezone: "Africa/Lagos",
          status: "draft",
          startsAtLocal: "2026-09-10T10:00",
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const cohort2Id = createdJson.cohort.cohort.id as string;

    expect(await getPublicCohortBySlug("2.0")).toBeNull();
    expect((await listPublicCohorts()).some(c => c.cohort.slug === "2.0")).toBe(false);

    // Publish cohort 2.0 -> now visible publicly
    const publishRes = await cohortsPatch(
      sameOriginRequest("http://localhost:3000/api/admin/cohorts", "PATCH", {
        cohortId: cohort2Id,
        cohortPatch: { status: "upcoming" },
      }),
    );
    expect(publishRes.status).toBe(200);
    expect(await getPublicCohortBySlug("2.0")).not.toBeNull();

    // 5. Save a Person + assign to cohort 2.0, then unassign
    const personRes = await peoplePost(
      sameOriginRequest("http://localhost:3000/api/admin/people", "POST", {
        action: "save_person",
        payload: {
          fullName: "Chidi Nwosu",
          roleDesignation: "Engineering Mentor",
          bio: "Builds distributed tools.",
          isPublished: true,
        },
      }),
    );
    expect(personRes.status).toBe(200);
    const personId = (await personRes.json()).person.id as string;

    const assignRes = await peoplePost(
      sameOriginRequest("http://localhost:3000/api/admin/people", "POST", {
        action: "assign_person",
        payload: {
          cohortId: cohort2Id,
          personId,
          category: "speaker",
          roleTitle: "Guest Speaker",
          sessionTopic: "First Principles Building",
        },
      }),
    );
    expect(assignRes.status).toBe(200);
    const assignmentId = (await assignRes.json()).assignment.id as string;

    const cohortDetailAfterAssign = await getPublicCohortBySlug("2.0");
    expect(cohortDetailAfterAssign!.people).toHaveLength(1);
    expect(cohortDetailAfterAssign!.visibleSections).toContain("people");

    const delAssignRes = await peopleDelete(
      sameOriginRequest("http://localhost:3000/api/admin/people", "DELETE", {
        kind: "person",
        assignmentId,
      }),
    );
    expect(delAssignRes.status).toBe(200);

    // 6. Content & Settings + Site FAQ CRUD
    const settingsRes = await contentPatch(
      sameOriginRequest("http://localhost:3000/api/admin/content", "PATCH", {
        heroHeadline: "Learn. Build. Ship.",
        aurelithWebsiteUrl: "https://aurelith.example.com",
        defaultCurrency: "NGN",
        defaultMinimumContributionKobo: 250000,
      }),
    );
    expect(settingsRes.status).toBe(200);

    const faqRes = await contentPost(
      sameOriginRequest("http://localhost:3000/api/admin/content", "POST", {
        question: "Who is eligible for Cohort 2.0?",
        answer: "Secondary-school students and young creatives.",
        category: "Eligibility",
      }),
    );
    expect(faqRes.status).toBe(200);
    const faqId = (await faqRes.json()).faq.id as string;

    const faqDelRes = await contentDelete(
      sameOriginRequest("http://localhost:3000/api/admin/content", "DELETE", {
        faqId,
      }),
    );
    expect(faqDelRes.status).toBe(200);

    // Audit records recorded across all mutations
    const logs = await listAuditEvents({ limit: 30 });
    const actions = logs.map(l => l.action);
    expect(actions).toContain("cohort.created");
    expect(actions).toContain("cohort.updated");
    expect(actions).toContain("person.created");
    expect(actions).toContain("cohort_person.assigned");
    expect(actions).toContain("site_settings.updated");
    expect(actions).toContain("site_faq.saved");
    expect(actions).toContain("site_faq.deleted");
  });

  it("isolates all 10 Phase 2 Drizzle tables and RLS SQL strictly inside schema ii", () => {
    const phase2Tables = [
      iiCohorts,
      iiCohortConfigurations,
      iiCohortAnnouncements,
      iiCohortFaqs,
      iiPeople,
      iiOrganisations,
      iiCohortPeople,
      iiCohortOrganisations,
      iiSiteSettings,
      iiSiteFaqs,
    ];

    for (const table of phase2Tables) {
      const cfg = getTableConfig(table);
      expect(cfg.schema).toBe("ii");
    }

    const sql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0002_phase2_ii_cohorts_people_content.sql",
      ),
      "utf8",
    );

    expect(sql).toContain("ALTER TABLE ii.cohorts ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE ii.cohort_configurations ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE ii.people ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE ii.organisations ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE ii.site_settings ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE ii.site_faqs ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("status <> 'draft' AND published_at IS NOT NULL");
    expect(sql).not.toMatch(
      /\b(CREATE|ALTER|DROP)\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?public\./i,
    );
  });
});
