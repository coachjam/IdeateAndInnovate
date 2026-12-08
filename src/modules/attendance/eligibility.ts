import type {
  AttendanceRecordStatus,
  CohortAttendancePolicy,
  IiAttendanceRecord,
  IiAttendanceSession,
} from "../../shared/db/schema/ii";

export const THANK_YOU_ATTENDANCE_MESSAGE =
  "Thank you for attending! We hope you achieve something meaningful today.";

export type AttendanceEligibilitySummary = {
  attendedCount: number;
  totalApplicableSessions: number;
  /** Unrounded decimal percentage (e.g., 60, 66.666666...) */
  rawPercentage: number;
  /** Formatted 2-decimal display string (e.g., "60.00%", "66.67%") */
  displayPercentage: string;
  /** Strict > 60% rule (`60.00%` is false; `> 60%` is true) */
  isEligible: boolean;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
};

/**
 * Evaluates live session openness strictly against UTC timestamps.
 */
export function isSessionLiveOpen(
  session: Pick<IiAttendanceSession, "status" | "opensAt" | "closesAt">,
  now: Date = new Date(),
): boolean {
  if (session.status === "cancelled" || session.status === "closed") {
    return false;
  }
  const nowMs = now.getTime();
  return (
    nowMs >= new Date(session.opensAt).getTime() &&
    nowMs <= new Date(session.closesAt).getTime()
  );
}

/**
 * Masks participant email for minimal-PII public search disambiguation:
 * e.g., `jane.doe@gmail.com` -> `j***@gmail.com`
 */
export function maskParticipantEmail(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  return `${local.charAt(0)}***@${domain}`;
}

/**
 * Computes participant attendance eligibility using exact integer multiplication
 * (`attendedCount * 100 > totalApplicableSessions * 60`) with ZERO rounding prior
 * to threshold evaluation so `60.00%` is strictly ineligible and `60.01%+` is eligible.
 */
export function calculateParticipantAttendanceEligibility(input: {
  sessions: Array<Pick<IiAttendanceSession, "id" | "status" | "isApplicable">>;
  records: Array<Pick<IiAttendanceRecord, "sessionId" | "attendanceStatus">>;
  policy?: Partial<CohortAttendancePolicy> | null;
}): AttendanceEligibilitySummary {
  const lateCounts = input.policy?.lateCountsAsPresent ?? true;
  const excusedCounts = input.policy?.excusedCountsAsPresent ?? true;

  const applicableSessions = input.sessions.filter(
    s => s.status !== "cancelled" && s.isApplicable,
  );
  const applicableIds = new Set(applicableSessions.map(s => s.id));
  const totalApplicableSessions = applicableSessions.length;

  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let attendedCount = 0;

  const seenSessionIds = new Set<string>();
  for (const record of input.records) {
    if (!applicableIds.has(record.sessionId)) continue;
    if (seenSessionIds.has(record.sessionId)) continue;
    seenSessionIds.add(record.sessionId);

    const status: AttendanceRecordStatus = record.attendanceStatus;
    if (status === "present") {
      presentCount += 1;
      attendedCount += 1;
    } else if (status === "late") {
      lateCount += 1;
      if (lateCounts) attendedCount += 1;
    } else if (status === "excused") {
      excusedCount += 1;
      if (excusedCounts) attendedCount += 1;
    }
  }

  const rawPercentage =
    totalApplicableSessions > 0
      ? (attendedCount * 100) / totalApplicableSessions
      : 0;

  const isEligible =
    totalApplicableSessions > 0 &&
    attendedCount * 100 > totalApplicableSessions * 60;

  return {
    attendedCount,
    totalApplicableSessions,
    rawPercentage,
    displayPercentage: `${rawPercentage.toFixed(2)}%`,
    isEligible,
    presentCount,
    lateCount,
    excusedCount,
  };
}
