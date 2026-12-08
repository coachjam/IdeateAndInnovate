import crypto from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getCanonicalEnv } from "../../shared/config/env";
import { getIiDb, withTransaction } from "../../shared/db";
import {
  iiAttendanceRecords,
  iiAttendanceSessions,
  iiAttendanceVerificationChallenges,
  iiCohortConfigurations,
  iiCohorts,
  iiParticipants,
  iiRegistrations,
  type AttendanceRecordStatus,
  type CohortAttendancePolicy,
  type IiAttendanceRecord,
  type IiAttendanceSession,
  type IiAttendanceVerificationChallenge,
  type IiCohort,
  type IiCohortConfiguration,
} from "../../shared/db/schema/ii";
import {
  ConflictError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from "../../shared/errors";
import { logStructuredEvent } from "../../shared/logging";
import { checkRateLimit } from "../../shared/rate-limit";
import {
  formatInCohortTimezone,
  localDateTimeToUtc,
} from "../../shared/validation/timezone";
import { sendConfiguredEmail } from "../../../server/mailer";
import { DEFAULT_HTML, escapeHtml } from "../../../server/email";
import type { AdminSessionContext } from "../administration/permissions";
import { getIiMemoryStore } from "../administration/memoryStore";
import { recordAuditEvent } from "../audit";
import { resolveCohortPublicActions } from "../cohorts/actions";
import { getSiteSettings } from "../content/service";
import {
  calculateParticipantAttendanceEligibility,
  isSessionLiveOpen,
  maskParticipantEmail,
  THANK_YOU_ATTENDANCE_MESSAGE,
  type AttendanceEligibilitySummary,
} from "./eligibility";
import {
  adminAttendanceOverrideSchema,
  createAttendanceSessionSchema,
  requestAttendanceOtpSchema,
  updateAttendancePolicySchema,
  updateAttendanceSessionSchema,
  verifyAttendanceOtpSchema,
} from "./schemas";

const OTP_TTL_MS = 10 * 60_000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 30_000; // 30 seconds
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_RESENDS_PER_SESSION = 5;

const processFallbackSecret = crypto.randomBytes(32).toString("hex");

function getOtpHmacSecret(): string {
  const env = getCanonicalEnv();
  return env.jwtSecret || processFallbackSecret;
}

export function hashOtpCode(code: string, challengeId: string): string {
  return crypto
    .createHmac("sha256", getOtpHmacSecret())
    .update(`${challengeId}:${code.trim()}`)
    .digest("hex");
}

export type PublicAttendanceCandidate = {
  registrationId: string;
  displayName: string;
  maskedEmail: string;
  referenceSuffix: string;
  alreadyMarked: boolean;
};

export type PublicCohortAttendanceState = {
  cohort: {
    id: string;
    slug: string;
    title: string;
    editionLabel: string;
    timezone: string;
    status: IiCohort["status"];
    startsAt: string | null;
  };
  attendanceAvailable: boolean;
  unavailableReason: string | null;
  openSessions: Array<{
    id: string;
    name: string;
    sessionDate: string;
    opensAt: string;
    closesAt: string;
    lateCutoffAt: string | null;
    displayWindow: string;
  }>;
  support: {
    email: string;
    whatsapp: string;
  };
  candidates: PublicAttendanceCandidate[];
};

export type OtpEmailSenderFn = (input: {
  recipient: string;
  subject: string;
  body: string;
  html: string;
  idempotencyKey: string;
}) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;

const defaultOtpMailer: OtpEmailSenderFn = async input =>
  sendConfiguredEmail({
    category: "ATTENDANCE_OTP",
    idempotencyKey: input.idempotencyKey,
    recipient: input.recipient,
    subject: input.subject,
    body: input.body,
    html: input.html,
  });

async function loadPublishedCohortAndConfig(slug: string): Promise<{
  cohort: IiCohort;
  config: IiCohortConfiguration | null;
} | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohort = store.cohorts.find(
      c =>
        c.slug.toLowerCase() === cleanSlug &&
        c.status !== "draft" &&
        c.publishedAt !== null,
    );
    if (!cohort) return null;
    const config =
      store.cohortConfigurations.find(cfg => cfg.cohortId === cohort.id) ?? null;
    return { cohort, config };
  }

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.slug, cleanSlug))
    .limit(1);
  if (!cohort || cohort.status === "draft" || cohort.publishedAt === null) {
    return null;
  }

  const [config] = await db
    .select()
    .from(iiCohortConfigurations)
    .where(eq(iiCohortConfigurations.cohortId, cohort.id))
    .limit(1);

  return { cohort, config: config ?? null };
}

