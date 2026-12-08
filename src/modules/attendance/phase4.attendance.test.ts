import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GET as adminAttendanceGet,
  PATCH as adminAttendancePatch,
  POST as adminAttendancePost,
} from "../../../app/api/admin/attendance/route";
import { GET as publicAttendanceGet } from "../../../app/api/public/attendance/[slug]/route";
import { POST as publicRequestCodePost } from "../../../app/api/public/attendance/[slug]/request-code/route";
import { POST as publicVerifyPost } from "../../../app/api/public/attendance/[slug]/verify/route";
import { setTestAdminSessionOverride } from "../../shared/auth/session";
import {
  iiAttendanceRecords,
  iiAttendanceSessions,
  iiAttendanceVerificationChallenges,
} from "../../shared/db/schema/ii";
import { ConflictError, RateLimitError, ValidationError } from "../../shared/errors";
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
  calculateParticipantAttendanceEligibility,
  isSessionLiveOpen,
  maskParticipantEmail,
  THANK_YOU_ATTENDANCE_MESSAGE,
} from "./eligibility";
import {
  createAttendanceSession,
  getPublicCohortAttendanceState,
  recordAdminAttendanceOverride,
  requestAttendanceVerificationCode,
  submitAttendanceWithCode,
  updateCohortAttendancePolicy,
} from "./service";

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

