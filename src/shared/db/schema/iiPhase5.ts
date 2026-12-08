import type { UploadPurpose } from "../../../shared/media/cloudinary";

export type PlacementCoordinates = {
  portrait: {
    x: number;
    y: number;
    width: number;
    height: number;
    shape: "square" | "circle";
    objectFit: "cover" | "contain";
    borderRadius: number;
  };
  name: {
    x: number;
    y: number;
    maxWidth: number;
    fontFamily: string;
    fontSizeRatio: number;
    fontWeight: string;
    color: string;
    align: "left" | "center" | "right";
    uppercase: boolean;
  };
};

export const DEFAULT_PLACEMENT_CONFIG: PlacementCoordinates = {
  portrait: {
    x: 0.15,
    y: 0.20,
    width: 0.70,
    height: 0.50,
    shape: "square",
    objectFit: "cover",
    borderRadius: 24,
  },
  name: {
    x: 0.50,
    y: 0.78,
    maxWidth: 0.85,
    fontFamily: "Inter",
    fontSizeRatio: 0.045,
    fontWeight: "700",
    color: "#ffffff",
    align: "center",
    uppercase: true,
  },
};

export type MediaAssetRecord = {
  id: string;
  provider: string;
  providerAssetId: string;
  resourceType: "image" | "video";
  format: string;
  secureUrl: string;
  width: number | null;
  height: number | null;
  bytes: number;
  altText: string | null;
  uploadPurpose: UploadPurpose;
  moderationState: "pending" | "approved" | "rejected" | "archived";
  uploadedByAdminId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CohortMediaRecord = {
  id: string;
  cohortId: string;
  mediaAssetId: string;
  title: string | null;
  caption: string | null;
  description: string | null;
  displayOrder: number;
  isPublished: boolean;
  publishedAt: Date | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CentralGalleryItemRecord = {
  id: string;
  cohortMediaId: string;
  displayOrder: number;
  isPublished: boolean;
  featuredNote: string | null;
  addedBy: string | null;
  createdAt: Date;
};

export type DpTemplateRecord = {
  id: string;
  cohortId: string;
  versionNumber: number;
  name: string;
  templateAssetId: string;
  canvasWidth: number;
  canvasHeight: number;
  placementConfig: PlacementCoordinates;
  defaultShareText: string;
  isPublished: boolean;
  isActive: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DpGenerationRequestRecord = {
  id: string;
  cohortId: string;
  dpTemplateId: string;
  registrationId: string | null;
  displayName: string;
  sourcePortraitAssetId: string;
  generatedAssetId: string | null;
  status: "queued" | "completed" | "failed";
  errorMessage: string | null;
  requestIpHash: string | null;
  createdAt: Date;
  completedAt: Date | null;
};