export async function getPublicCohortAttendanceState(input: {
  slug: string;
  sessionId?: string;
  searchQuery?: string;
  now?: Date;
}): Promise<PublicCohortAttendanceState | null> {
  const loaded = await loadPublishedCohortAndConfig(input.slug);
  if (!loaded) return null;

  const { cohort, config } = loaded;
  const now = input.now ?? new Date();
  const actions = resolveCohortPublicActions(cohort, config, now);
  const allowSelfCheckIn = config?.attendancePolicy?.allowSelfCheckIn ?? true;
  const siteSettings = await getSiteSettings();

  let sessions: IiAttendanceSession[] = [];
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    sessions = store.attendanceSessions
      .filter(s => s.cohortId === cohort.id)
      .sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime());
  } else {
    sessions = await db
      .select()
      .from(iiAttendanceSessions)
      .where(eq(iiAttendanceSessions.cohortId, cohort.id))
      .orderBy(asc(iiAttendanceSessions.opensAt));
  }

  const openSessions =
    actions.showAttendance && allowSelfCheckIn
      ? sessions.filter(s => isSessionLiveOpen(s, now))
      : [];

  let unavailableReason: string | null = null;
  if (!actions.showAttendance) {
    unavailableReason =
      cohort.startsAt && now.getTime() < new Date(cohort.startsAt).getTime()
        ? "Attendance opens once this cohort has started."
        : "Attendance is not currently enabled for this cohort.";
  } else if (!allowSelfCheckIn) {
    unavailableReason =
      "Self-service check-in is disabled for this cohort. Please contact the organisers.";
  } else if (openSessions.length === 0) {
    unavailableReason = "The attendance sheet is currently closed.";
  }

  const candidates: PublicAttendanceCandidate[] = [];
  const cleanSearch = (input.searchQuery ?? "").trim().toLowerCase();
  const targetSession =
    openSessions.find(s => s.id === input.sessionId) ?? openSessions[0];

  if (targetSession && cleanSearch.length >= 2) {
    if (!db) {
      const store = getIiMemoryStore();
      const markedRegIds = new Set(
        store.attendanceRecords
          .filter(r => r.sessionId === targetSession.id)
          .map(r => r.registrationId),
      );
      const participantMap = new Map(store.participants.map(p => [p.id, p]));

      for (const reg of store.registrations) {
        if (reg.cohortId !== cohort.id || reg.status !== "accepted") continue;
        const participant = participantMap.get(reg.participantId);
        if (!participant) continue;
        const nameMatches = participant.normalizedName.includes(cleanSearch);
        const refMatches = reg.registrationReference
          .toLowerCase()
          .includes(cleanSearch);
        if (!nameMatches && !refMatches) continue;

        candidates.push({
          registrationId: reg.id,
          displayName: participant.fullName,
          maskedEmail: maskParticipantEmail(participant.email),
          referenceSuffix: reg.registrationReference.slice(-4),
          alreadyMarked: markedRegIds.has(reg.id),
        });
        if (candidates.length >= 12) break;
      }
    } else {
      const acceptedRows = await db
        .select({
          registrationId: iiRegistrations.id,
          registrationReference: iiRegistrations.registrationReference,
          fullName: iiParticipants.fullName,
          normalizedName: iiParticipants.normalizedName,
          email: iiParticipants.email,
        })
        .from(iiRegistrations)
        .innerJoin(
          iiParticipants,
          eq(iiRegistrations.participantId, iiParticipants.id),
        )
        .where(
          and(
            eq(iiRegistrations.cohortId, cohort.id),
            eq(iiRegistrations.status, "accepted"),
          ),
        );

      const sessionRecords = await db
        .select({ registrationId: iiAttendanceRecords.registrationId })
        .from(iiAttendanceRecords)
        .where(eq(iiAttendanceRecords.sessionId, targetSession.id));
      const markedRegIds = new Set(sessionRecords.map(r => r.registrationId));

      for (const row of acceptedRows) {
        const nameMatches = row.normalizedName.includes(cleanSearch);
        const refMatches = row.registrationReference
          .toLowerCase()
          .includes(cleanSearch);
        if (!nameMatches && !refMatches) continue;
        candidates.push({
          registrationId: row.registrationId,
          displayName: row.fullName,
          maskedEmail: maskParticipantEmail(row.email),
          referenceSuffix: row.registrationReference.slice(-4),
          alreadyMarked: markedRegIds.has(row.registrationId),
        });
        if (candidates.length >= 12) break;
      }
    }
  }

  return {
    cohort: {
      id: cohort.id,
      slug: cohort.slug,
      title: cohort.title,
      editionLabel: cohort.editionLabel,
      timezone: cohort.timezone,
      status: cohort.status,
      startsAt: cohort.startsAt ? cohort.startsAt.toISOString() : null,
    },
    attendanceAvailable: openSessions.length > 0,
    unavailableReason,
    openSessions: openSessions.map(s => ({
      id: s.id,
      name: s.name,
      sessionDate: String(s.sessionDate),
      opensAt: s.opensAt.toISOString(),
      closesAt: s.closesAt.toISOString(),
      lateCutoffAt: s.lateCutoffAt ? s.lateCutoffAt.toISOString() : null,
      displayWindow: `${formatInCohortTimezone(s.opensAt, cohort.timezone)} — ${formatInCohortTimezone(s.closesAt, cohort.timezone)}`,
    })),
    support: {
      email: siteSettings.supportEmail || "",
      whatsapp: siteSettings.supportWhatsapp || "",
    },
    candidates,
  };
}

