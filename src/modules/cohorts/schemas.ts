import { z } from "zod";
import type {
  CohortPageSectionItem,
  CohortParticipantServicesConfig,
  CohortSectionKey,
} from "../../shared/db/schema/ii";
import { isValidIanaTimezone } from "../../shared/validation/timezone";

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url("Enter a valid URL.")
  .max(700)
  .refine(value => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Only http:// or https:// URLs are permitted.");

export const COHORT_SECTION_KEYS: CohortSectionKey[] = [
  "overview",
  "objectives",
  "audience",
  "eligibility",
  "delivery",
  "schedule",
  "registration",
  "announcements",
  "services",
  "gallery",
  "partners",
  "people",
  "faqs",
];

export const DEFAULT_PAGE_SECTIONS: CohortPageSectionItem[] =
  COHORT_SECTION_KEYS.map((key, index) => ({
    key,
    visible: true,
    order: index,
  }));

export const DEFAULT_PARTICIPANT_SERVICES: CohortParticipantServicesConfig = {
  registrationEnabled: true,
  registrationLabel: "Register for cohort",
  attendanceVisible: true,
  dpVisible: true,
  certificateVisible: true,
  galleryVisible: true,
};

export const cohortPageSectionItemSchema = z.object({
  key: z.enum([
    "overview",
    "objectives",
    "audience",
    "eligibility",
    "delivery",
    "schedule",
    "registration",
    "announcements",
    "services",
    "gallery",
    "partners",
    "people",
    "faqs",
  ]),
  visible: z.boolean(),
  order: z.number().int().min(0).max(100),
});

export const cohortPageSectionsSchema = z
  .array(cohortPageSectionItemSchema)
  .min(1)
  .max(20);

export const cohortParticipantServicesSchema = z.object({
  registrationEnabled: z.boolean(),
  registrationLabel: z.string().trim().min(1).max(80),
  attendanceVisible: z.boolean(),
  dpVisible: z.boolean(),
  certificateVisible: z.boolean(),
  galleryVisible: z.boolean(),
});

export const cohortAttendancePolicySchema = z.object({
  minimumCheckInsRequired: z.number().int().min(0).max(50),
  allowSelfCheckIn: z.boolean(),
  lateCountsAsPresent: z.boolean().optional().default(true),
  excusedCountsAsPresent: z.boolean().optional().default(true),
});

export const cohortCertificatePolicySchema = z.object({
  requireRegistration: z.boolean(),
  minimumAttendanceCount: z.number().int().min(0).max(50),
});

const optionalAssetUrlSchema = z
  .string()
  .trim()
  .max(700)
  .refine(value => {
    if (!value) return true;
    if (value.startsWith("/")) return !value.startsWith("//");
    return safeHttpUrlSchema.safeParse(value).success;
  }, "Must be an http(s) URL or site-relative path.")
  .nullable()
  .optional();

export const cohortSlugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .max(80)
  .regex(
    /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/,
    "Slug may contain lowercase letters, numbers, dots, and hyphens.",
  );

export const cohortStatusSchema = z.enum([
  "draft",
  "upcoming",
  "active",
  "completed",
  "archived",
]);

export const createCohortInputSchema = z.object({
  slug: cohortSlugSchema,
  title: z.string().trim().min(2).max(160),
  editionLabel: z.string().trim().max(80).optional().default(""),
  theme: z.string().trim().max(240).optional().default(""),
  summary: z.string().trim().max(500).optional().default(""),
  description: z.string().trim().max(5000).optional().default(""),
  objectives: z.array(z.string().trim().min(1).max(300)).max(25).optional().default([]),
  audience: z.array(z.string().trim().min(1).max(300)).max(25).optional().default([]),
  eligibility: z.array(z.string().trim().min(1).max(300)).max(25).optional().default([]),
  deliveryMode: z.string().trim().min(1).max(120).optional().default("Hybrid"),
  timezone: z
    .string()
    .trim()
    .refine(isValidIanaTimezone, "Enter a valid IANA timezone (e.g., Africa/Lagos).")
    .optional()
    .default("Africa/Lagos"),
  status: cohortStatusSchema.optional().default("draft"),
  startsAtLocal: z.string().trim().nullable().optional(),
  endsAtLocal: z.string().trim().nullable().optional(),
  registrationOpensAtLocal: z.string().trim().nullable().optional(),
  registrationClosesAtLocal: z.string().trim().nullable().optional(),
  coverImageUrl: optionalAssetUrlSchema,
  seoTitle: z.string().trim().max(160).optional().default(""),
  seoDescription: z.string().trim().max(320).optional().default(""),
});

export const updateCohortInputSchema = createCohortInputSchema.partial();

export const cohortConfigurationInputSchema = z.object({
  registrationMode: z.enum(["automatic", "manual"]).optional(),
  attendanceEnabled: z.boolean().optional(),
  attendancePolicy: cohortAttendancePolicySchema.optional(),
  certificateIssuanceMode: z.enum(["automatic", "manual"]).optional(),
  certificateReleaseAtLocal: z.string().trim().nullable().optional(),
  certificatePolicy: cohortCertificatePolicySchema.optional(),
  dpEnabled: z.boolean().optional(),
  dpAccessPolicy: z.enum(["open", "registered_only"]).optional(),
  galleryEnabled: z.boolean().optional(),
  partnershipEnabled: z.boolean().optional(),
  pageSections: cohortPageSectionsSchema.optional(),
  participantServices: cohortParticipantServicesSchema.optional(),
  officialGroupLink: optionalAssetUrlSchema,
  officialChannelLink: optionalAssetUrlSchema,
});

export const cohortAnnouncementInputSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(2000),
  isPublished: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
});

export const cohortFaqInputSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(3).max(2000),
  isPublished: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(500).optional().default(0),
});
