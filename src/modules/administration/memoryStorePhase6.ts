import type {
  CertificateEligibilitySnapshotRecord,
  CertificateIssuanceJobRecord,
  CertificateRecord,
  CertificateTemplateRecord,
} from "../../shared/db/schema/iiPhase6";

export type Phase6MemorySlice = {
  certificateTemplates: CertificateTemplateRecord[];
  certificateEligibilitySnapshots: CertificateEligibilitySnapshotRecord[];
  certificates: CertificateRecord[];
  certificateIssuanceJobs: CertificateIssuanceJobRecord[];
};

export function createSeededPhase6Memory(): Phase6MemorySlice {
  return {
    certificateTemplates: [],
    certificateEligibilitySnapshots: [],
    certificates: [],
    certificateIssuanceJobs: [],
  };
}