function seedCohortAndParticipant(opts?: {
  slug?: string;
  timezone?: string;
  startsAt?: Date;
  attendanceEnabled?: boolean;
  allowSelfCheckIn?: boolean;
}) {
  const store = getIiMemoryStore();
  const cohortId = crypto.randomUUID();
  const slug = opts?.slug ?? `cohort-${cohortId.slice(0, 8)}`;
  const now = new Date();
  const baseDate = new Date("2026-08-14T00:00:00.000Z");
  const startsAt = opts?.startsAt ?? new Date(baseDate.getTime() - 48 * 60 * 60_000);

  store.cohorts.push({
    id: cohortId,
    slug,
    title: "Test Innovation Cohort",
    editionLabel: "Cohort X",
    status: "active",
    summary: "Cohort summary",
    description: "Cohort description",
    objectives: ["Build solutions"],
    audience: ["Builders"],
    eligibility: ["18+"],
    theme: "Impact",
    deliveryMode: "Virtual",
    timezone: opts?.timezone ?? "Africa/Lagos",
    startsAt,
    endsAt: new Date(startsAt.getTime() + 14 * 24 * 60 * 60_000),
    registrationOpensAt: new Date(startsAt.getTime() - 10 * 24 * 60 * 60_000),
    registrationClosesAt: new Date(startsAt.getTime() - 1 * 24 * 60 * 60_000),
    coverImageUrl: null,
    seoTitle: "Test Innovation Cohort",
    seoDescription: "Cohort summary",
    publishedAt: new Date(startsAt.getTime() - 10 * 24 * 60 * 60_000),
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
      attendanceVisible: opts?.attendanceEnabled ?? true,
      dpVisible: false,
      certificateVisible: false,
      galleryVisible: false,
    },
    attendanceEnabled: opts?.attendanceEnabled ?? true,
    dpEnabled: false,
    dpAccessPolicy: "open",
    certificateIssuanceMode: "automatic",
    certificateReleaseAt: null,
    galleryEnabled: false,
    partnershipEnabled: false,
    officialGroupLink: null,
    officialChannelLink: null,
    attendancePolicy: {
      minimumCheckInsRequired: 1,
      allowSelfCheckIn: opts?.allowSelfCheckIn ?? true,
      lateCountsAsPresent: true,
      excusedCountsAsPresent: true,
    },
    certificatePolicy: {
      requireRegistration: true,
      minimumAttendanceCount: 1,
    },
    createdAt: now,
    updatedAt: now,
  });

  const participantId = crypto.randomUUID();
  store.participants.push({
    id: participantId,
    fullName: "Ada Lovelace",
    normalizedName: "ada lovelace",
    email: "ada.lovelace@example.com",
    normalizedEmail: "ada.lovelace@example.com",
    phone: "+2348000000001",
    normalizedPhone: "+2348000000001",
    location: "Lagos, Nigeria",
    createdAt: now,
    updatedAt: now,
  });

  const formVersionId = crypto.randomUUID();
  const acceptedRegId = crypto.randomUUID();
  store.registrations.push({
    id: acceptedRegId,
    cohortId,
    participantId,
    formVersionId,
    registrationReference: "II-TEST-9042",
    status: "accepted",
    reviewedBy: null,
    reviewedAt: now,
    reviewNote: "",
    source: "web",
    consentVersion: "2026-01",
    consentAcceptedAt: now,
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  const pendingParticipantId = crypto.randomUUID();
  store.participants.push({
    id: pendingParticipantId,
    fullName: "Ada Pending",
    normalizedName: "ada pending",
    email: "pending@example.com",
    normalizedEmail: "pending@example.com",
    phone: "+2348000000002",
    normalizedPhone: "+2348000000002",
    location: "Abuja, Nigeria",
    createdAt: now,
    updatedAt: now,
  });

  const pendingRegId = crypto.randomUUID();
  store.registrations.push({
    id: pendingRegId,
    cohortId,
    participantId: pendingParticipantId,
    formVersionId,
    registrationReference: "II-TEST-9043",
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: "",
    source: "web",
    consentVersion: "2026-01",
    consentAcceptedAt: now,
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  return { cohortId, slug, participantId, acceptedRegId, pendingRegId };
}

describe("Phase 4 — Self-Service Attendance Engine & Strict > 60% Eligibility", () => {
  beforeEach(() => {
    process.env.ALLOW_MEMORY_DB = "true";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    resetIiMemoryStoreForTests();
    resetRateLimitsForTests();
    setTestAdminSessionOverride(null);
  });

  it("enforces strict > 60% eligibility without pre-rounding and respects cancelled/non-applicable/late/excused rules", () => {
    const sessions = [
      { id: "s1", status: "closed" as const, isApplicable: true },
      { id: "s2", status: "closed" as const, isApplicable: true },
      { id: "s3", status: "closed" as const, isApplicable: true },
      { id: "s4", status: "closed" as const, isApplicable: true },
      { id: "s5", status: "closed" as const, isApplicable: true },
      // Cancelled and non-applicable sessions MUST NOT inflate denominator
      { id: "s6", status: "cancelled" as const, isApplicable: true },
      { id: "s7", status: "closed" as const, isApplicable: false },
    ];

    // 3 / 5 = exactly 60.00% -> strictly INELIGIBLE
    const exact60 = calculateParticipantAttendanceEligibility({
      sessions,
      records: [
        { sessionId: "s1", attendanceStatus: "present" },
        { sessionId: "s2", attendanceStatus: "late" },
        { sessionId: "s3", attendanceStatus: "excused" },
        { sessionId: "s7", attendanceStatus: "present" }, // non-applicable
      ],
    });
    expect(exact60.attendedCount).toBe(3);
    expect(exact60.totalApplicableSessions).toBe(5);
    expect(exact60.displayPercentage).toBe("60.00%");
    expect(exact60.isEligible).toBe(false);

    // 2 / 3 = 66.67% -> ELIGIBLE
    const twoOfThree = calculateParticipantAttendanceEligibility({
      sessions: sessions.slice(0, 3),
      records: [
        { sessionId: "s1", attendanceStatus: "present" },
        { sessionId: "s2", attendanceStatus: "present" },
      ],
    });
    expect(twoOfThree.displayPercentage).toBe("66.67%");
    expect(twoOfThree.isEligible).toBe(true);

    // 601 / 1000 would be 60.1% -> eligible; 600 / 1000 = 60.00% -> ineligible; 4 / 5 = 80.00%
    // Test lateCountsAsPresent=false & excusedCountsAsPresent=false
    const strictOnlyPresent = calculateParticipantAttendanceEligibility({
      sessions,
      records: [
        { sessionId: "s1", attendanceStatus: "present" },
        { sessionId: "s2", attendanceStatus: "present" },
        { sessionId: "s3", attendanceStatus: "late" },
        { sessionId: "s4", attendanceStatus: "excused" },
      ],
      policy: {
        lateCountsAsPresent: false,
        excusedCountsAsPresent: false,
      },
    });
    expect(strictOnlyPresent.attendedCount).toBe(2);
    expect(strictOnlyPresent.displayPercentage).toBe("40.00%");
    expect(strictOnlyPresent.isEligible).toBe(false);

    // 0 / 0 sessions -> 0.00%, ineligible
    const empty = calculateParticipantAttendanceEligibility({
      sessions: [],
      records: [],
    });
    expect(empty.displayPercentage).toBe("0.00%");
    expect(empty.isEligible).toBe(false);
  });

  it("hides attendance before cohort start time and provides support contact on closed sheets", async () => {
    const futureStart = new Date(Date.now() + 3 * 24 * 60 * 60_000);
    const { slug, cohortId } = seedCohortAndParticipant({
      startsAt: futureStart,
      attendanceEnabled: true,
    });
    const actor = makeActor();
    await createAttendanceSession({
      actor,
      payload: {
        cohortId,
        name: "Future Session",
        sessionDate: "2027-01-10",
        opensAtLocal: "2026-12-01T08:00",
        closesAtLocal: "2027-12-01T23:00",
        status: "open",
      },
    });

    const beforeStart = await getPublicCohortAttendanceState({
      slug,
      searchQuery: "Ada",
      now: new Date(),
    });
    expect(beforeStart).not.toBeNull();
    expect(beforeStart!.attendanceAvailable).toBe(false);
    expect(beforeStart!.openSessions).toHaveLength(0);
    expect(beforeStart!.candidates).toHaveLength(0);
    expect(beforeStart!.support.email).toBeTruthy();

    // Closed sheet after start time when no session is live
    const started = seedCohortAndParticipant({
      startsAt: new Date(Date.now() - 24 * 60 * 60_000),
      attendanceEnabled: true,
    });
    const closedRes = await publicAttendanceGet(
      new Request(`http://localhost:3000/api/public/attendance/${started.slug}?q=Ada`),
      { params: Promise.resolve({ slug: started.slug }) },
    );
    const closedJson = await closedRes.json();
    expect(closedRes.status).toBe(200);
    expect(closedJson.attendanceAvailable).toBe(false);
    expect(closedJson.candidates).toEqual([]);
    expect(closedJson.support.email).toBeTruthy();
  });

  it("handles local IANA timezones & overnight check-in windows accurately", async () => {
    const actor = makeActor();
    const cohortDetail = await createCohort({
      actor,
      payload: {
        slug: "overnight-cohort",
        title: "Overnight Window Cohort",
        editionLabel: "Edition O",
        status: "active",
        timezone: "Africa/Lagos",
        startsAtLocal: "2026-08-01T09:00",
        registrationMode: "manual",
      },
    });

    // Opens 22:00 WAT (21:00Z), closes next day 08:00 WAT (07:00Z)
    const session = await createAttendanceSession({
      actor,
      payload: {
        cohortId: cohortDetail.cohort.id,
        name: "Day 1 Check-in",
        sessionDate: "2026-08-14",
        opensAtLocal: "2026-08-14T22:00",
        closesAtLocal: "2026-08-15T08:00",
        lateCutoffAtLocal: "2026-08-15T01:00",
        status: "scheduled",
        isApplicable: true,
      },
    });

    expect(session.opensAt.toISOString()).toBe("2026-08-14T21:00:00.000Z");
    expect(session.closesAt.toISOString()).toBe("2026-08-15T07:00:00.000Z");

    // 23:30 WAT = 22:30Z -> open!
    expect(isSessionLiveOpen(session, new Date("2026-08-14T22:30:00.000Z"))).toBe(
      true,
    );
    // Next morning 06:59 WAT = 05:59Z -> still open!
    expect(isSessionLiveOpen(session, new Date("2026-08-15T05:59:00.000Z"))).toBe(
      true,
    );
    // Next morning 08:01 WAT = 07:01Z -> closed!
    expect(isSessionLiveOpen(session, new Date("2026-08-15T07:01:00.000Z"))).toBe(
      false,
    );

    await expect(
      createAttendanceSession({
        actor,
        payload: {
          cohortId: cohortDetail.cohort.id,
          name: "Invalid Window",
          sessionDate: "2026-08-15",
          opensAtLocal: "2026-08-15T18:00",
          closesAtLocal: "2026-08-15T17:00",
        },
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("enforces minimal-PII candidate search, OTP HMAC security, lockouts, single-use & duplicate check-in rejection", async () => {
    const actor = makeActor();
    const { cohortId, slug, acceptedRegId, pendingRegId } =
      seedCohortAndParticipant();

    const now = new Date("2026-08-14T21:30:00.000Z");
    const session = await createAttendanceSession({
      actor,
      payload: {
        cohortId,
        name: "Session 1",
        sessionDate: "2026-08-14",
        opensAtLocal: "2026-08-14T20:00", // 19:00Z
        closesAtLocal: "2026-08-15T02:00", // 01:00Z
        lateCutoffAtLocal: "2026-08-14T23:00", // 22:00Z
        status: "open",
      },
    });

    // 1. Minimal PII search only returns accepted registrations & masked email
    const state = await getPublicCohortAttendanceState({
      slug,
      sessionId: session.id,
      searchQuery: "Ada",
      now,
    });
    expect(state!.attendanceAvailable).toBe(true);
    expect(state!.candidates).toHaveLength(1);
    const candidate = state!.candidates[0];
    expect(candidate.registrationId).toBe(acceptedRegId);
    expect(candidate.maskedEmail).toBe(
      maskParticipantEmail("ada.lovelace@example.com"),
    );
    expect(candidate.maskedEmail).toBe("a***@example.com");
    expect(candidate.referenceSuffix).toBe("9042");
    expect(JSON.stringify(candidate)).not.toContain("ada.lovelace@example.com");
    expect(JSON.stringify(candidate)).not.toContain("+2348000000001");
    expect(JSON.stringify(candidate)).not.toContain(pendingRegId);

    // 2. Request OTP & capture code from injected email sender
    const sentCodes: string[] = [];
    const req1 = await requestAttendanceVerificationCode({
      slug,
      payload: { sessionId: session.id, registrationId: acceptedRegId },
      ipHash: "ip-hash-1",
      now,
      emailSender: async msg => {
        const match = /(\d{6})/.exec(msg.body);
        if (match) sentCodes.push(match[1]);
        return { ok: true, id: "msg-1" };
      },
    });
    expect(sentCodes).toHaveLength(1);
    const code1 = sentCodes[0];

    // Stored challenge MUST NOT hold plaintext OTP
    const storedChallenge =
      getIiMemoryStore().attendanceVerificationChallenges.find(
        c => c.id === req1.challengeId,
      );
    expect(storedChallenge).toBeDefined();
    expect(storedChallenge!.codeHash).not.toBe(code1);
    expect(storedChallenge!.codeHash).toHaveLength(64);

    // 3. Cooldown enforcement (within 30 seconds)
    await expect(
      requestAttendanceVerificationCode({
        slug,
        payload: { sessionId: session.id, registrationId: acceptedRegId },
        ipHash: "ip-hash-1",
        now: new Date(now.getTime() + 10_000),
      }),
    ).rejects.toThrow(RateLimitError);

    // 4. Wrong OTP increments attempt count & locks at 5 attempts
    for (let i = 0; i < 4; i += 1) {
      await expect(
        submitAttendanceWithCode({
          slug,
          payload: {
            sessionId: session.id,
            registrationId: acceptedRegId,
            code: "000000",
          },
          ipHash: "ip-hash-1",
          now: new Date(now.getTime() + 15_000 + i * 1000),
        }),
      ).rejects.toThrow(ValidationError);
      expect(storedChallenge!.attemptCount).toBe(i + 1);
    }

    // 5th bad attempt locks challenge (usedAt stamped)
    await expect(
      submitAttendanceWithCode({
        slug,
        payload: {
          sessionId: session.id,
          registrationId: acceptedRegId,
          code: "000000",
        },
        ipHash: "ip-hash-1",
        now: new Date(now.getTime() + 20_000),
      }),
    ).rejects.toThrow(ValidationError);
    expect(storedChallenge!.attemptCount).toBe(5);
    expect(storedChallenge!.usedAt).not.toBeNull();

    // 5. Request fresh OTP after 30s cooldown & test expiry first
    const t2 = new Date(now.getTime() + 35_000);
    await requestAttendanceVerificationCode({
      slug,
      payload: { sessionId: session.id, registrationId: acceptedRegId },
      ipHash: "ip-hash-1",
      now: t2,
      emailSender: async msg => {
        const match = /(\d{6})/.exec(msg.body);
        if (match) sentCodes.push(match[1]);
        return { ok: true, id: "msg-2" };
      },
    });
    const code2 = sentCodes[1];

    // Expired > 10 min later
    await expect(
      submitAttendanceWithCode({
        slug,
        payload: {
          sessionId: session.id,
          registrationId: acceptedRegId,
          code: code2,
        },
        ipHash: "ip-hash-1",
        now: new Date(t2.getTime() + 11 * 60_000),
      }),
    ).rejects.toThrow(ValidationError);

    // 6. Valid code inside window & before lateCutoffAt succeeds with exact required copy
    const result = await submitAttendanceWithCode({
      slug,
      payload: {
        sessionId: session.id,
        registrationId: acceptedRegId,
        code: code2,
      },
      ipHash: "ip-hash-1",
      now: new Date(t2.getTime() + 5_000),
    });
    expect(result.attendanceStatus).toBe("present");
    expect(result.message).toBe(THANK_YOU_ATTENDANCE_MESSAGE);

    // 7. Replaying same code or double check-in throws ConflictError
    await expect(
      submitAttendanceWithCode({
        slug,
        payload: {
          sessionId: session.id,
          registrationId: acceptedRegId,
          code: code2,
        },
        ipHash: "ip-hash-1",
        now: new Date(t2.getTime() + 6_000),
      }),
    ).rejects.toThrow(ConflictError);
  });

  it("executes public API endpoints and enforces admin RBAC + mandatory audited override reasons", async () => {
    const { cohortId, slug, acceptedRegId } = seedCohortAndParticipant();
    const superActor = makeActor();

    // Create a live session open RIGHT NOW
    const now = new Date();
    const opens = new Date(now.getTime() - 30 * 60_000);
    const closes = new Date(now.getTime() + 90 * 60_000);
    const session: any = {
      id: crypto.randomUUID(),
      cohortId,
      name: "Live HTTP Session",
      sessionDate: now.toISOString().slice(0, 10),
      opensAt: opens,
      closesAt: closes,
      lateCutoffAt: null,
      status: "open",
      isApplicable: true,
      displayOrder: 0,
      createdBy: superActor.profileId,
      createdAt: now,
      updatedAt: now,
    };
    getIiMemoryStore().attendanceSessions.push(session);

    // Public GET search
    const searchRes = await publicAttendanceGet(
      new Request(`http://localhost:3000/api/public/attendance/${slug}?q=Lovelace`),
      { params: Promise.resolve({ slug }) },
    );
    const searchJson = await searchRes.json();
    expect(searchRes.status).toBe(200);
    expect(searchJson.attendanceAvailable).toBe(true);
    expect(searchJson.candidates).toHaveLength(1);

    // Public POST request-code & bad code verify
    const reqRes = await publicRequestCodePost(
      sameOriginRequest(
        `http://localhost:3000/api/public/attendance/${slug}/request-code`,
        "POST",
        { sessionId: session.id, registrationId: acceptedRegId },
      ),
      { params: Promise.resolve({ slug }) },
    );
    expect(reqRes.status).toBe(201);

    const badVerifyRes = await publicVerifyPost(
      sameOriginRequest(
        `http://localhost:3000/api/public/attendance/${slug}/verify`,
        "POST",
        { sessionId: session.id, registrationId: acceptedRegId, code: "999999" },
      ),
      { params: Promise.resolve({ slug }) },
    );
    expect(badVerifyRes.status).toBe(400);

    // Admin RBAC enforcement
    const readOnlyActor = makeActor({
      permissions: [PERMISSIONS.ATTENDANCE_READ],
    });
    setTestAdminSessionOverride(() => readOnlyActor);

    const monitorRes = await adminAttendanceGet(
      new Request(`http://localhost:3000/api/admin/attendance?cohortId=${cohortId}`),
    );
    expect(monitorRes.status).toBe(200);

    // Read-only cannot create session
    const deniedManageRes = await adminAttendancePost(
      sameOriginRequest("http://localhost:3000/api/admin/attendance", "POST", {
        action: "update_policy",
        payload: {
          cohortId,
          attendanceEnabled: false,
          allowSelfCheckIn: true,
          lateCountsAsPresent: true,
          excusedCountsAsPresent: true,
          minimumCheckInsRequired: 1,
        },
      }),
    );
    expect(deniedManageRes.status).toBe(403);

    // Manage-only cannot override
    const manageOnlyActor = makeActor({
      permissions: [PERMISSIONS.ATTENDANCE_READ, PERMISSIONS.ATTENDANCE_MANAGE],
    });
    setTestAdminSessionOverride(() => manageOnlyActor);
    const deniedOverrideRes = await adminAttendancePatch(
      sameOriginRequest("http://localhost:3000/api/admin/attendance", "PATCH", {
        cohortId,
        sessionId: session.id,
        registrationId: acceptedRegId,
        attendanceStatus: "excused",
        overrideReason: "Verified offline",
      }),
    );
    expect(deniedOverrideRes.status).toBe(403);

    // Full attendance manager MUST provide valid overrideReason
    setTestAdminSessionOverride(() => superActor);
    const missingReasonRes = await adminAttendancePatch(
      sameOriginRequest("http://localhost:3000/api/admin/attendance", "PATCH", {
        cohortId,
        sessionId: session.id,
        registrationId: acceptedRegId,
        attendanceStatus: "excused",
        overrideReason: "no",
      }),
    );
    expect(missingReasonRes.status).toBe(400);

    const validOverrideRes = await adminAttendancePatch(
      sameOriginRequest("http://localhost:3000/api/admin/attendance", "PATCH", {
        cohortId,
        sessionId: session.id,
        registrationId: acceptedRegId,
        attendanceStatus: "excused",
        overrideReason: "Participant attended via approved partner campus",
      }),
    );
    expect(validOverrideRes.status).toBe(200);
    const overrideJson = await validOverrideRes.json();
    expect(overrideJson.record.verificationMethod).toBe("admin_override");
    expect(overrideJson.record.attendanceStatus).toBe("excused");

    const audit = await listAuditEvents({ limit: 10 });
    expect(
      audit.some(
        ev =>
          ev.action === "attendance.overridden" &&
          ev.entityId === overrideJson.record.id,
      ),
    ).toBe(true);

    // Direct policy update helper check
    const policyRes = await updateCohortAttendancePolicy({
      actor: superActor,
      payload: {
        cohortId,
        attendanceEnabled: true,
        allowSelfCheckIn: false,
        lateCountsAsPresent: false,
        excusedCountsAsPresent: true,
        minimumCheckInsRequired: 2,
      },
    });
    expect(policyRes.policy.allowSelfCheckIn).toBe(false);
    expect(policyRes.policy.lateCountsAsPresent).toBe(false);

    // Direct override helper re-updates same unique record
    const reOverride = await recordAdminAttendanceOverride({
      actor: superActor,
      payload: {
        cohortId,
        sessionId: session.id,
        registrationId: acceptedRegId,
        attendanceStatus: "present",
        overrideReason: "Upgraded to present after video log check",
      },
    });
    expect(reOverride.attendanceStatus).toBe("present");
  });

  it("isolates all Phase 4 Drizzle tables inside PG schema 'ii' and enforces RLS + uniqueness in 0004 migration", () => {
    expect(getTableConfig(iiAttendanceSessions).schema).toBe("ii");
    expect(getTableConfig(iiAttendanceRecords).schema).toBe("ii");
    expect(getTableConfig(iiAttendanceVerificationChallenges).schema).toBe(
      "ii",
    );

    const sqlPath = path.join(
      process.cwd(),
      "supabase",
      "migrations",
      "0004_phase4_ii_attendance.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS ii.attendance_sessions");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS ii.attendance_records");
    expect(sql).toContain(
      "CREATE TABLE IF NOT EXISTS ii.attendance_verification_challenges",
    );
    expect(sql).toContain("uq_ii_attendance_records_session_reg");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("attendance.override");
  });
});
