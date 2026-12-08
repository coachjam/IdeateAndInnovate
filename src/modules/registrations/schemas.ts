import { z } from "zod";
import type {
  FormFieldType,
  FormFieldValidationRules,
  RegistrationStatus,
} from "../../shared/db/schema/ii";

export const CONSENT_VERSION_CURRENT = "2026-01";

export const FORM_FIELD_TYPES: readonly FormFieldType[] = [
  "text",
  "textarea",
  "email",
  "phone",
  "select",
  "multiselect",
  "checkbox",
  "url",
  "country",
] as const;

export const FORM_FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: "Short text",
  textarea: "Long text",
  email: "Email address",
  phone: "Phone / WhatsApp",
  select: "Single select",
  multiselect: "Multi-select",
  checkbox: "Checkbox",
  url: "Website / URL",
  country: "Country / Location",
};

export const DEFAULT_COUNTRIES = [
  "Nigeria",
  "Ghana",
  "Kenya",
  "South Africa",
  "United Kingdom",
  "United States",
  "Canada",
  "India",
  "Germany",
  "Other",
] as const;

export type EditableFormField = {
  id?: string;
  fieldKey: string;
  label: string;
  fieldType: FormFieldType;
  placeholder: string;
  helpText: string;
  options: string[];
  isRequired: boolean;
  validationRules: FormFieldValidationRules;
  displayOrder: number;
};

export const DEFAULT_COHORT_FORM_FIELDS: EditableFormField[] = [
  {
    fieldKey: "full_name",
    label: "Full Name",
    fieldType: "text",
    placeholder: "e.g. Ada Lovelace",
    helpText: "Name shown on cohort attendance and certificates.",
    options: [],
    isRequired: true,
    validationRules: { minLength: 2, maxLength: 160 },
    displayOrder: 1,
  },
  {
    fieldKey: "email",
    label: "Email Address",
    fieldType: "email",
    placeholder: "you@example.com",
    helpText: "Used for cohort updates, acceptance confirmation, and certificates.",
    options: [],
    isRequired: true,
    validationRules: { maxLength: 254 },
    displayOrder: 2,
  },
  {
    fieldKey: "phone",
    label: "WhatsApp / Phone Number",
    fieldType: "phone",
    placeholder: "+234 801 234 5678",
    helpText: "Include country code for official cohort updates.",
    options: [],
    isRequired: true,
    validationRules: { minLength: 7, maxLength: 32 },
    displayOrder: 3,
  },
  {
    fieldKey: "location",
    label: "Country / City",
    fieldType: "country",
    placeholder: "Select your country",
    helpText: "Helps us tailor session timing and community connections.",
    options: [...DEFAULT_COUNTRIES],
    isRequired: true,
    validationRules: {},
    displayOrder: 4,
  },
  {
    fieldKey: "school_or_organisation",
    label: "School, University or Organisation",
    fieldType: "text",
    placeholder: "e.g. University of Lagos",
    helpText: "Optional for independent learners.",
    options: [],
    isRequired: false,
    validationRules: { maxLength: 180 },
    displayOrder: 5,
  },
  {
    fieldKey: "experience_level",
    label: "Current Track / Experience Level",
    fieldType: "select",
    placeholder: "Choose your current level",
    helpText: "Helps speakers pitch practical labs accurately.",
    options: [
      "Secondary School Student",
      "University / Polytechnic Student",
      "Beginner / Career Explorer",
      "Aspiring Builder / Creator",
      "Working Professional",
    ],
    isRequired: true,
    validationRules: {},
    displayOrder: 6,
  },
  {
    fieldKey: "learning_goals",
    label: "What do you hope to explore or build?",
    fieldType: "textarea",
    placeholder: "Share what sparked your interest in this cohort...",
    helpText: "Two or three sentences is plenty.",
    options: [],
    isRequired: false,
    validationRules: { maxLength: 1000 },
    displayOrder: 7,
  },
];