export async function requestAttendanceVerificationCode(input: {
  slug: string;
  payload: unknown;
  ipHash?: string | null;
  now?: Date;
  emailSender?: OtpEmailSenderFn;
}): Promise<{
  challengeId: string;
  maskedEmail: string;
  expiresAt: string;
  resendCooldownSeconds: number;
}> {
  const parsed = requestAttendanceOtpSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance request.",
    );
  }

  const now = input.now ?? new Date();
  const loaded = await loadPublishedCohortAndConfig(input.slug);
  if (!loaded) throw new NotFoundError("Cohort not found.");
  const { cohort, config } = loaded;

  const actions = resolveCohortPublicActions(cohort, config, now);
  if (
    !actions.showAttendance ||
    !(config?.attendancePolicy?.allowSelfCheckIn ?? true)
  ) {
    throw new ValidationError(
      "Self-service attendance is not currently active for this cohort.",
    );
  }

  const { sessionId, registrationId } = parsed.data;

  const ipLimit = checkRateLimit(
    `attendance-otp:ip:${input.ipHash || "anon"}`,
    { limit: 20, windowMs: 60_000, now: now.getTime() },
  );
  if (!ipLimit.allowed) {
    throw new RateLimitError(
      "Too many verification requests. Please wait a minute and try again.",
    );
  }

  const db = await getIiDb();
  let session: IiAttendanceSession | undefined;
  let participantEmail = "";
  let participantName = "";
  let resendCount = 0;

  if (!db) {
    const store = getIiMemoryStore();
    session = store.attendanceSessions.find(
      s => s.id === sessionId && s.cohortId === cohort.id,
    );
    if (!session || !isSessionLiveOpen(session, now)) {
      throw new ValidationError("This attendance session is currently closed.");
    }

    const reg = store.registrations.find(
      r =>
        r.id === registrationId &&
        r.cohortId === cohort.id &&
        r.status === "accepted",
    );
    if (!reg) {
      throw new NotFoundError(
        "Accepted registration not found for this cohort.",
      );
    }

    const existingRecord = store.attendanceRecords.find(
      r => r.sessionId === sessionId && r.registrationId === registrationId,
    );
    if (existingRecord) {
      throw new ConflictError(
        "Your attendance for this session has already been recorded.",
      );
    }

    const participant = store.participants.find(
      p => p.id === reg.participantId,
    );
    if (!participant) throw new NotFoundError("Participant profile missing.");
    participantEmail = participant.email;
    participantName = participant.fullName;

    const priorChallenges = store.attendanceVerificationChallenges
      .filter(
        c => c.sessionId === sessionId && c.registrationId === registrationId,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const latest = priorChallenges[0];
    if (
      latest &&
      !latest.usedAt &&
      now.getTime() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      throw new RateLimitError(
        "Please wait 30 seconds before requesting another verification code.",
      );
    }
    if (priorChallenges.length >= OTP_MAX_RESENDS_PER_SESSION) {
      throw new RateLimitError(
        "Maximum verification code requests reached for this session. Contact support if you need assistance.",
      );
    }
    resendCount = priorChallenges.length;
  } else {
    const [sessionRow] = await db
      .select()
      .from(iiAttendanceSessions)
      .where(
        and(
          eq(iiAttendanceSessions.id, sessionId),
          eq(iiAttendanceSessions.cohortId, cohort.id),
        ),
      )
      .limit(1);
    session = sessionRow;
    if (!session || !isSessionLiveOpen(session, now)) {
      throw new ValidationError("This attendance session is currently closed.");
    }

    const [regRow] = await db
      .select({
        id: iiRegistrations.id,
        email: iiParticipants.email,
        fullName: iiParticipants.fullName,
      })
      .from(iiRegistrations)
      .innerJoin(
        iiParticipants,
        eq(iiRegistrations.participantId, iiParticipants.id),
      )
      .where(
        and(
          eq(iiRegistrations.id, registrationId),
          eq(iiRegistrations.cohortId, cohort.id),
          eq(iiRegistrations.status, "accepted"),
        ),
      )
      .limit(1);

    if (!regRow) {
      throw new NotFoundError(
        "Accepted registration not found for this cohort.",
      );
    }
    participantEmail = regRow.email;
    participantName = regRow.fullName;

    const [alreadyMarked] = await db
      .select({ id: iiAttendanceRecords.id })
      .from(iiAttendanceRecords)
      .where(
        and(
          eq(iiAttendanceRecords.sessionId, sessionId),
          eq(iiAttendanceRecords.registrationId, registrationId),
        ),
      )
      .limit(1);
    if (alreadyMarked) {
      throw new ConflictError(
        "Your attendance for this session has already been recorded.",
      );
    }

    const priorChallenges = await db
      .select()
      .from(iiAttendanceVerificationChallenges)
      .where(
        and(
          eq(iiAttendanceVerificationChallenges.sessionId, sessionId),
          eq(
            iiAttendanceVerificationChallenges.registrationId,
            registrationId,
          ),
        ),
      )
      .orderBy(desc(iiAttendanceVerificationChallenges.createdAt));

    const latest = priorChallenges[0];
    if (
      latest &&
      !latest.usedAt &&
      now.getTime() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      throw new RateLimitError(
        "Please wait 30 seconds before requesting another verification code.",
      );
    }
    if (priorChallenges.length >= OTP_MAX_RESENDS_PER_SESSION) {
      throw new RateLimitError(
        "Maximum verification code requests reached for this session. Contact support if you need assistance.",
      );
    }
    resendCount = priorChallenges.length;
  }

  const challengeId = crypto.randomUUID();
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtpCode(otpCode, challengeId);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await withTransaction(async tx => {
    if (!tx) {
      const store = getIiMemoryStore();
      for (const prior of store.attendanceVerificationChallenges) {
        if (
          prior.sessionId === sessionId &&
          prior.registrationId === registrationId &&
          !prior.usedAt
        ) {
          prior.usedAt = now;
        }
      }
      store.attendanceVerificationChallenges.push({
        id: challengeId,
        cohortId: cohort.id,
        sessionId,
        registrationId,
        codeHash,
        expiresAt,
        attemptCount: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        resendCount,
        usedAt: null,
        requestIpHash: input.ipHash ?? null,
        createdAt: now,
      });
      return;
    }

    await tx
      .update(iiAttendanceVerificationChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(iiAttendanceVerificationChallenges.sessionId, sessionId),
          eq(
            iiAttendanceVerificationChallenges.registrationId,
            registrationId,
          ),
          isNull(iiAttendanceVerificationChallenges.usedAt),
        ),
      );

    await tx.insert(iiAttendanceVerificationChallenges).values({
      id: challengeId,
      cohortId: cohort.id,
      sessionId,
      registrationId,
      codeHash,
      expiresAt,
      attemptCount: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      resendCount,
      requestIpHash: input.ipHash ?? null,
      createdAt: now,
    });
  });

  const sender = input.emailSender ?? defaultOtpMailer;
  const safeName = escapeHtml(participantName || "Participant");
  const safeSession = escapeHtml(session.name);
  const safeTitle = escapeHtml(cohort.title);

  const html = DEFAULT_HTML(
    `<h2 style="margin:0 0 12px;color:#ffffff">Attendance Verification Code</h2>` +
      `<p style="margin:0 0 16px;line-height:1.65">Hello ${safeName}, use the one-time code below to verify your attendance for <strong>${safeSession}</strong> (${safeTitle}).</p>` +
      `<div style="margin:20px 0;padding:18px;background:#0a1120;border:1px solid #263650;border-radius:10px;text-align:center">` +
      `<div style="font-size:30px;font-weight:700;letter-spacing:0.28em;color:#ffffff">${otpCode}</div>` +
      `</div>` +
      `<p style="margin:0 0 8px;color:#cbd5e1;font-size:13px">This code expires in 10 minutes and can only be used once.</p>` +
      `<p style="margin:0;color:#94a3b8;font-size:12px">If you did not request this code, you can safely ignore this email.</p>`,
  );

  const text = [
    `Hello ${participantName || "Participant"},`,
    ``,
    `Your one-time verification code for ${session.name} (${cohort.title}) is: ${otpCode}`,
    ``,
    `This code expires in 10 minutes.`,
  ].join("\n");

  const mailResult = await sender({
    recipient: participantEmail,
    subject: `Attendance verification code — ${cohort.title}`,
    body: text,
    html,
    idempotencyKey: `att-otp:${challengeId}`,
  });

  if (!mailResult.ok) {
    logStructuredEvent({
      severity: "warn",
      module: "attendance",
      action: "attendance.otp_email_failed",
      entityRef: `session:${sessionId}`,
      errorCode: "MAIL_SEND_FAILED",
    });
  }

  return {
    challengeId,
    maskedEmail: maskParticipantEmail(participantEmail),
    expiresAt: expiresAt.toISOString(),
    resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
  };
}

