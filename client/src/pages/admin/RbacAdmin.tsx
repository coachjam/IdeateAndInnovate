"use client";

import {
  Check,
  Clipboard,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { AdminSessionContext } from "@modules/administration/permissions";

type RoleRecord = {
  id: string;
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
};

type AdminProfileRecord = {
  id: string;
  email: string;
  fullName: string;
  status: "invited" | "active" | "suspended";
  lastLoginAt: string | null;
  createdAt: string;
  roles: Array<{ id: string; key: string; name: string }>;
  permissions: string[];
};

type ScopedInviteRecord = {
  id: string;
  email: string;
  roleIds: string[];
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export default function RbacAdmin({
  actor,
}: {
  actor: AdminSessionContext | null;
}) {
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [admins, setAdmins] = useState<AdminProfileRecord[]>([]);
  const [invitations, setInvitations] = useState<ScopedInviteRecord[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string[]>>({});
  const [savingProfileId, setSavingProfileId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleKeys, setInviteRoleKeys] = useState<string[]>([
    "cohort_manager",
  ]);
  const [inviteHours, setInviteHours] = useState("24");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState("");

  const loadRbac = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/rbac", {
        credentials: "include",
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to load RBAC configuration.");
      }
      setRoles(payload.roles || []);
      const profileList: AdminProfileRecord[] = payload.admins || [];
      setAdmins(profileList);
      setInvitations(payload.invitations || []);
      const drafts: Record<string, string[]> = {};
      for (const p of profileList) {
        drafts[p.id] = p.roles.map(r => r.key);
      }
      setRoleDrafts(drafts);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load RBAC data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRbac();
  }, [loadRbac]);

  const toggleDraftRole = (profileId: string, roleKey: string) => {
    setRoleDrafts(prev => {
      const current = prev[profileId] || [];
      const next = current.includes(roleKey)
        ? current.filter(k => k !== roleKey)
        : [...current, roleKey];
      return { ...prev, [profileId]: next };
    });
  };

  const saveRoles = async (profileId: string) => {
    const selected = roleDrafts[profileId] || [];
    if (!selected.length) {
      toast.error("Select at least one role.");
      return;
    }
    setSavingProfileId(profileId);
    try {
      const response = await fetch("/api/admin/rbac", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "assign_roles",
          targetProfileId: profileId,
          roleKeys: selected,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to update roles.");
      }
      toast.success("Administrator roles updated.");
      await loadRbac();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update roles.",
      );
    } finally {
      setSavingProfileId(null);
    }
  };

  const toggleStatus = async (
    profileId: string,
    nextStatus: "active" | "suspended",
  ) => {
    setSavingProfileId(profileId);
    try {
      const response = await fetch("/api/admin/rbac", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "update_status",
          targetProfileId: profileId,
          status: nextStatus,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to update status.");
      }
      toast.success(
        nextStatus === "suspended"
          ? "Administrator suspended."
          : "Administrator reactivated.",
      );
      await loadRbac();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update status.",
      );
    } finally {
      setSavingProfileId(null);
    }
  };

  const createScopedInvite = async () => {
    if (!inviteEmail.trim() || !inviteRoleKeys.length) {
      toast.error("Provide an invitee email and at least one role.");
      return;
    }
    setCreatingInvite(true);
    try {
      const response = await fetch("/api/admin/rbac", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "create_invite",
          email: inviteEmail.trim(),
          roleKeys: inviteRoleKeys,
          expiresInHours: Number(inviteHours),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to create scoped invite.");
      }
      setGeneratedInviteUrl(payload.inviteUrl || "");
      setInviteEmail("");
      toast.success("Scoped administrator invitation created.");
      await loadRbac();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to create scoped invite.",
      );
    } finally {
      setCreatingInvite(false);
    }
  };

  const revokeInvite = async (invitationId: string) => {
    try {
      const response = await fetch("/api/admin/rbac", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "revoke_invite",
          invitationId,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to revoke invitation.");
      }
      toast.success("Invitation revoked.");
      await loadRbac();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to revoke invitation.",
      );
    }
  };

  if (loading) {
    return (
      <div className="ii-text-subtle flex items-center gap-3 py-8 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading RBAC governance…
      </div>
    );
  }

  return (
    <div className="mt-10 space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em]">
            <KeyRound className="h-4 w-4" /> Role-based access control (ii schema)
          </div>
          <h2 className="ii-heading font-display mt-2 text-xl font-semibold">
            RBAC Profiles &amp; Scoped Roles
          </h2>
          <p className="ii-text-muted mt-1 text-sm leading-6">
            Assign least-privilege roles to administrators or suspend compromised accounts without altering legacy records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRbac()}
          className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium"
        >
          <RefreshCw className="h-4 w-4" /> Refresh RBAC
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {admins.map(profile => {
          const draft = roleDrafts[profile.id] || [];
          const isSelf = actor?.profileId === profile.id;
          const isBusy = savingProfileId === profile.id;

          return (
            <div key={profile.id} className="glass rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="ii-heading font-display flex items-center gap-2 text-base font-semibold">
                    <ShieldCheck className="ii-text-accent h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {profile.fullName || profile.email}
                    </span>
                  </div>
                  <div className="ii-text-subtle mt-1 break-all text-xs">
                    {profile.email}
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${
                    profile.status === "active"
                      ? "ii-status-success"
                      : profile.status === "suspended"
                        ? "ii-status-danger"
                        : "ii-status-info"
                  }`}
                >
                  {profile.status}
                </span>
              </div>

              <div className="mt-4">
                <div className="ii-text-subtle mb-2 text-xs uppercase tracking-wide">
                  Assigned roles
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {roles.map(role => {
                    const checked = draft.includes(role.key);
                    return (
                      <label
                        key={role.id}
                        className={`ii-border flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                          checked
                            ? "ii-surface-subtle ii-text font-medium"
                            : "ii-text-muted hover:bg-[var(--ii-surface-subtle)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftRole(profile.id, role.key)}
                          className="accent-[#051E6A] dark:accent-[#CEDAFF]"
                        />
                        <span className="truncate">{role.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="ii-text-subtle text-xs">
                  {profile.permissions.length} granted permission
                  {profile.permissions.length === 1 ? "" : "s"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isSelf && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void toggleStatus(
                          profile.id,
                          profile.status === "suspended" ? "active" : "suspended",
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 ${
                        profile.status === "suspended"
                          ? "ii-status-success"
                          : "ii-status-danger"
                      }`}
                    >
                      {profile.status === "suspended" ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Reactivate
                        </>
                      ) : (
                        <>
                          <UserX className="h-3.5 w-3.5" /> Suspend
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void saveRoles(profile.id)}
                    className="ii-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Save roles
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <Link2 className="ii-text-accent h-5 w-5" />
          <h3 className="ii-heading font-display text-base font-semibold">
            Create role-scoped admin invite
          </h3>
        </div>
        <p className="ii-text-muted mt-1 text-sm">
          Invite an administrator directly with pre-scoped RBAC roles stored in <code className="text-xs">ii.admin_invitations</code>.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-[1.4fr_auto_auto]">
          <input
            type="email"
            value={inviteEmail}
            onChange={e => setInviteEmail(e.target.value)}
            placeholder="invitee@aurelith.dev"
            className="ii-input rounded-xl px-4 py-3 text-sm"
          />
          <select
            value={inviteHours}
            onChange={e => setInviteHours(e.target.value)}
            aria-label="Invite expiration hours"
            className="ii-input rounded-xl px-4 py-3 text-sm"
          >
            <option value="1">1 hour</option>
            <option value="6">6 hours</option>
            <option value="24">24 hours</option>
            <option value="72">3 days</option>
            <option value="168">7 days</option>
          </select>
          <button
            type="button"
            disabled={creatingInvite}
            onClick={() => void createScopedInvite()}
            className="ii-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50"
          >
            {creatingInvite ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            Create scoped invite
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {roles.map(role => {
            const active = inviteRoleKeys.includes(role.key);
            return (
              <button
                key={role.id}
                type="button"
                onClick={() =>
                  setInviteRoleKeys(prev =>
                    prev.includes(role.key)
                      ? prev.filter(k => k !== role.key)
                      : [...prev, role.key],
                  )
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "ii-btn-primary border-transparent"
                    : "ii-border ii-text-muted hover:bg-[var(--ii-surface-subtle)]"
                }`}
              >
                {role.name}
              </button>
            );
          })}
        </div>

        {generatedInviteUrl && (
          <div className="ii-status-success mt-4 rounded-xl border p-4">
            <div className="text-xs font-semibold uppercase tracking-wide">
              Single-use scoped invite link
            </div>
            <div className="ii-text mt-1 break-all text-xs">
              {generatedInviteUrl}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(generatedInviteUrl);
                toast.success("Invite link copied.");
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
            >
              <Clipboard className="h-3.5 w-3.5" /> Copy invite URL
            </button>
          </div>
        )}

        {invitations.length > 0 && (
          <div className="ii-border mt-6 overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-xs">
              <thead className="ii-surface-subtle ii-text-subtle uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3">Invitee</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="ii-divide divide-y">
                {invitations.map(inv => {
                  const expired = new Date(inv.expiresAt).getTime() <= Date.now();
                  const state = inv.acceptedAt
                    ? "Accepted"
                    : inv.revokedAt
                      ? "Revoked"
                      : expired
                        ? "Expired"
                        : "Active";
                  return (
                    <tr key={inv.id}>
                      <td className="ii-text px-4 py-3 font-medium">
                        {inv.email}
                      </td>
                      <td className="ii-text-muted px-4 py-3">
                        {new Date(inv.expiresAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            state === "Active"
                              ? "ii-status-success"
                              : state === "Revoked"
                                ? "ii-status-danger"
                                : "ii-status-neutral"
                          }`}
                        >
                          {state}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {state === "Active" && (
                          <button
                            type="button"
                            onClick={() => void revokeInvite(inv.id)}
                            className="ii-status-danger rounded-lg border px-2.5 py-1 font-medium"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert className="ii-text-accent h-5 w-5" />
          <h3 className="ii-heading font-display text-base font-semibold">
            Baseline Role Permission Matrix
          </h3>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map(role => (
            <div
              key={role.id}
              className="ii-surface-subtle ii-border rounded-xl border p-4"
            >
              <div className="ii-heading font-display text-sm font-semibold">
                {role.name}
              </div>
              <p className="ii-text-subtle mt-1 text-xs leading-5">
                {role.description}
              </p>
              <div className="ii-text-accent mt-3 text-xs font-medium">
                {role.permissions.length} permission
                {role.permissions.length === 1 ? "" : "s"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
