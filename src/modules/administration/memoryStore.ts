import crypto from "node:crypto";
import type {
  IiAdminInvitation,
  IiAdminPermission,
  IiAdminProfile,
  IiAdminRole,
  IiAuditLog,
} from "../../shared/db/schema/ii";
import { DEFAULT_ROLES, PERMISSION_CATALOG } from "./permissions";

export type MemoryRolePermission = { roleId: string; permissionId: string };
export type MemoryUserRole = {
  adminProfileId: string;
  roleId: string;
  assignedBy: string | null;
  assignedAt: Date;
};

export type IiMemoryStore = {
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

  return {
    seeded: true,
    profiles: [],
    roles,
    permissions,
    rolePermissions,
    userRoles: [],
    invitations: [],
    auditLogs: [],
  };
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
