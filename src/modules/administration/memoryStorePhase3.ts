import type {
  IiOutboxEvent,
  IiParticipant,
  IiRegistration,
  IiRegistrationAnswer,
  IiRegistrationFormField,
  IiRegistrationFormVersion,
} from "../../shared/db/schema/ii";
import { DEFAULT_COHORT_FORM_FIELDS } from "../registrations/schemas";

export type Phase3MemorySlice = {
  participants: IiParticipant[];
  registrations: IiRegistration[];
  registrationFormVersions: IiRegistrationFormVersion[];
  registrationFormFields: IiRegistrationFormField[];
  registrationAnswers: IiRegistrationAnswer[];
  outboxEvents: IiOutboxEvent[];
};

const COHORT_1_ID = "c1000000-0000-4000-8000-000000000001";
const COHORT_1_FORM_VERSION_1_ID = "f3000000-0000-4000-8000-000000000001";

export function createSeededPhase3Memory(): Phase3MemorySlice {
  const now = new Date();

  const initialFormVersion: IiRegistrationFormVersion = {
    id: COHORT_1_FORM_VERSION_1_ID,
    cohortId: COHORT_1_ID,
    versionNumber: 1,
    status: "published",
    publishedAt: now,
    createdBy: null,
    createdAt: now,
  };

  const initialFields: IiRegistrationFormField[] = DEFAULT_COHORT_FORM_FIELDS.map(
    (field, idx) => ({
      id: `ff300000-0000-4000-8000-00000000000${idx + 1}`,
      formVersionId: COHORT_1_FORM_VERSION_1_ID,
      fieldKey: field.fieldKey,
      label: field.label,
      fieldType: field.fieldType,
      placeholder: field.placeholder,
      helpText: field.helpText,
      options: field.options,
      isRequired: field.isRequired,
      validationRules: field.validationRules,
      displayOrder: field.displayOrder,
    }),
  );

  return {
    participants: [],
    registrations: [],
    registrationFormVersions: [initialFormVersion],
    registrationFormFields: initialFields,
    registrationAnswers: [],
    outboxEvents: [],
  };
}
