import type {
  CentralGalleryItemRecord,
  CohortMediaRecord,
  DpGenerationRequestRecord,
  DpTemplateRecord,
  MediaAssetRecord,
} from "../../shared/db/schema/iiPhase5";

export type Phase5MemorySlice = {
  mediaAssets: MediaAssetRecord[];
  cohortMedia: CohortMediaRecord[];
  centralGalleryItems: CentralGalleryItemRecord[];
  dpTemplates: DpTemplateRecord[];
  dpGenerationRequests: DpGenerationRequestRecord[];
};

export function createSeededPhase5Memory(): Phase5MemorySlice {
  return {
    mediaAssets: [],
    cohortMedia: [],
    centralGalleryItems: [],
    dpTemplates: [],
    dpGenerationRequests: [],
  };
}
