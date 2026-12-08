import { z } from "zod";

export const createAttendanceSessionSchema = z.object({
  cohortId: z.string().uuid(),
  name: z.string().trim().min(2, "Session name is required.").max(160),
  sessionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Session date must use YYYY-MM-DD format."),
  opensAtLocal: z.string().trim().min(10, "Opening date & time is required."),
  closesAtLocal: z.string().trim().min(10, "Closing date & time is required."),
  lateCutoffAtLocal: z.string().trim().nullable().optional(),
  status: z
    .enum(["scheduled", "open", "closed", "cancelled"])
    .optional()
    .default("scheduled"),
  isApplicable: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
});

export const updateAttendanceSessionSchema = z.object({
  sessionId: z.string().uuid(),
  name: z.string().trim().min(2).max(160).optional(),
  sessionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  opensAtLocal: z.string().trim().min(10).optional(),
  closesAtLocal: z.string().trim().min(10).optional(),
  lateCutoffAtLocal: z.string().trim().nullable().optional(),
  status: z.enum(["scheduled", "open", "closed", "cancelled"]).optional(),
  isApplicable: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(500).optional(),
});

export const updateAttendancePolicySchema = z.object({
  cohortId: z.string().uuid(),
  attendanceEnabled: z.boolean(),
  allowSelfCheckIn: z.boolean().default(true),
  lateCountsAsPresent: z.boolean().default(true),
  excusedCountsAsPresent: z.boolean().default(true),
  minimumCheckInsRequired: z.number().int().min(0).max(50).default(1),
});

export const adminAttendanceOverrideSchema = z.object({
  cohortId: z.string().uuid(),
  sessionId: z.string().uuid(),
  registrationId: z.string().uuid(),
  attendanceStatus: z.enum(["present", "late", "excused"]),
  overrideReason: z
    .string()
    .trim()
    .min(3, "An explicit override reason (at least 3 characters) is required for audit logs.")
    .max(500),
});

export const requestAttendanceOtpSchema = z.object({
  sessionId: z.string().uuid(),
  registrationId: z.string().uuid(),
});

export const verifyAttendanceOtpSchema = z.object({
  sessionId: z.string().uuid(),
  registrationId: z.string().uuid(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code sent to your email."),
});