export async function submitAttendanceWithCode(input: {
  slug: string;
  payload: unknown;
  ipHash?: string | null;
  now?: Date;
}): Promise<{
  recordId: string;
  attendanceStatus: AttendanceRecordStatus;
  sessionName: string;
  markedAt: string;
  message: string;
}> {
  const parsed = verifyAttendanceOtpSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Enter a valid 6-digit code.",
    );
  }

  const now = input.now ?? new Date();
  const { sessionId, registrationId, code } = parsed.data;

  const ipLimit = checkRateLimit(
    `attendance-verify:ip:${input.ipHash || "anon"}`,
    { limit: 30, windowMs: 60_000, now: now.getTime() },
  );
  if (!ipLimit.allowed) {
    throw new RateLimitError(
      "Too many verification attempts. Please wait a minute and try again.",
    );
  }

  const loaded = await loadPublishedCohortAndConfig(input.slug);
  if (!loaded) throw new NotFoundError("Cohort not found.");
  const { cohort, config } = loaded;

  const actions = resolveCohortPublicActions(cohort, config, now);
  if (
    !actions.showAttendance ||
    !(config?.attendancePolicy?.allowSelfCheckIn ?? true)
  ) {
    throw new ValidationError(
      "Self-service attendance is not currently active for this cohort.",
    );
  }

  const db = await getIiDb();

  // Inspect latest unused challenge and increment attempts OUTSIDE rollback if code mismatches
  let activeChallenge: IiAttendanceVerificationChallenge | undefined;
  let session: IiAttendanceSession | undefined;

  if (!db) {
    const store = getIiMemoryStore();
    session = store.attendanceSessions.find(
      s => s.id === sessionId && s.cohortId === cohort.id,
    );
    if (!session || !isSessionLiveOpen(session, now)) {
      throw new ValidationError("This attendance session is currently closed.");
    }

    const existingRecord = store.attendanceRecords.find(
      r => r.sessionId === sessionId && r.registrationId === registrationId,
    );
    if (existingRecord) {
      throw new ConflictError(
        "Your attendance for this session has already been recorded.",
      );
    }

    activeChallenge = store.attendanceVerificationChallenges
      .filter(
        c =>
          c.sessionId === sessionId &&
          c.registrationId === registrationId &&
          c.usedAt === null,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

    if (!activeChallenge) {
      throw new ValidationError(
        "No active verification code found. Please request a new code.",
      );
    }
    if (now.getTime() > activeChallenge.expiresAt.getTime()) {
      throw new ValidationError(
        "Your verification code has expired. Please request a new code.",
      );
    }
    if (activeChallenge.attemptCount >= activeChallenge.maxAttempts) {
      throw new RateLimitError(
        "Too many incorrect attempts. Please request a new verification code.",
      );
    }

    const expectedHash = hashOtpCode(code, activeChallenge.id);
    const matches =
      expectedHash.length === activeChallenge.codeHash.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedHash, "hex"),
        Buffer.from(activeChallenge.codeHash, "hex"),
      );

    if (!matches) {
      activeChallenge.attemptCount += 1;
      if (activeChallenge.attemptCount >= activeChallenge.maxAttempts) {
        activeChallenge.usedAt = now;
      }
      throw new ValidationError(
        activeChallenge.attemptCount >= activeChallenge.maxAttempts
          ? "Maximum verification attempts reached. Please request a new code."
          : "Incorrect verification code. Please check your email and try again.",
      );
    }

    activeChallenge.usedAt = now;

    const attendanceStatus: AttendanceRecordStatus =
      session.lateCutoffAt && now.getTime() > session.lateCutoffAt.getTime()
        ? "late"
        : "present";

    const record: IiAttendanceRecord = {
      id: crypto.randomUUID(),
      cohortId: cohort.id,
      sessionId: session.id,
      registrationId,
      markedAt: now,
      attendanceStatus,
      verificationMethod: "email_otp",
      overrideBy: null,
      overrideReason: null,
      createdAt: now,
    };
    store.attendanceRecords.push(record);

    return {
      recordId: record.id,
      attendanceStatus,
      sessionName: session.name,
      markedAt: now.toISOString(),
      message: THANK_YOU_ATTENDANCE_MESSAGE,
    };
  }

  const [sessionRow] = await db
    .select()
    .from(iiAttendanceSessions)
    .where(
      and(
        eq(iiAttendanceSessions.id, sessionId),
        eq(iiAttendanceSessions.cohortId, cohort.id),
      ),
    )
    .limit(1);
  session = sessionRow;
  if (!session || !isSessionLiveOpen(session, now)) {
    throw new ValidationError("This attendance session is currently closed.");
  }

  const [existingRecord] = await db
    .select({ id: iiAttendanceRecords.id })
    .from(iiAttendanceRecords)
    .where(
      and(
        eq(iiAttendanceRecords.sessionId, sessionId),
        eq(iiAttendanceRecords.registrationId, registrationId),
      ),
    )
    .limit(1);
  if (existingRecord) {
    throw new ConflictError(
      "Your attendance for this session has already been recorded.",
    );
  }

  const [challengeRow] = await db
    .select()
    .from(iiAttendanceVerificationChallenges)
    .where(
      and(
        eq(iiAttendanceVerificationChallenges.sessionId, sessionId),
        eq(iiAttendanceVerificationChallenges.registrationId, registrationId),
        isNull(iiAttendanceVerificationChallenges.usedAt),
      ),
    )
    .orderBy(desc(iiAttendanceVerificationChallenges.createdAt))
    .limit(1);

  activeChallenge = challengeRow;
  if (!activeChallenge) {
    throw new ValidationError(
      "No active verification code found. Please request a new code.",
    );
  }
  if (now.getTime() > activeChallenge.expiresAt.getTime()) {
    throw new ValidationError(
      "Your verification code has expired. Please request a new code.",
    );
  }
  if (activeChallenge.attemptCount >= activeChallenge.maxAttempts) {
    throw new RateLimitError(
      "Too many incorrect attempts. Please request a new verification code.",
    );
  }

  const expectedHash = hashOtpCode(code, activeChallenge.id);
  const matches =
    expectedHash.length === activeChallenge.codeHash.length &&
    crypto.timingSafeEqual(
      Buffer.from(expectedHash, "hex"),
      Buffer.from(activeChallenge.codeHash, "hex"),
    );

  if (!matches) {
    const nextAttempts = activeChallenge.attemptCount + 1;
    await db
      .update(iiAttendanceVerificationChallenges)
      .set({
        attemptCount: nextAttempts,
        ...(nextAttempts >= activeChallenge.maxAttempts ? { usedAt: now } : {}),
      })
      .where(eq(iiAttendanceVerificationChallenges.id, activeChallenge.id));

    throw new ValidationError(
      nextAttempts >= activeChallenge.maxAttempts
        ? "Maximum verification attempts reached. Please request a new code."
        : "Incorrect verification code. Please check your email and try again.",
    );
  }

  const attendanceStatus: AttendanceRecordStatus =
    session.lateCutoffAt && now.getTime() > session.lateCutoffAt.getTime()
      ? "late"
      : "present";

  const insertedRecord = await withTransaction(async tx => {
    if (!tx) throw new Error("Transaction unavailable");

    const [consumed] = await tx
      .update(iiAttendanceVerificationChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(iiAttendanceVerificationChallenges.id, activeChallenge!.id),
          isNull(iiAttendanceVerificationChallenges.usedAt),
        ),
      )
      .returning();

    if (!consumed) {
      throw new ValidationError(
        "This verification code has already been used.",
      );
    }

    // Re-verify session closing window atomically
    const [freshSession] = await tx
      .select()
      .from(iiAttendanceSessions)
      .where(eq(iiAttendanceSessions.id, sessionId))
      .limit(1);
    if (!freshSession || !isSessionLiveOpen(freshSession, now)) {
      throw new ValidationError("This attendance session has closed.");
    }

    try {
      const [rec] = await tx
        .insert(iiAttendanceRecords)
        .values({
          cohortId: cohort.id,
          sessionId,
          registrationId,
          markedAt: now,
          attendanceStatus,
          verificationMethod: "email_otp",
        })
        .returning();
      return rec;
    } catch {
      throw new ConflictError(
        "Your attendance for this session has already been recorded.",
      );
    }
  });

  return {
    recordId: insertedRecord.id,
    attendanceStatus: insertedRecord.attendanceStatus,
    sessionName: session.name,
    markedAt: insertedRecord.markedAt.toISOString(),
    message: THANK_YOU_ATTENDANCE_MESSAGE,
  };
}

