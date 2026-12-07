export const PERMISSIONS = {
  COHORTS_READ: "cohorts.read",
  COHORTS_CREATE: "cohorts.create",
  COHORTS_UPDATE: "cohorts.update",
  COHORTS_PUBLISH: "cohorts.publish",
  REGISTRATIONS_READ: "registrations.read",
  REGISTRATIONS_EXPORT: "registrations.export",
  REGISTRATIONS_REVIEW: "registrations.review",
  ATTENDANCE_READ: "attendance.read",
  ATTENDANCE_MANAGE: "attendance.manage",
  ATTENDANCE_OVERRIDE: "attendance.override",
  DP_MANAGE: "dp.manage",
  CERTIFICATES_READ: "certificates.read",
  CERTIFICATES_ISSUE: "certificates.issue",
  CERTIFICATES_REVOKE: "certificates.revoke",
  PARTNERSHIPS_READ: "partnerships.read",
  PARTNERSHIPS_REVIEW: "partnerships.review",
  PARTNERSHIPS_PUBLISH: "partnerships.publish",
  PARTNERSHIPS_REFUND: "partnerships.refund",
  GALLERY_MANAGE: "gallery.manage",
  PEOPLE_MANAGE: "people.manage",
  COMMUNICATIONS_SEND: "communications.send",
  CONTENT_MANAGE: "content.manage",
  SETTINGS_MANAGE: "settings.manage",
  ADMINS_MANAGE: "admins.manage",
  AUDIT_READ: "audit.read",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export type PermissionDefinition = {
  key: PermissionKey;
  module: string;
  description: string;
};

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  { key: PERMISSIONS.COHORTS_READ, module: "cohorts", description: "View cohorts and operational overview" },
  { key: PERMISSIONS.COHORTS_CREATE, module: "cohorts", description: "Create new cohorts" },
  { key: PERMISSIONS.COHORTS_UPDATE, module: "cohorts", description: "Edit cohort configuration and details" },
  { key: PERMISSIONS.COHORTS_PUBLISH, module: "cohorts", description: "Publish, archive, or update cohort lifecycle status" },
  { key: PERMISSIONS.REGISTRATIONS_READ, module: "registrations", description: "View registration queues and participant profiles" },
  { key: PERMISSIONS.REGISTRATIONS_EXPORT, module: "registrations", description: "Export participant registration datasets" },
  { key: PERMISSIONS.REGISTRATIONS_REVIEW, module: "registrations", description: "Approve or reject participant registrations" },
  { key: PERMISSIONS.ATTENDANCE_READ, module: "attendance", description: "View cohort attendance logs and metrics" },
  { key: PERMISSIONS.ATTENDANCE_MANAGE, module: "attendance", description: "Manage session check-ins and attendance codes" },
  { key: PERMISSIONS.ATTENDANCE_OVERRIDE, module: "attendance", description: "Override attendance status manually" },
  { key: PERMISSIONS.DP_MANAGE, module: "dp", description: "Configure cohort DP generator frames and assets" },
  { key: PERMISSIONS.CERTIFICATES_READ, module: "certificates", description: "View issued certificates and verification records" },
  { key: PERMISSIONS.CERTIFICATES_ISSUE, module: "certificates", description: "Issue participant certificates" },
  { key: PERMISSIONS.CERTIFICATES_REVOKE, module: "certificates", description: "Revoke issued participant certificates" },
  { key: PERMISSIONS.PARTNERSHIPS_READ, module: "partnerships", description: "View partnership inquiries and sponsors" },
  { key: PERMISSIONS.PARTNERSHIPS_REVIEW, module: "partnerships", description: "Review and approve partnership inquiries" },
  { key: PERMISSIONS.PARTNERSHIPS_PUBLISH, module: "partnerships", description: "Publish approved partners and showcase cards" },
  { key: PERMISSIONS.PARTNERSHIPS_REFUND, module: "partnerships", description: "Issue partnership payment refunds" },
  { key: PERMISSIONS.GALLERY_MANAGE, module: "gallery", description: "Curate and manage cohort gallery assets" },
  { key: PERMISSIONS.PEOPLE_MANAGE, module: "people", description: "Manage speakers, mentors, and team profiles" },
  { key: PERMISSIONS.COMMUNICATIONS_SEND, module: "communications", description: "Configure email settings and send communications" },
  { key: PERMISSIONS.CONTENT_MANAGE, module: "content", description: "Manage public site settings and partner/community links" },
  { key: PERMISSIONS.SETTINGS_MANAGE, module: "settings", description: "Manage global platform configuration" },
  { key: PERMISSIONS.ADMINS_MANAGE, module: "admins", description: "Manage administrator profiles, roles, and invitations" },
  { key: PERMISSIONS.AUDIT_READ, module: "audit", description: "Inspect append-only platform audit records" },
];

