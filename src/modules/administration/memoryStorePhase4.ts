import type {
  IiAttendanceRecord,
  IiAttendanceSession,
  IiAttendanceVerificationChallenge,
} from "../../shared/db/schema/ii";

export type Phase4MemorySlice = {
  attendanceSessions: IiAttendanceSession[];
  attendanceRecords: IiAttendanceRecord[];
  attendanceVerificationChallenges: IiAttendanceVerificationChallenge[];
};

export function createSeededPhase4Memory(): Phase4MemorySlice {
  return {
    attendanceSessions: [],
    attendanceRecords: [],
    attendanceVerificationChallenges: [],
  };
}