// ---------------------------------------------------------------------------
// Admin Attendance Operations (Module #4)
// ---------------------------------------------------------------------------

export type AdminAttendanceSessionSummary = IiAttendanceSession & {
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  totalMarked: number;
  isCurrentlyOpen: boolean;
};

export type AdminAttendanceParticipantRow = {
  registrationId: string;
  registrationReference: string;
  fullName: string;
  email: string;
  recordsBySessionId: Record<
    string,
    {
      recordId: string;
      status: AttendanceRecordStatus;
      verificationMethod: IiAttendanceRecord["verificationMethod"];
      markedAt: string;
      overrideReason: string | null;
    }
  >;
  eligibility: AttendanceEligibilitySummary;
};

export type AdminAttendanceMonitorData = {
  cohorts: Array<{ id: string; slug: string; title: string; timezone: string }>;
  selectedCohort: IiCohort | null;
  attendanceEnabled: boolean;
  policy: CohortAttendancePolicy;
  sessions: AdminAttendanceSessionSummary[];
  participants: AdminAttendanceParticipantRow[];
};

export async function getAdminAttendanceMonitor(
  cohortId?: string,
  now: Date = new Date(),
): Promise<AdminAttendanceMonitorData> {
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const cohorts = [...store.cohorts].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const selectedCohort =
      (cohortId ? cohorts.find(c => c.id === cohortId) : cohorts[0]) ?? null;

    if (!selectedCohort) {
      return {
        cohorts: [],
        selectedCohort: null,
        attendanceEnabled: false,
        policy: {
          minimumCheckInsRequired: 1,
          allowSelfCheckIn: true,
          lateCountsAsPresent: true,
          excusedCountsAsPresent: true,
        },
        sessions: [],
        participants: [],
      };
    }

    const cfg = store.cohortConfigurations.find(
      c => c.cohortId === selectedCohort.id,
    );
    const policy: CohortAttendancePolicy = {
      minimumCheckInsRequired: cfg?.attendancePolicy?.minimumCheckInsRequired ?? 1,
      allowSelfCheckIn: cfg?.attendancePolicy?.allowSelfCheckIn ?? true,
      lateCountsAsPresent: cfg?.attendancePolicy?.lateCountsAsPresent ?? true,
      excusedCountsAsPresent:
        cfg?.attendancePolicy?.excusedCountsAsPresent ?? true,
    };

    const cohortSessions = store.attendanceSessions
      .filter(s => s.cohortId === selectedCohort.id)
      .sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime());

    const cohortRecords = store.attendanceRecords.filter(
      r => r.cohortId === selectedCohort.id,
    );

    const sessions: AdminAttendanceSessionSummary[] = cohortSessions.map(s => {
      const recs = cohortRecords.filter(r => r.sessionId === s.id);
      return {
        ...s,
        presentCount: recs.filter(r => r.attendanceStatus === "present").length,
        lateCount: recs.filter(r => r.attendanceStatus === "late").length,
        excusedCount: recs.filter(r => r.attendanceStatus === "excused").length,
        totalMarked: recs.length,
        isCurrentlyOpen: isSessionLiveOpen(s, now),
      };
    });

    const participantMap = new Map(store.participants.map(p => [p.id, p]));
    const acceptedRegs = store.registrations
      .filter(
        r => r.cohortId === selectedCohort.id && r.status === "accepted",
      )
      .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());

    const participants: AdminAttendanceParticipantRow[] = acceptedRegs
      .map(reg => {
        const p = participantMap.get(reg.participantId);
        if (!p) return null;
        const recs = cohortRecords.filter(r => r.registrationId === reg.id);
        const recordsBySessionId: AdminAttendanceParticipantRow["recordsBySessionId"] =
          {};
        for (const r of recs) {
          recordsBySessionId[r.sessionId] = {
            recordId: r.id,
            status: r.attendanceStatus,
            verificationMethod: r.verificationMethod,
            markedAt: r.markedAt.toISOString(),
            overrideReason: r.overrideReason,
          };
        }
        return {
          registrationId: reg.id,
          registrationReference: reg.registrationReference,
          fullName: p.fullName,
          email: p.email,
          recordsBySessionId,
          eligibility: calculateParticipantAttendanceEligibility({
            sessions: cohortSessions,
            records: recs,
            policy,
          }),
        };
      })
      .filter((x): x is AdminAttendanceParticipantRow => x !== null);

    return {
      cohorts: cohorts.map(c => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        timezone: c.timezone,
      })),
      selectedCohort,
      attendanceEnabled: Boolean(cfg?.attendanceEnabled),
      policy,
      sessions,
      participants,
    };
  }

  const allCohorts = await db
    .select()
    .from(iiCohorts)
    .orderBy(desc(iiCohorts.createdAt));

  const selectedCohort =
    (cohortId ? allCohorts.find(c => c.id === cohortId) : allCohorts[0]) ?? null;

  if (!selectedCohort) {
    return {
      cohorts: [],
      selectedCohort: null,
      attendanceEnabled: false,
      policy: {
        minimumCheckInsRequired: 1,
        allowSelfCheckIn: true,
        lateCountsAsPresent: true,
        excusedCountsAsPresent: true,
      },
      sessions: [],
      participants: [],
    };
  }

  const [[cfg], cohortSessions, cohortRecords, regRows] = await Promise.all([
    db
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, selectedCohort.id))
      .limit(1),
    db
      .select()
      .from(iiAttendanceSessions)
      .where(eq(iiAttendanceSessions.cohortId, selectedCohort.id))
      .orderBy(asc(iiAttendanceSessions.opensAt)),
    db
      .select()
      .from(iiAttendanceRecords)
      .where(eq(iiAttendanceRecords.cohortId, selectedCohort.id)),
    db
      .select({
        registrationId: iiRegistrations.id,
        registrationReference: iiRegistrations.registrationReference,
        fullName: iiParticipants.fullName,
        email: iiParticipants.email,
      })
      .from(iiRegistrations)
      .innerJoin(
        iiParticipants,
        eq(iiRegistrations.participantId, iiParticipants.id),
      )
      .where(
        and(
          eq(iiRegistrations.cohortId, selectedCohort.id),
          eq(iiRegistrations.status, "accepted"),
        ),
      )
      .orderBy(desc(iiRegistrations.submittedAt)),
  ]);

  const policy: CohortAttendancePolicy = {
    minimumCheckInsRequired: cfg?.attendancePolicy?.minimumCheckInsRequired ?? 1,
    allowSelfCheckIn: cfg?.attendancePolicy?.allowSelfCheckIn ?? true,
    lateCountsAsPresent: cfg?.attendancePolicy?.lateCountsAsPresent ?? true,
    excusedCountsAsPresent:
      cfg?.attendancePolicy?.excusedCountsAsPresent ?? true,
  };

  const sessions: AdminAttendanceSessionSummary[] = cohortSessions.map(s => {
    const recs = cohortRecords.filter(r => r.sessionId === s.id);
    return {
      ...s,
      presentCount: recs.filter(r => r.attendanceStatus === "present").length,
      lateCount: recs.filter(r => r.attendanceStatus === "late").length,
      excusedCount: recs.filter(r => r.attendanceStatus === "excused").length,
      totalMarked: recs.length,
      isCurrentlyOpen: isSessionLiveOpen(s, now),
    };
  });

  const participants: AdminAttendanceParticipantRow[] = regRows.map(row => {
    const recs = cohortRecords.filter(
      r => r.registrationId === row.registrationId,
    );
    const recordsBySessionId: AdminAttendanceParticipantRow["recordsBySessionId"] =
      {};
    for (const r of recs) {
      recordsBySessionId[r.sessionId] = {
        recordId: r.id,
        status: r.attendanceStatus,
        verificationMethod: r.verificationMethod,
        markedAt: r.markedAt.toISOString(),
        overrideReason: r.overrideReason,
      };
    }
    return {
      registrationId: row.registrationId,
      registrationReference: row.registrationReference,
      fullName: row.fullName,
      email: row.email,
      recordsBySessionId,
      eligibility: calculateParticipantAttendanceEligibility({
        sessions: cohortSessions,
        records: recs,
        policy,
      }),
    };
  });

  return {
    cohorts: allCohorts.map(c => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      timezone: c.timezone,
    })),
    selectedCohort,
    attendanceEnabled: Boolean(cfg?.attendanceEnabled),
    policy,
    sessions,
    participants,
  };
}