export const validationRulesSchema = z.object({
  minLength: z.number().int().min(0).max(5000).optional(),
  maxLength: z.number().int().min(1).max(10000).optional(),
  pattern: z.string().max(300).optional(),
  patternMessage: z.string().max(240).optional(),
});

export const formFieldEditorSchema = z.object({
  fieldKey: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(
      /^[a-z][a-z0-9_]*$/,
      "Field key must start with a lowercase letter and use only lowercase letters, numbers, or underscores.",
    ),
  label: z.string().trim().min(1, "Field label is required.").max(140),
  fieldType: z.enum([
    "text",
    "textarea",
    "email",
    "phone",
    "select",
    "multiselect",
    "checkbox",
    "url",
    "country",
  ]),
  placeholder: z.string().max(200).optional().default(""),
  helpText: z.string().max(360).optional().default(""),
  options: z.array(z.string().trim().min(1).max(160)).max(50).optional().default([]),
  isRequired: z.boolean().default(false),
  validationRules: validationRulesSchema.optional().default({}),
  displayOrder: z.number().int().min(0).max(1000).optional(),
});

export const saveFormBuilderSchema = z.object({
  registrationMode: z.enum(["automatic", "manual"]).optional(),
  publish: z.boolean().default(true),
  fields: z
    .array(formFieldEditorSchema)
    .min(1, "A registration form must have at least one field.")
    .max(40, "Maximum of 40 fields per registration form."),
});

export const reviewRegistrationSchema = z.object({
  registrationId: z.string().uuid(),
  status: z.enum(["accepted", "rejected", "waitlisted", "withdrawn"]),
  reviewNote: z.string().trim().max(1000).optional().default(""),
});

export function normalizeParticipantName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeParticipantEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeParticipantPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const leadingPlus = trimmed.startsWith("+") ? "+" : "";
  const digits = trimmed.replace(/[^\d]/g, "");
  return `${leadingPlus}${digits}`;
}

export function sanitizeFieldKey(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
  if (!cleaned) return "field";
  return /^[a-z]/.test(cleaned) ? cleaned.slice(0, 64) : `f_${cleaned}`.slice(0, 64);
}

