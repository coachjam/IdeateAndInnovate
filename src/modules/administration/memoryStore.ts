import crypto from "node:crypto";
import type {
  IiAdminInvitation,
  IiAdminPermission,
  IiAdminProfile,
  IiAdminRole,
  IiAuditLog,
} from "../../shared/db/schema/ii";
import { DEFAULT_ROLES, PERMISSION_CATALOG } from "./permissions";
import {
  createSeededPhase2Memory,
  type Phase2MemorySlice,
} from "./memoryStorePhase2";
import {
  createSeededPhase3Memory,
  type Phase3MemorySlice,
} from "./memoryStorePhase3";
import {
  createSeededPhase4Memory,
  type Phase4MemorySlice,
} from "./memoryStorePhase4";
import {
  createSeededPhase5Memory,
  type Phase5MemorySlice,
} from "./memoryStorePhase5";
import {
  createSeededPhase6Memory,
  type Phase6MemorySlice,
} from "./memoryStorePhase6";

export type MemoryRolePermission = { roleId: string; permissionId: string };
export type MemoryUserRole = {
  adminProfileId: string;
  roleId: string;
  assignedBy: string | null;
  assignedAt: Date;
};

export type IiMemoryStore = Phase2MemorySlice &
  Phase3MemorySlice &
  Phase4MemorySlice &
  Phase5MemorySlice &
  Phase6MemorySlice & {
    seeded: boolean;
  profiles: IiAdminProfile[];
  roles: IiAdminRole[];
  permissions: IiAdminPermission[];
  rolePermissions: MemoryRolePermission[];
  userRoles: MemoryUserRole[];
  invitations: IiAdminInvitation[];
  auditLogs: IiAuditLog[];
};

const globalForIiMemory = globalThis as typeof globalThis & {
  __iiPhase1MemoryStore?: IiMemoryStore;
};

function createSeededMemoryStore(): IiMemoryStore {
  const now = new Date();
  const permissions: IiAdminPermission[] = PERMISSION_CATALOG.map(p => ({
    id: crypto.randomUUID(),
    key: p.key,
    module: p.module,
    description: p.description,
  }));

  const permissionIdByKey = new Map(permissions.map(p => [p.key, p.id]));

  const roles: IiAdminRole[] = DEFAULT_ROLES.map(r => ({
    id: crypto.randomUUID(),
    key: r.key,
    name: r.name,
    description: r.description,
    isSystem: true,
    createdAt: now,
    updatedAt: now,
  }));

  const roleIdByKey = new Map(roles.map(r => [r.key, r.id]));
  const rolePermissions: MemoryRolePermission[] = [];

  for (const role of DEFAULT_ROLES) {
    const roleId = roleIdByKey.get(role.key);
    if (!roleId) continue;
    for (const permKey of role.permissions) {
      const permissionId = permissionIdByKey.get(permKey);
      if (permissionId) {
        rolePermissions.push({ roleId, permissionId });
      }
    }
  }

  const memory = {
    seeded: true,
    profiles: [],
    roles,
    permissions,
    rolePermissions,
    userRoles: [],
    invitations: [],
    auditLogs: [],
    ...createSeededPhase2Memory(),
    ...createSeededPhase3Memory(),
    ...createSeededPhase4Memory(),
    ...createSeededPhase5Memory(),
    ...createSeededPhase6Memory(),
  };
  memory.siteSettings.supportEmail = "support@aurelith.dev";
  return memory;
}

export function getIiMemoryStore(): IiMemoryStore {
  if (!globalForIiMemory.__iiPhase1MemoryStore) {
    globalForIiMemory.__iiPhase1MemoryStore = createSeededMemoryStore();
  }
  return globalForIiMemory.__iiPhase1MemoryStore;
}

export function resetIiMemoryStoreForTests(): void {
  globalForIiMemory.__iiPhase1MemoryStore = createSeededMemoryStore();
}