export async function createAttendanceSession(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiAttendanceSession> {
  const parsed = createAttendanceSessionSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance session payload.",
    );
  }

  const d = parsed.data;
  const db = await getIiDb();
  const now = new Date();

  let cohort: IiCohort | undefined;
  if (!db) {
    cohort = getIiMemoryStore().cohorts.find(c => c.id === d.cohortId);
  } else {
    const [row] = await db
      .select()
      .from(iiCohorts)
      .where(eq(iiCohorts.id, d.cohortId))
      .limit(1);
    cohort = row;
  }
  if (!cohort) throw new NotFoundError("Cohort not found.");

  const opensAt = localDateTimeToUtc(d.opensAtLocal, cohort.timezone);
  const closesAt = localDateTimeToUtc(d.closesAtLocal, cohort.timezone);
  if (closesAt.getTime() <= opensAt.getTime()) {
    throw new ValidationError(
      "Session closing time must be after opening time.",
    );
  }

  const lateCutoffAt = d.lateCutoffAtLocal?.trim()
    ? localDateTimeToUtc(d.lateCutoffAtLocal, cohort.timezone)
    : null;
  if (
    lateCutoffAt &&
    (lateCutoffAt.getTime() < opensAt.getTime() ||
      lateCutoffAt.getTime() > closesAt.getTime())
  ) {
    throw new ValidationError(
      "Late cutoff time must fall within the session open/close window.",
    );
  }

  let created: IiAttendanceSession;
  if (!db) {
    const store = getIiMemoryStore();
    created = {
      id: crypto.randomUUID(),
      cohortId: d.cohortId,
      name: d.name,
      sessionDate: d.sessionDate,
      opensAt,
      closesAt,
      lateCutoffAt,
      status: d.status,
      isApplicable: d.isApplicable,
      displayOrder: d.displayOrder,
      createdBy: input.actor.profileId,
      createdAt: now,
      updatedAt: now,
    };
    store.attendanceSessions.push(created);
  } else {
    const [row] = await db
      .insert(iiAttendanceSessions)
      .values({
        cohortId: d.cohortId,
        name: d.name,
        sessionDate: d.sessionDate,
        opensAt,
        closesAt,
        lateCutoffAt,
        status: d.status,
        isApplicable: d.isApplicable,
        displayOrder: d.displayOrder,
        createdBy: input.actor.profileId,
      })
      .returning();
    created = row;
  }

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: "attendance_session.created",
    entityType: "attendance_session",
    entityId: created.id,
    summary: {
      cohortId: d.cohortId,
      name: d.name,
      isApplicable: d.isApplicable,
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return created;
}