export function buildFieldZodSchema(field: {
  fieldKey: string;
  label: string;
  fieldType: FormFieldType;
  options: string[];
  isRequired: boolean;
  validationRules?: FormFieldValidationRules | null;
}): z.ZodTypeAny {
  const rules = field.validationRules ?? {};
  const label = field.label;

  switch (field.fieldType) {
    case "checkbox": {
      if (field.isRequired) {
        return z.literal(true, {
          error: () => `${label} must be checked.`,
        });
      }
      return z.boolean().optional().default(false);
    }

    case "multiselect": {
      let arrSchema = z.array(z.string().trim().min(1).max(200));
      if (field.options.length > 0) {
        arrSchema = arrSchema.refine(
          vals => vals.every(v => field.options.includes(v)),
          { message: `${label} contains an invalid selection.` },
        );
      }
      if (field.isRequired) {
        return arrSchema.min(1, `Select at least one option for ${label}.`);
      }
      return arrSchema.optional().default([]);
    }

    case "select": {
      const base = z.preprocess(
        val => (val === undefined || val === null ? "" : val),
        z.string().trim(),
      );
      if (!field.isRequired) {
        return base.refine(
          val => !val || field.options.length === 0 || field.options.includes(val),
          { message: `${label} contains an invalid selection.` },
        );
      }
      return base
        .refine(val => val.length > 0, { message: `${label} is required.` })
        .refine(
          val => field.options.length === 0 || field.options.includes(val),
          { message: `Please select a valid option for ${label}.` },
        );
    }

    case "email": {
      const base = z.preprocess(
        val => (val === undefined || val === null ? "" : val),
        z.string().trim(),
      );
      const emailCheck = base
        .refine(val => val.length > 0, { message: `${label} is required.` })
        .pipe(
          z
            .string()
            .email(`Enter a valid email address for ${label}.`)
            .max(rules.maxLength ?? 254, `${label} is too long.`),
        );
      if (!field.isRequired) {
        return base.refine(
          val =>
            val === "" ||
            z
              .string()
              .email()
              .max(rules.maxLength ?? 254)
              .safeParse(val).success,
          { message: `Enter a valid email address for ${label}.` },
        );
      }
      return emailCheck;
    }

    case "url": {
      const base = z.preprocess(
        val => (val === undefined || val === null ? "" : val),
        z.string().trim(),
      );
      const isValidHttpUrl = (val: string) => {
        if (val.length > (rules.maxLength ?? 500)) return false;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      };
      if (!field.isRequired) {
        return base.refine(val => val === "" || isValidHttpUrl(val), {
          message: `Enter a valid http(s) URL for ${label}.`,
        });
      }
      return base
        .refine(val => val.length > 0, { message: `${label} is required.` })
        .refine(isValidHttpUrl, {
          message: `Enter a valid http(s) URL for ${label}.`,
        });
    }

    case "phone": {
      const phonePattern = /^[+\d][\d\s().-]{5,30}$/;
      const minPhoneLen = rules.minLength ?? 7;
      const maxPhoneLen = rules.maxLength ?? 32;
      const base = z.preprocess(
        val => (val === undefined || val === null ? "" : val),
        z.string().trim(),
      );
      if (!field.isRequired) {
        return base.refine(
          val =>
            val === "" ||
            (val.length >= minPhoneLen &&
              val.length <= maxPhoneLen &&
              phonePattern.test(val)),
          { message: `Enter a valid phone number for ${label}.` },
        );
      }
      return base
        .refine(val => val.length >= minPhoneLen, {
          message: `${label} must be at least ${minPhoneLen} characters.`,
        })
        .refine(val => val.length <= maxPhoneLen, {
          message: `${label} is too long.`,
        })
        .refine(val => phonePattern.test(val), {
          message: `Enter a valid phone number for ${label}.`,
        });
    }

    case "country":
    case "textarea":
    case "text":
    default: {
      const maxLen =
        rules.maxLength ?? (field.fieldType === "textarea" ? 2000 : 250);
      let str = z
        .preprocess(
          val => (val === undefined || val === null ? "" : val),
          z.string().trim(),
        )
        .refine(val => val.length <= maxLen, {
          message: `${label} must be under ${maxLen} characters.`,
        });

      if (field.isRequired) {
        const minLen = Math.max(1, rules.minLength ?? 1);
        str = str.refine(val => val.length >= minLen, {
          message:
            minLen === 1
              ? `${label} is required.`
              : `${label} must be at least ${minLen} characters.`,
        });
      } else if (rules.minLength && rules.minLength > 0) {
        const minLen = rules.minLength;
        str = str.refine(val => val === "" || val.length >= minLen, {
          message: `${label} must be at least ${minLen} characters.`,
        });
      }

      if (rules.pattern) {
        try {
          const regex = new RegExp(rules.pattern);
          return str.refine(val => val === "" || regex.test(val), {
            message: rules.patternMessage || `${label} format is invalid.`,
          });
        } catch {
          // Ignore malformed admin regex safely
        }
      }
      return str;
    }
  }
}

export function buildRegistrationSubmissionSchema(
  fields: Array<{
    fieldKey: string;
    label: string;
    fieldType: FormFieldType;
    options: string[];
    isRequired: boolean;
    validationRules?: FormFieldValidationRules | null;
  }>,
) {
  const answerShape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    answerShape[field.fieldKey] = buildFieldZodSchema(field);
  }

  return z.object({
    answers: z.object(answerShape),
    consentAccepted: z.literal(true, {
      error: () =>
        "You must acknowledge the Privacy Policy and Terms of Participation before registering.",
    }),
    consentVersion: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .default(CONSENT_VERSION_CURRENT),
    source: z.string().trim().min(1).max(32).optional().default("web"),
  });
}

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  pending: "Pending review",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  waitlisted: "Waitlisted",
};