export const ROLE_KEYS = {
  SUPER_ADMIN: "super_admin",
  COHORT_MANAGER: "cohort_manager",
  REGISTRATION_MANAGER: "registration_manager",
  ATTENDANCE_MANAGER: "attendance_manager",
  CERTIFICATE_MANAGER: "certificate_manager",
  PARTNERSHIP_MANAGER: "partnership_manager",
  GALLERY_MANAGER: "gallery_manager",
  COMMUNICATIONS_MANAGER: "communications_manager",
} as const;

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS];

export type RoleSeedDefinition = {
  key: RoleKey;
  name: string;
  description: string;
  permissions: PermissionKey[];
};

const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map(p => p.key);

export const DEFAULT_ROLES: RoleSeedDefinition[] = [
  {
    key: ROLE_KEYS.SUPER_ADMIN,
    name: "Super Administrator",
    description: "Full administrative control across all I&I modules, RBAC, and audit logs.",
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    key: ROLE_KEYS.COHORT_MANAGER,
    name: "Cohort Manager",
    description: "Create, update, publish cohorts and manage cohort speakers and DP frames.",
    permissions: [
      PERMISSIONS.COHORTS_READ,
      PERMISSIONS.COHORTS_CREATE,
      PERMISSIONS.COHORTS_UPDATE,
      PERMISSIONS.COHORTS_PUBLISH,
      PERMISSIONS.PEOPLE_MANAGE,
      PERMISSIONS.DP_MANAGE,
    ],
  },
  {
    key: ROLE_KEYS.REGISTRATION_MANAGER,
    name: "Registration Manager",
    description: "Review, accept/reject, and export cohort participant registrations.",
    permissions: [
      PERMISSIONS.COHORTS_READ,
      PERMISSIONS.REGISTRATIONS_READ,
      PERMISSIONS.REGISTRATIONS_EXPORT,
      PERMISSIONS.REGISTRATIONS_REVIEW,
    ],
  },
  {
    key: ROLE_KEYS.ATTENDANCE_MANAGER,
    name: "Attendance Manager",
    description: "Manage attendance logs, check-in sessions, and overrides.",
    permissions: [
      PERMISSIONS.COHORTS_READ,
      PERMISSIONS.ATTENDANCE_READ,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ATTENDANCE_OVERRIDE,
    ],
  },
  {
    key: ROLE_KEYS.CERTIFICATE_MANAGER,
    name: "Certificate Manager",
    description: "Design, issue, and revoke cohort participant certificates.",
    permissions: [
      PERMISSIONS.COHORTS_READ,
      PERMISSIONS.CERTIFICATES_READ,
      PERMISSIONS.CERTIFICATES_ISSUE,
      PERMISSIONS.CERTIFICATES_REVOKE,
    ],
  },
  {
    key: ROLE_KEYS.PARTNERSHIP_MANAGER,
    name: "Partnership Manager",
    description: "Review, publish, and refund organisation partnerships.",
    permissions: [
      PERMISSIONS.PARTNERSHIPS_READ,
      PERMISSIONS.PARTNERSHIPS_REVIEW,
      PERMISSIONS.PARTNERSHIPS_PUBLISH,
      PERMISSIONS.PARTNERSHIPS_REFUND,
    ],
  },
  {
    key: ROLE_KEYS.GALLERY_MANAGER,
    name: "Gallery Manager",
    description: "Curate cohort media galleries and visual archives.",
    permissions: [PERMISSIONS.COHORTS_READ, PERMISSIONS.GALLERY_MANAGE],
  },
  {
    key: ROLE_KEYS.COMMUNICATIONS_MANAGER,
    name: "Communications Manager",
    description: "Send announcements, manage templates, and inspect delivery logs.",
    permissions: [
      PERMISSIONS.COHORTS_READ,
      PERMISSIONS.REGISTRATIONS_READ,
      PERMISSIONS.COMMUNICATIONS_SEND,
    ],
  },
];

export const ROLE_PERMISSION_MAP: Record<RoleKey, readonly PermissionKey[]> =
  DEFAULT_ROLES.reduce(
    (acc, role) => {
      acc[role.key] = role.permissions;
      return acc;
    },
    {} as Record<RoleKey, readonly PermissionKey[]>,
  );

export function hasPermission(
  grantedPermissions: readonly string[],
  required: PermissionKey,
): boolean {
  return grantedPermissions.includes(required);
}

export function hasAnyPermission(
  grantedPermissions: readonly string[],
  required: readonly PermissionKey[],
): boolean {
  if (required.length === 0) return true;
  return required.some(permission => grantedPermissions.includes(permission));
}

export type AdminSessionContext = {
  profileId: string;
  authUserId: string | null;
  legacyUserId: number | null;
  email: string;
  normalizedEmail: string;
  fullName: string;
  status: "invited" | "active" | "suspended";
  authSource: "supabase" | "legacy-bridge";
  roles: Array<{ id: string; key: string; name: string }>;
  permissions: PermissionKey[];
};