export async function updateAttendanceSession(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiAttendanceSession> {
  const parsed = updateAttendanceSessionSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid session update payload.",
    );
  }

  const d = parsed.data;
  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const session = store.attendanceSessions.find(s => s.id === d.sessionId);
    if (!session) throw new NotFoundError("Attendance session not found.");
    const cohort = store.cohorts.find(c => c.id === session.cohortId);
    if (!cohort) throw new NotFoundError("Cohort not found.");

    const opensAt = d.opensAtLocal
      ? localDateTimeToUtc(d.opensAtLocal, cohort.timezone)
      : session.opensAt;
    const closesAt = d.closesAtLocal
      ? localDateTimeToUtc(d.closesAtLocal, cohort.timezone)
      : session.closesAt;

    if (closesAt.getTime() <= opensAt.getTime()) {
      throw new ValidationError(
        "Session closing time must be after opening time.",
      );
    }

    if (d.name !== undefined) session.name = d.name;
    if (d.sessionDate !== undefined) session.sessionDate = d.sessionDate;
    session.opensAt = opensAt;
    session.closesAt = closesAt;
    if (d.lateCutoffAtLocal !== undefined) {
      session.lateCutoffAt = d.lateCutoffAtLocal?.trim()
        ? localDateTimeToUtc(d.lateCutoffAtLocal, cohort.timezone)
        : null;
    }
    if (d.status !== undefined) session.status = d.status;
    if (d.isApplicable !== undefined) session.isApplicable = d.isApplicable;
    if (d.displayOrder !== undefined) session.displayOrder = d.displayOrder;
    session.updatedAt = now;

    await recordAuditEvent(null, {
      actorAdminId: input.actor.profileId,
      actorEmailSnapshot: input.actor.email,
      action:
        d.status === "cancelled"
          ? "attendance_session.cancelled"
          : "attendance_session.updated",
      entityType: "attendance_session",
      entityId: session.id,
      summary: { cohortId: session.cohortId, status: session.status },
      correlationId: input.correlationId,
      ipHash: input.ipHash,
    });

    return session;
  }

  const [existing] = await db
    .select()
    .from(iiAttendanceSessions)
    .where(eq(iiAttendanceSessions.id, d.sessionId))
    .limit(1);
  if (!existing) throw new NotFoundError("Attendance session not found.");

  const [cohort] = await db
    .select()
    .from(iiCohorts)
    .where(eq(iiCohorts.id, existing.cohortId))
    .limit(1);
  if (!cohort) throw new NotFoundError("Cohort not found.");

  const opensAt = d.opensAtLocal
    ? localDateTimeToUtc(d.opensAtLocal, cohort.timezone)
    : existing.opensAt;
  const closesAt = d.closesAtLocal
    ? localDateTimeToUtc(d.closesAtLocal, cohort.timezone)
    : existing.closesAt;
  if (closesAt.getTime() <= opensAt.getTime()) {
    throw new ValidationError(
      "Session closing time must be after opening time.",
    );
  }

  const lateCutoffAt =
    d.lateCutoffAtLocal !== undefined
      ? d.lateCutoffAtLocal?.trim()
        ? localDateTimeToUtc(d.lateCutoffAtLocal, cohort.timezone)
        : null
      : existing.lateCutoffAt;

  const [updated] = await db
    .update(iiAttendanceSessions)
    .set({
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.sessionDate !== undefined ? { sessionDate: d.sessionDate } : {}),
      opensAt,
      closesAt,
      lateCutoffAt,
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.isApplicable !== undefined ? { isApplicable: d.isApplicable } : {}),
      ...(d.displayOrder !== undefined ? { displayOrder: d.displayOrder } : {}),
      updatedAt: now,
    })
    .where(eq(iiAttendanceSessions.id, d.sessionId))
    .returning();

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action:
      d.status === "cancelled"
        ? "attendance_session.cancelled"
        : "attendance_session.updated",
    entityType: "attendance_session",
    entityId: updated.id,
    summary: { cohortId: updated.cohortId, status: updated.status },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return updated;
}

export async function updateCohortAttendancePolicy(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}) {
  const parsed = updateAttendancePolicySchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance policy.",
    );
  }

  const d = parsed.data;
  const policy: CohortAttendancePolicy = {
    minimumCheckInsRequired: d.minimumCheckInsRequired,
    allowSelfCheckIn: d.allowSelfCheckIn,
    lateCountsAsPresent: d.lateCountsAsPresent,
    excusedCountsAsPresent: d.excusedCountsAsPresent,
  };

  const db = await getIiDb();
  const now = new Date();

  if (!db) {
    const store = getIiMemoryStore();
    const cfg = store.cohortConfigurations.find(c => c.cohortId === d.cohortId);
    if (!cfg) throw new NotFoundError("Cohort configuration not found.");
    cfg.attendanceEnabled = d.attendanceEnabled;
    cfg.attendancePolicy = policy;
    cfg.participantServices = {
      ...cfg.participantServices,
      attendanceVisible: d.attendanceEnabled,
    };
    cfg.updatedAt = now;
  } else {
    const [cfg] = await db
      .select()
      .from(iiCohortConfigurations)
      .where(eq(iiCohortConfigurations.cohortId, d.cohortId))
      .limit(1);
    if (!cfg) throw new NotFoundError("Cohort configuration not found.");

    await db
      .update(iiCohortConfigurations)
      .set({
        attendanceEnabled: d.attendanceEnabled,
        attendancePolicy: policy,
        participantServices: {
          ...cfg.participantServices,
          attendanceVisible: d.attendanceEnabled,
        },
        updatedAt: now,
      })
      .where(eq(iiCohortConfigurations.cohortId, d.cohortId));
  }

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: "attendance_policy.updated",
    entityType: "cohort_configuration",
    entityId: d.cohortId,
    summary: {
      attendanceEnabled: d.attendanceEnabled,
      ...policy,
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return { attendanceEnabled: d.attendanceEnabled, policy };
}

export async function recordAdminAttendanceOverride(input: {
  actor: AdminSessionContext;
  payload: unknown;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiAttendanceRecord> {
  const parsed = adminAttendanceOverrideSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance override payload.",
    );
  }

  const d = parsed.data;
  const now = new Date();
  const db = await getIiDb();

  let saved: IiAttendanceRecord;

  if (!db) {
    const store = getIiMemoryStore();
    const session = store.attendanceSessions.find(
      s => s.id === d.sessionId && s.cohortId === d.cohortId,
    );
    if (!session) throw new NotFoundError("Attendance session not found.");
    const reg = store.registrations.find(
      r => r.id === d.registrationId && r.cohortId === d.cohortId,
    );
    if (!reg) throw new NotFoundError("Cohort registration not found.");

    const existing = store.attendanceRecords.find(
      r => r.sessionId === d.sessionId && r.registrationId === d.registrationId,
    );
    if (existing) {
      existing.attendanceStatus = d.attendanceStatus;
      existing.verificationMethod = "admin_override";
      existing.overrideBy = input.actor.profileId;
      existing.overrideReason = d.overrideReason;
      existing.markedAt = now;
      saved = existing;
    } else {
      saved = {
        id: crypto.randomUUID(),
        cohortId: d.cohortId,
        sessionId: d.sessionId,
        registrationId: d.registrationId,
        markedAt: now,
        attendanceStatus: d.attendanceStatus,
        verificationMethod: "admin_override",
        overrideBy: input.actor.profileId,
        overrideReason: d.overrideReason,
        createdAt: now,
      };
      store.attendanceRecords.push(saved);
    }
  } else {
    const [[session], [reg]] = await Promise.all([
      db
        .select()
        .from(iiAttendanceSessions)
        .where(
          and(
            eq(iiAttendanceSessions.id, d.sessionId),
            eq(iiAttendanceSessions.cohortId, d.cohortId),
          ),
        )
        .limit(1),
      db
        .select()
        .from(iiRegistrations)
        .where(
          and(
            eq(iiRegistrations.id, d.registrationId),
            eq(iiRegistrations.cohortId, d.cohortId),
          ),
        )
        .limit(1),
    ]);
    if (!session) throw new NotFoundError("Attendance session not found.");
    if (!reg) throw new NotFoundError("Cohort registration not found.");

    const [existing] = await db
      .select()
      .from(iiAttendanceRecords)
      .where(
        and(
          eq(iiAttendanceRecords.sessionId, d.sessionId),
          eq(iiAttendanceRecords.registrationId, d.registrationId),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(iiAttendanceRecords)
        .set({
          attendanceStatus: d.attendanceStatus,
          verificationMethod: "admin_override",
          overrideBy: input.actor.profileId,
          overrideReason: d.overrideReason,
          markedAt: now,
        })
        .where(eq(iiAttendanceRecords.id, existing.id))
        .returning();
      saved = updated;
    } else {
      const [inserted] = await db
        .insert(iiAttendanceRecords)
        .values({
          cohortId: d.cohortId,
          sessionId: d.sessionId,
          registrationId: d.registrationId,
          markedAt: now,
          attendanceStatus: d.attendanceStatus,
          verificationMethod: "admin_override",
          overrideBy: input.actor.profileId,
          overrideReason: d.overrideReason,
        })
        .returning();
      saved = inserted;
    }
  }

  await recordAuditEvent(null, {
    actorAdminId: input.actor.profileId,
    actorEmailSnapshot: input.actor.email,
    action: "attendance.overridden",
    entityType: "attendance_record",
    entityId: saved.id,
    summary: {
      cohortId: d.cohortId,
      sessionId: d.sessionId,
      registrationId: d.registrationId,
      attendanceStatus: d.attendanceStatus,
      overrideReason: d.overrideReason,
    },
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return saved;
}
