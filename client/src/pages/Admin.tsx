"use client";

import { trpc } from "@/lib/trpc";
import {
  Award,
  BarChart3,
  Bell,
  BellRing,
  CalendarDays,
  Camera,
  Check,
  Clipboard,
  FileClock,
  FileText,
  Globe,
  ImageIcon,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Mic,
  PanelLeft,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  hasAnyPermission,
  hasPermission,
  PERMISSIONS,
  type AdminSessionContext,
  type PermissionKey,
} from "@modules/administration/permissions";
import { BrandLogo } from "@/components/BrandLogo";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import { ThemeToggle } from "@/components/ThemeToggle";
import AttendanceAdmin from "./admin/AttendanceAdmin";
import AuditRecordsAdmin from "./admin/AuditRecordsAdmin";
import CertificatesAdminWorkspace from "./admin/CertificatesAdminWorkspace";
import CohortsV2Admin from "./admin/CohortsV2Admin";
import DpStudioAdmin from "./admin/DpStudioAdmin";
import FacesAdmin from "./admin/FacesAdmin";
import GalleryAdmin from "./admin/GalleryAdmin";
import InboxAdmin from "./admin/InboxAdmin";
import PlatformSettingsAdmin from "./admin/PlatformSettingsAdmin";
import RbacAdmin from "./admin/RbacAdmin";
import RegistrationsV2Admin from "./admin/RegistrationsV2Admin";
import RemindersAdmin from "./admin/RemindersAdmin";
import ProgramOverview from "./admin/ProgramOverview";
import { downloadCsv, registrationsCsv } from "@/lib/csv";
import ProgramsAdmin from "./admin/ProgramsAdmin";
import SiteAdmin from "./admin/SiteAdmin";
import SiteContentV2Admin from "./admin/SiteContentV2Admin";
import SpeakersAdmin from "./admin/SpeakersAdmin";
import CommunicationsDeliveriesAdmin from "./admin/CommunicationsDeliveriesAdmin";
import CommunicationsTemplatesAdmin from "./admin/CommunicationsTemplatesAdmin";
import { MailComposer } from "../components/mail-composer/MailComposer";
import { renderTemplatePreview } from "../components/mail-composer/email";
import { ComposerPopup, EMAIL_BRANDING, useAdminMailServices } from "../components/mail-composer/useAdminMail";

export default function Admin({
  initialUser,
  initialAdminContext,
}: {
  initialUser?: any;
  initialAdminContext?: AdminSessionContext | null;
}) {
  const { user, loading, logout } = useAdminAuth(initialUser);
  const [adminContext, setAdminContext] = useState<AdminSessionContext | null>(
    initialAdminContext ?? null,
  );
  const [tab, setTab] = useState("dashboard");

  useEffect(() => {
    if (initialAdminContext) {
      setAdminContext(initialAdminContext);
      return;
    }
    if (!user || user.role !== "admin") return;
    let active = true;
    fetch("/api/admin/rbac", { credentials: "include" })
      .then(res => (res.ok ? res.json() : null))
      .then(payload => {
        if (active && payload?.ok && payload.me) {
          setAdminContext(payload.me);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialAdminContext, user]);

  if (loading) {
    return (
      <div className="ii-page-shell grid-lines grid min-h-screen place-items-center">
        <Loader2 className="ii-text-accent h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (adminContext && adminContext.status !== "active") {
    return <AdminAccessGate suspended />;
  }

  if (!adminContext && (!user || user.role !== "admin")) {
    return <AdminAccessGate signedInNonAdmin={Boolean(user)} />;
  }

  return (
    <AdminShell
      tab={tab}
      setTab={setTab}
      user={user || { name: adminContext?.fullName, email: adminContext?.email }}
      adminContext={adminContext}
      logout={logout}
    />
  );
}

function useAdminAuth(initialUser?: any) {
  const router = useRouter();
  const { data: user, isLoading } = trpc.auth.me.useQuery(undefined, {
    initialData: initialUser,
  });
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      router.push("/auth");
      router.refresh();
    },
  });
  return { user, loading: !initialUser && isLoading, logout: () => logoutMutation.mutate() };
}

async function showRegistrationNotification(notification: any) {
  if (!(typeof window !== "undefined" && "Notification" in window) || Notification.permission !== "granted" || !notification.registrationId) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(notification.title, {
      body: notification.body,
      icon: "/logo.png",
      badge: "/favicon.png",
      tag: `registration-${notification.registrationId}`,
      requireInteraction: true,
      data: { url: "/admin", registrationId: notification.registrationId },
      actions: [
        { action: "accept", title: "Accept" },
        { action: "reject", title: "Reject" },
      ],
    } as any);
  } catch (error) {
    console.warn("Could not show registration notification", error);
  }
}

type AdminNavItem = {
  id: string;
  label: string;
  icon: any;
  requiredPermissions?: PermissionKey[];
};

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, requiredPermissions: [PERMISSIONS.COHORTS_READ] },
  { id: "requests", label: "Registrations", icon: Users, requiredPermissions: [PERMISSIONS.REGISTRATIONS_READ] },
  { id: "programs", label: "Cohorts", icon: CalendarDays, requiredPermissions: [PERMISSIONS.COHORTS_READ] },
  { id: "attendance", label: "Attendance", icon: QrCode, requiredPermissions: [PERMISSIONS.ATTENDANCE_READ] },
  { id: "dp-studio", label: "DP studio", icon: Camera, requiredPermissions: [PERMISSIONS.DP_MANAGE] },
  { id: "certificates", label: "Certificates", icon: Award, requiredPermissions: [PERMISSIONS.CERTIFICATES_READ] },
  { id: "speakers", label: "Faces of I&I", icon: Mic, requiredPermissions: [PERMISSIONS.PEOPLE_MANAGE] },
  { id: "gallery", label: "Gallery", icon: ImageIcon, requiredPermissions: [PERMISSIONS.GALLERY_MANAGE] },
  { id: "site", label: "Site content", icon: Globe, requiredPermissions: [PERMISSIONS.CONTENT_MANAGE] },
  { id: "inbox", label: "Inbox & partners", icon: Inbox, requiredPermissions: [PERMISSIONS.PARTNERSHIPS_READ, PERMISSIONS.CONTENT_MANAGE] },
  { id: "email", label: "Communications", icon: Mail, requiredPermissions: [PERMISSIONS.COMMUNICATIONS_SEND] },
  { id: "settings", label: "Platform settings", icon: Settings, requiredPermissions: [PERMISSIONS.SETTINGS_MANAGE] },
  { id: "admins", label: "Manage admins", icon: ShieldCheck, requiredPermissions: [PERMISSIONS.ADMINS_MANAGE] },
  { id: "invites", label: "Legacy invites", icon: Link2, requiredPermissions: [PERMISSIONS.ADMINS_MANAGE] },
  { id: "audit", label: "Audit records", icon: FileClock, requiredPermissions: [PERMISSIONS.AUDIT_READ] },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "account", label: "Account", icon: UserCog },
];

function AdminShell({
  tab,
  setTab,
  user,
  adminContext,
  logout,
}: {
  tab: string;
  setTab: (x: string) => void;
  user: any;
  adminContext: AdminSessionContext | null;
  logout: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cohortsLegacyMode, setCohortsLegacyMode] = useState(false);
  const [registrationsLegacyMode, setRegistrationsLegacyMode] = useState(false);
  const [facesLegacyMode, setFacesLegacyMode] = useState(false);
  const [contentLegacyMode, setContentLegacyMode] = useState(false);
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && localStorage.getItem("admin-sidebar-collapsed") === "true");
  const notifications = trpc.admin.notifications.useQuery(undefined, { refetchInterval: 15000 });
  const updateNotificationStatus = trpc.admin.updateStatus.useMutation({ onSuccess: () => notifications.refetch() });
  const mutateNotificationStatusRef = useRef(updateNotificationStatus.mutate);
  mutateNotificationStatusRef.current = updateNotificationStatus.mutate;
  const seenNotifications = useRef<Set<number> | null>(null);

  useEffect(() => {
    localStorage.setItem("admin-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const rows = notifications.data || [];
    if (seenNotifications.current === null) {
      seenNotifications.current = new Set(rows.map((row: any) => row.id));
      return;
    }
    const fresh = rows.filter((row: any) => !seenNotifications.current!.has(row.id) && row.registrationId);
    rows.forEach((row: any) => seenNotifications.current!.add(row.id));
    fresh.forEach(showRegistrationNotification);
  }, [notifications.data]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type !== "REGISTRATION_NOTIFICATION_ACTION" || !data.registrationId || !(["accept", "reject"] as string[]).includes(data.action)) return;
      mutateNotificationStatusRef.current({ id: Number(data.registrationId), status: data.action === "accept" ? "ACCEPTED" : "REJECTED" });
    };
    navigator.serviceWorker?.addEventListener("message", handleMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get("notificationAction");
    const id = params.get("registrationId");
    if (id && (["accept", "reject"] as string[]).includes(action || "")) {
      mutateNotificationStatusRef.current({ id: Number(id), status: action === "accept" ? "ACCEPTED" : "REJECTED" });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const items = adminContext
    ? ADMIN_NAV_ITEMS.filter(
        item =>
          !item.requiredPermissions ||
          hasAnyPermission(adminContext.permissions, item.requiredPermissions),
      )
    : ADMIN_NAV_ITEMS;

  const activeTab = items.some(item => item.id === tab) ? tab : (items[0]?.id ?? "account");
  const primaryRoleName = adminContext?.roles[0]?.name || "Administrator";

  return (
    <div className="ii-page-shell min-h-screen">
      <aside className={`ii-sidebar-surface fixed inset-y-0 left-0 z-30 flex flex-col overflow-hidden border-r backdrop-blur-xl transition-all duration-200 lg:translate-x-0 ${collapsed ? "w-16 p-2.5" : "w-72 p-5"} ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className={`flex shrink-0 items-center ${collapsed ? "justify-center border-b-0 pb-0" : "ii-border gap-3 border-b pb-6"}`}>
          <div className="ii-border h-10 w-10 shrink-0 overflow-hidden rounded-xl border">
            <BrandLogo className="h-full w-full" alt="IDEATE & INNOVATE" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="ii-heading ii-brand-text font-display truncate text-xs font-semibold tracking-[.12em]">IDEATE &amp; INNOVATE</div>
              <div className="ii-text-subtle text-[10px] uppercase tracking-[.2em]">Admin console</div>
            </div>
          )}
        </div>
        <div className="group/collapse relative mt-4 shrink-0">
          <button
            onClick={() => setCollapsed(value => !value)}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
            className={`ii-text-muted flex w-full items-center rounded-xl p-3 text-sm transition hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)] ${collapsed ? "justify-center" : "gap-3"}`}
          >
            <PanelLeft className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Collapse</span>}
          </button>
          {collapsed && (
            <div className="ii-border absolute left-12 top-0 z-50 hidden w-56 rounded-xl border bg-[var(--popover)] p-2 shadow-2xl group-hover/collapse:block">
              {items.map(item => (
                <button
                  key={item.id}
                  onClick={() => { setTab(item.id); setMobileOpen(false); }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${activeTab === item.id ? "ii-btn-primary" : "ii-text-muted hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"}`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <nav className="mt-4 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {items.map(item => (
            <button
              key={item.id}
              onClick={() => { setTab(item.id); setMobileOpen(false); }}
              title={item.label}
              aria-label={item.label}
              className={`flex w-full items-center rounded-xl py-2.5 text-left text-sm font-medium transition ${collapsed ? "justify-center px-2" : "gap-3 px-4"} ${activeTab === item.id ? "ii-btn-primary" : "ii-text-muted hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"}`}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          ))}
        </nav>
        {collapsed ? (
          <button
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="ii-text-muted mt-3 flex shrink-0 items-center justify-center rounded-xl p-2.5 transition hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <div className="ii-surface-subtle ii-border mt-4 shrink-0 rounded-2xl border p-4">
            <div className="ii-text-subtle text-xs">Signed in as</div>
            <div className="ii-text mt-1 truncate text-sm font-medium">{user?.name || user?.email || "Administrator"}</div>
            <div className="ii-text-accent mt-1 truncate text-[11px] font-medium">{primaryRoleName}</div>
            <button onClick={logout} className="ii-text-muted mt-3 flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)]">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        )}
      </aside>
      <div className={`transition-[padding] duration-200 ${collapsed ? "lg:pl-16" : "lg:pl-72"}`}>
        <header className="ii-header-surface sticky top-0 z-20 flex h-16 items-center justify-between border-b px-4 backdrop-blur sm:px-8">
          <button className="ii-text rounded-lg p-2 hover:bg-[var(--ii-surface-subtle)] lg:hidden" onClick={() => setMobileOpen(v => !v)} aria-label="Toggle navigation">
            <Menu className="h-5 w-5" />
          </button>
          <div className="ii-text-subtle hidden text-sm lg:block">
            Operations / <span className="ii-text font-medium">{items.find(x => x.id === activeTab)?.label}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="ii-border ii-surface-subtle ii-text-muted hidden rounded-md border px-2.5 py-1 text-xs font-medium sm:inline-block">
              {primaryRoleName}
            </span>
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-8">
          {activeTab === "dashboard" && <><Dashboard /><ProgramOverview /></>}
          {activeTab === "programs" && (
            <div className="space-y-6">
              <div className="ii-surface-subtle ii-border flex w-fit gap-1 rounded-xl border p-1">
                <button
                  type="button"
                  onClick={() => setCohortsLegacyMode(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${!cohortsLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Cohorts v2 (/cohorts)
                </button>
                <button
                  type="button"
                  onClick={() => setCohortsLegacyMode(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${cohortsLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Legacy Programs (/programs)
                </button>
              </div>
              {cohortsLegacyMode ? (
                <ProgramsAdmin />
              ) : (
                <CohortsV2Admin
                  canCreate={adminContext ? hasPermission(adminContext.permissions, PERMISSIONS.COHORTS_CREATE) : true}
                  canPublish={adminContext ? hasPermission(adminContext.permissions, PERMISSIONS.COHORTS_PUBLISH) : true}
                />
              )}
            </div>
          )}
          {activeTab === "speakers" && (
            <div className="space-y-6">
              <div className="ii-surface-subtle ii-border flex w-fit gap-1 rounded-xl border p-1">
                <button
                  type="button"
                  onClick={() => setFacesLegacyMode(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${!facesLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Faces of I&amp;I (v2)
                </button>
                <button
                  type="button"
                  onClick={() => setFacesLegacyMode(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${facesLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Legacy Speakers
                </button>
              </div>
              {facesLegacyMode ? <SpeakersAdmin /> : <FacesAdmin />}
            </div>
          )}
          {activeTab === "site" && (
            <div className="space-y-6">
              <div className="ii-surface-subtle ii-border flex w-fit gap-1 rounded-xl border p-1">
                <button
                  type="button"
                  onClick={() => setContentLegacyMode(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${!contentLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Site Content &amp; FAQs (v2)
                </button>
                <button
                  type="button"
                  onClick={() => setContentLegacyMode(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${contentLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Legacy Community Links
                </button>
              </div>
              {contentLegacyMode ? <SiteAdmin /> : <SiteContentV2Admin />}
            </div>
          )}
          {activeTab === "settings" && <PlatformSettingsAdmin />}
          {activeTab === "inbox" && <InboxAdmin />}
          {activeTab === "requests" && (
            <div className="space-y-6">
              <div className="ii-surface-subtle ii-border flex w-fit gap-1 rounded-xl border p-1">
                <button
                  type="button"
                  onClick={() => setRegistrationsLegacyMode(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${!registrationsLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Cohort Registrations (v2)
                </button>
                <button
                  type="button"
                  onClick={() => setRegistrationsLegacyMode(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${registrationsLegacyMode ? "ii-btn-primary" : "ii-text-muted"}`}
                >
                  Legacy Registrations
                </button>
              </div>
              {registrationsLegacyMode ? (
                <Requests />
              ) : (
                <RegistrationsV2Admin
                  canReview={adminContext ? hasPermission(adminContext.permissions, PERMISSIONS.REGISTRATIONS_REVIEW) : true}
                  canExport={adminContext ? hasPermission(adminContext.permissions, PERMISSIONS.REGISTRATIONS_EXPORT) : true}
                />
              )}
            </div>
          )}
          {activeTab === "admins" && <Admins actor={adminContext} />}
          {activeTab === "email" && <EmailSettings />}
          {activeTab === "invites" && <Invites />}
          {activeTab === "audit" && <AuditRecordsAdmin />}
          {activeTab === "attendance" && (
            <AttendanceAdmin
              canManage={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.ATTENDANCE_MANAGE)
                  : true
              }
              canOverride={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.ATTENDANCE_OVERRIDE)
                  : true
              }
            />
          )}
          {activeTab === "dp-studio" && (
            <DpStudioAdmin
              canManage={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.DP_MANAGE)
                  : true
              }
            />
          )}
          {activeTab === "certificates" && (
            <CertificatesAdminWorkspace
              canIssue={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.CERTIFICATES_ISSUE)
                  : true
              }
              canRevoke={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.CERTIFICATES_REVOKE)
                  : true
              }
            />
          )}
          {activeTab === "gallery" && (
            <GalleryAdmin
              canManage={
                adminContext
                  ? hasPermission(adminContext.permissions, PERMISSIONS.GALLERY_MANAGE)
                  : true
              }
            />
          )}
          {activeTab === "notifications" && <StandaloneNotifications />}
          {activeTab === "account" && <AccountSettings user={user} />}
        </main>
      </div>
    </div>
  );
}

function ScopedModuleRoadmap({
  icon: Icon,
  eyebrow,
  title,
  description,
}: {
  icon: any;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <PageTitle icon={Icon} eyebrow={eyebrow} title={title} description={description} />
      <div className="glass mt-8 rounded-2xl p-6">
        <div className="ii-text-subtle text-xs uppercase tracking-wide">Access verified</div>
        <p className="ii-text-muted mt-2 max-w-2xl text-sm leading-6">
          Your administrator role grants permission to operate this module. Its domain tables and workflows are scheduled in the upcoming phase rollout and will mount directly inside this workspace.
        </p>
      </div>
    </div>
  );
}

function Dashboard() {
  const { data, isLoading, refetch } = trpc.admin.stats.useQuery();
  const [commTelemetry, setCommTelemetry] = useState<{
    totalQueued: number;
    totalDelivered: number;
    totalFailed: number;
    deadLetterJobs: number;
    deliverySuccessRate: number;
    averageProviderLatencyMs: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/communications/telemetry", { credentials: "include" })
      .then(res => (res.ok ? res.json() : null))
      .then(payload => {
        if (active && payload?.ok && payload.telemetry) {
          setCommTelemetry(payload.telemetry);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (isLoading) return <Loading text="Loading statistics…" />;
  const stats = [
    ["Total registrations", data?.total || 0, "ii-text"],
    ["Pending review", data?.pending || 0, "ii-text-accent"],
    ["Accepted", data?.accepted || 0, "text-emerald-700 dark:text-emerald-200"],
    ["Rejected", data?.rejected || 0, "text-rose-700 dark:text-rose-200"],
    ["Today", data?.today || 0, "text-sky-700 dark:text-sky-200"],
    ["This week", data?.week || 0, "text-sky-700 dark:text-sky-200"],
    ["This month", data?.month || 0, "text-sky-700 dark:text-sky-200"],
  ];
  return (
    <div>
      <PageTitle
        icon={BarChart3}
        eyebrow="Overview"
        title="Good to see you."
        description="A live pulse of student registrations and review activity."
        action={
          <button onClick={() => refetch()} className="ii-btn-secondary flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        }
      />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value, color]) => (
          <div key={label as string} className="glass rounded-2xl p-5">
            <div className="ii-text-subtle text-xs uppercase tracking-wide">{label}</div>
            <div className={`font-display mt-3 text-3xl font-semibold ${color}`}>{value}</div>
          </div>
        ))}
      </div>

      {/* Communications & Outbox Reliability Telemetry */}
      <div className="mt-8 rounded-2xl border border-[var(--ii-border)] bg-[var(--ii-surface-subtle)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ii-text-accent text-xs font-semibold uppercase tracking-wider">
              System Telemetry
            </div>
            <h2 className="ii-heading font-display mt-1 text-base font-semibold">
              Communications &amp; Durable Outbox Engine
            </h2>
          </div>
          {commTelemetry && commTelemetry.deadLetterJobs > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
              <span>{commTelemetry.deadLetterJobs} Dead-Letter Job{commTelemetry.deadLetterJobs === 1 ? "" : "s"} Alert</span>
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass rounded-xl p-4">
            <div className="ii-text-subtle text-xs uppercase tracking-wide">Delivery Success Rate</div>
            <div className="font-display mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-200">
              {commTelemetry ? `${commTelemetry.deliverySuccessRate}%` : "—"}
            </div>
            <div className="ii-text-subtle mt-1 text-xs">Brevo webhook verified</div>
          </div>
          <div className="glass rounded-xl p-4">
            <div className="ii-text-subtle text-xs uppercase tracking-wide">Delivered Messages</div>
            <div className="font-display mt-2 text-2xl font-bold ii-text">
              {commTelemetry?.totalDelivered ?? 0}
            </div>
            <div className="ii-text-subtle mt-1 text-xs">Delivered to recipient inbox</div>
          </div>
          <div className="glass rounded-xl p-4">
            <div className="ii-text-subtle text-xs uppercase tracking-wide">Outbox Processing / Queued</div>
            <div className="font-display mt-2 text-2xl font-bold text-sky-700 dark:text-sky-200">
              {commTelemetry?.totalQueued ?? 0}
            </div>
            <div className="ii-text-subtle mt-1 text-xs">Atomic lease claims</div>
          </div>
          <div className="glass rounded-xl p-4">
            <div className="ii-text-subtle text-xs uppercase tracking-wide">Dead-Letter / Failed</div>
            <div className={`font-display mt-2 text-2xl font-bold ${(commTelemetry?.deadLetterJobs ?? 0) > 0 ? "text-rose-700 dark:text-rose-200" : "ii-text-subtle"}`}>
              {(commTelemetry?.deadLetterJobs ?? 0) + (commTelemetry?.totalFailed ?? 0)}
            </div>
            <div className="ii-text-subtle mt-1 text-xs">Exhausted retry budget</div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Breakdown title="Registrations by country" data={data?.byCountry} />
        <Breakdown title="Registrations by class / level" data={data?.byClass} />
        <Breakdown title="Top schools" data={data?.bySchool} />
      </div>
    </div>
  );
}


function Breakdown({ title, data }: { title: string; data?: { name: string; value: number }[] }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h3 className="ii-heading font-display text-sm font-semibold">{title}</h3>
        <BarChart3 className="ii-text-accent h-4 w-4" />
      </div>
      <div className="mt-5 space-y-4">
        {(data || []).length ? (
          (data || []).map(row => (
            <div key={row.name}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="ii-text-muted truncate pr-4">{row.name}</span>
                <span className="ii-text font-medium">{row.value}</span>
              </div>
              <div className="ii-progress-track h-1.5 overflow-hidden rounded-full">
                <div className="ii-progress-fill h-full rounded-full" style={{ width: `${Math.max(8, Math.min(100, row.value * 18))}%` }} />
              </div>
            </div>
          ))
        ) : (
          <p className="ii-text-subtle text-sm">No registrations yet. Live breakdowns will appear here.</p>
        )}
      </div>
    </div>
  );
}

function Requests() {
  const [status, setStatus] = useState<any>("");
  const [search, setSearch] = useState("");
  const [programId, setProgramId] = useState("");
  const programList = trpc.admin.programs.useQuery();
  const utils = trpc.useUtils();
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; label: string } | null>(null);
  const q = trpc.admin.registrations.useQuery({ status: status || undefined, search: search || undefined, programId: programId ? Number(programId) : undefined });
  const update = trpc.admin.updateStatus.useMutation({ onSuccess: () => q.refetch() });
  const remove = trpc.admin.deleteRegistration.useMutation({ onSuccess: () => { setConfirmDelete(null); q.refetch(); } });

  return (
    <div>
      <PageTitle
        icon={Users}
        eyebrow="Review queue"
        title="Registrations"
        description="Every registration with the cohort(s) the person signed up for. People who registered for several cohorts show the others under their name."
      />
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <div className="ii-surface-subtle ii-border flex overflow-x-auto rounded-xl border p-1">
          {[["PENDING", "Pending"], ["ACCEPTED", "Accepted"], ["REJECTED", "Rejected"], ["", "All"]].map(([value, label]) => (
            <button key={label} onClick={() => setStatus(value)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${status === value ? "ii-btn-primary" : "ii-text-muted hover:text-[var(--ii-ink)]"}`}>
              {label}
            </button>
          ))}
        </div>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email, school…" className="ii-input min-w-0 flex-1 rounded-xl px-4 py-3 text-sm" />
        <select value={programId} onChange={e => setProgramId(e.target.value)} aria-label="Filter by cohort" className="ii-input rounded-xl px-3 py-3 text-sm sm:w-56">
          <option value="">All cohorts</option>
          {(programList.data || []).map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <button
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              const rows = await utils.admin.exportRegistrations.fetch({ status: status || undefined, search: search || undefined, programId: programId ? Number(programId) : undefined });
              downloadCsv(`registrations-${new Date().toISOString().slice(0, 10)}.csv`, registrationsCsv(rows));
            } catch {
              toast.error("Export failed. Please try again.");
            } finally {
              setExporting(false);
            }
          }}
          className="ii-btn-secondary whitespace-nowrap rounded-xl px-4 py-3 text-sm font-medium disabled:opacity-50"
        >
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      <div className="glass mt-6 overflow-x-auto rounded-2xl">
        <div className="ii-surface-subtle ii-text-subtle hidden grid-cols-[1.3fr_1.3fr_1fr_1.1fr_.9fr_auto] gap-4 px-5 py-3 text-xs uppercase tracking-wide md:grid">
          <span>Student</span><span>Cohorts</span><span>Contact</span><span>School</span><span>Level</span><span>Action</span>
        </div>
        {q.isLoading ? (
          <Loading text="Loading registrations…" />
        ) : !q.data?.length ? (
          <div className="ii-text-subtle p-12 text-center text-sm">No {status ? status.toLowerCase() : ""} registrations yet.</div>
        ) : (
          <div className="ii-divide divide-y">
            {q.data.map(r => (
              <div key={r.id} className="grid gap-3 px-5 py-5 md:grid-cols-[1.3fr_1.3fr_1fr_1.1fr_.9fr_auto] md:items-center">
                <div className="min-w-0">
                  <div className="ii-text font-medium">{r.firstName} {r.lastName}</div>
                  <div className="ii-text-subtle mt-1 text-xs">{new Date(r.createdAt).toLocaleString()}</div>
                </div>
                <div className="min-w-0 text-sm">
                  <span className="inline-block rounded-md border border-[#051E6A]/25 bg-white/80 px-2.5 py-1 text-xs font-medium text-[#020C32] dark:border-[#CEDAFF]/35 dark:bg-[#CEDAFF]/14 dark:text-[#F2F5FF]">
                    {(r as any).programTitle ?? "—"}
                  </span>
                  {q.data.filter((x: any) => x.email === r.email && x.id !== r.id).length > 0 && (
                    <div className="ii-text-subtle mt-2 text-xs">
                      Also: {q.data.filter((x: any) => x.email === r.email && x.id !== r.id).map((x: any) => x.programTitle ?? "—").join(", ")}
                    </div>
                  )}
                </div>
                <div className="ii-text-muted min-w-0 text-sm">
                  <div className="break-all">{r.email}</div>
                  <div className="mt-1 break-all">{r.countryCode} {r.whatsappNumber}</div>
                </div>
                <div className="ii-text-muted min-w-0 break-words text-sm">
                  {r.school}
                  <div className="ii-text-subtle mt-1 text-xs">{r.country}</div>
                </div>
                <div className="ii-text-muted text-sm">
                  {r.classLevel}
                  <div className={`mt-1 text-xs font-semibold ${r.status === "PENDING" ? "ii-text-accent" : r.status === "ACCEPTED" ? "text-emerald-700 dark:text-emerald-200" : "text-rose-700 dark:text-rose-200"}`}>
                    {r.status}
                  </div>
                </div>
                <div className="flex gap-2">
                  {r.status === "PENDING" && (
                    <>
                      <button disabled={update.isPending || remove.isPending} onClick={() => update.mutate({ id: r.id, status: "ACCEPTED" })} className="ii-status-success rounded-lg border p-2 hover:opacity-90" title="Accept">
                        <Check className="h-4 w-4" />
                      </button>
                      <button disabled={update.isPending || remove.isPending} onClick={() => update.mutate({ id: r.id, status: "REJECTED" })} className="ii-status-danger rounded-lg border p-2 hover:opacity-90" title="Reject">
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    disabled={update.isPending || remove.isPending}
                    onClick={() => setConfirmDelete({ id: r.id, label: `${r.firstName} ${r.lastName}'s registration` })}
                    className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium disabled:opacity-50"
                    title="Delete permanently"
                    aria-label={`Delete ${r.firstName} ${r.lastName}'s registration`}
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmActionDialog
        open={Boolean(confirmDelete)}
        title="Delete registration?"
        message={confirmDelete ? `Permanently delete ${confirmDelete.label}? This cannot be undone.` : ""}
        confirmLabel="Delete"
        busy={remove.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && remove.mutate({ id: confirmDelete.id })}
      />
    </div>
  );
}

function EmailSettings() {
  const [section, setSection] = useState<"setup" | "templates" | "deliveries" | "acceptance" | "general" | "reminders" | "logs">("setup");
  const q = trpc.admin.config.useQuery();
  const logs = trpc.admin.logs.useQuery({ limit: 50 });
  const saveTemplate = trpc.admin.saveTemplate.useMutation({ onSuccess: () => q.refetch() });
  const restore = trpc.admin.restoreDefault.useMutation({ onSuccess: () => q.refetch() });
  const saveConfig = trpc.admin.saveEmailConfig.useMutation({ onSuccess: () => q.refetch() });
  const test = trpc.admin.sendTestEmail.useMutation();
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [showAcceptanceEditor, setShowAcceptanceEditor] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [feedback, setFeedback] = useState("");
  const mail = useAdminMailServices(setFeedback);

  useEffect(() => {
    const c = q.data?.config, t = q.data?.template;
    if (c) {
      setSenderName(c.senderName);
      setSenderEmail(c.senderEmail);
      setReplyTo(c.replyTo || "");
    }
    if (t) {
      setSubject(t.subject);
      setBody(t.body);
      setHtmlBody(t.htmlBody || "");
    }
  }, [q.data]);

  const GENERAL_RECIPIENTS = "ii-general-email-recipients";
  const LEGACY_GENERAL_RECIPIENTS = "next-mind-general-email-recipients";
  useEffect(() => {
    try {
      const raw =
        localStorage.getItem(GENERAL_RECIPIENTS) ??
        localStorage.getItem(LEGACY_GENERAL_RECIPIENTS) ??
        "null";
      const g = JSON.parse(raw);
      if (Array.isArray(g)) setSelected(g);
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem(GENERAL_RECIPIENTS, JSON.stringify(selected));
  }, [selected]);

  const tabs = [
    ["setup", "Email setup"],
    ["templates", "Templates & Preview"],
    ["deliveries", "Deliveries & Outbox"],
    ["acceptance", "Acceptance email"],
    ["general", "General email"],
    ["reminders", "Reminders"],
    ["logs", "Email log"],
  ];

  return (
    <div>
      <PageTitle icon={Mail} eyebrow="Communication" title="Email centre" description="One central sender configuration powers acceptance, general, and system emails for every authorized administrator." />
      <div className="mt-7 flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setSection(id as typeof section)} className={`rounded-xl px-3 py-2 text-sm font-medium transition ${section === id ? "ii-btn-primary" : "ii-btn-secondary"}`}>
            {label}
          </button>
        ))}
      </div>
      {feedback && <div className="ii-status-info mt-5 rounded-xl border px-4 py-3 text-sm">{feedback}</div>}
      {section === "templates" && <CommunicationsTemplatesAdmin />}
      {section === "deliveries" && <CommunicationsDeliveriesAdmin />}
      {section === "setup" && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Panel title="Sender settings" icon={<Settings className="ii-text-accent h-5 w-5" />}>
            <div className="grid gap-4">
              <Field label="Sender name" value={senderName} onChange={setSenderName} placeholder="IDEATE & INNOVATE" />
              <Field label="Sender email" value={senderEmail} onChange={setSenderEmail} placeholder="hello@example.com" type="email" />
              <Field label="Reply-to email" value={replyTo} onChange={setReplyTo} placeholder="support@example.com" type="email" />
              <div className="ii-surface-subtle ii-border rounded-xl border p-4">
                <div className="ii-text flex items-center justify-between gap-4 text-sm">
                  <span>Brevo connection</span>
                  <strong className={(q.data?.config as any)?.brevoConfigured ? "text-emerald-700 dark:text-emerald-200" : "ii-text-accent"}>
                    {(q.data?.config as any)?.brevoConfigured ? "Connected" : "Not connected"}
                  </strong>
                </div>
                <p className="ii-text-subtle mt-2 text-xs leading-5">Emails send through Brevo. The API key lives in the deployment's environment variables (BREVO_API_KEY) — there's nothing to enter here.</p>
              </div>
              <button onClick={() => saveConfig.mutate({ senderName, senderEmail, replyTo, enabled: true })} disabled={saveConfig.isPending} className="ii-btn-primary rounded-xl px-4 py-3 font-semibold">
                {saveConfig.isPending ? "Saving…" : "Save sender settings"}
              </button>
            </div>
          </Panel>
          <Panel title="Test Brevo connection" icon={<RefreshCw className="ii-text-accent h-5 w-5" />}>
            <p className="ii-text-muted text-sm leading-6">Send a real test message through Brevo.</p>
            <div className="mt-5 grid gap-4">
              <Field label="Test recipient" value={testRecipient} onChange={setTestRecipient} placeholder="you@example.com" type="email" />
              <button
                onClick={async () => {
                  setFeedback("");
                  try {
                    await test.mutateAsync({ recipient: testRecipient });
                    setFeedback("Test email sent successfully.");
                  } catch (e: any) {
                    setFeedback(e.message || "Test email failed.");
                  }
                }}
                disabled={test.isPending}
                className="ii-btn-primary rounded-xl px-4 py-3 font-semibold"
              >
                {test.isPending ? "Sending…" : "Send test email"}
              </button>
            </div>
          </Panel>
        </div>
      )}
      {section === "acceptance" && (
        <div className="mt-6 grid gap-6 xl:grid-cols-[.8fr_1.2fr]">
          <Panel title="Acceptance email" icon={<FileText className="ii-text-accent h-5 w-5" />}>
            <div className="grid gap-4">
              <div>
                <div className="ii-text-subtle text-xs uppercase tracking-wide">Subject</div>
                <div className="ii-text mt-1 text-sm">{subject || "—"}</div>
              </div>
              <p className="ii-text-muted text-sm leading-6">Sent automatically when you accept a registration. The editor opens as a pop-up with a visual view and an HTML view, merge fields, images and attachments.</p>
              <div>
                <button onClick={() => { setEditorKey(k => k + 1); setShowAcceptanceEditor(true); }} className="ii-btn-primary rounded-xl px-4 py-3 font-semibold">
                  Edit acceptance email
                </button>
              </div>
            </div>
          </Panel>
          <Panel title="Preview" icon={<Sparkles className="ii-text-accent h-5 w-5" />}>
            <iframe title="Acceptance email preview" sandbox="" srcDoc={renderTemplatePreview(htmlBody || (body ? body.replace(/\n/g, "<br>") : ""))} className="ii-border h-[460px] w-full rounded-xl border bg-white" />
            <p className="ii-text-subtle mt-4 text-xs leading-5">Shown with sample student details. Inserted images are hosted links, not attachments — make sure the page is deployed before sending so the links resolve.</p>
          </Panel>
          {showAcceptanceEditor && (
            <ComposerPopup>
              <MailComposer
                key={editorKey}
                mode="template"
                title="Acceptance email"
                submitLabel="Save acceptance email"
                initialSubject={subject}
                initialContent={htmlBody || body.replace(/\n/g, "<br>")}
                variables={["{{firstName}}", "{{fullName}}", "{{school}}", "{{classLevel}}", "{{country}}", "{{email}}", "{{whatsapp}}", "{{groupLink}}", "{{channelLink}}"]}
                attachmentService={mail.templateAttachmentService(q.data?.template?.id)}
                branding={EMAIL_BRANDING}
                onSave={async ({ subject: nextSubject, html, text }) => {
                  try {
                    await saveTemplate.mutateAsync({ category: "ACCEPTANCE", subject: nextSubject, body: text, htmlBody: html, groupLink: q.data?.template?.groupLink || "", channelLink: q.data?.template?.channelLink || "" });
                    await q.refetch();
                    setFeedback("Acceptance email saved.");
                    return { ok: true };
                  } catch (e: any) {
                    return { ok: false, error: e?.message || "Could not save the acceptance email." };
                  }
                }}
                onRestore={async () => {
                  await restore.mutateAsync();
                  await q.refetch();
                  setShowAcceptanceEditor(false);
                  setFeedback("Default acceptance email restored.");
                }}
                onClose={() => setShowAcceptanceEditor(false)}
              />
            </ComposerPopup>
          )}
        </div>
      )}
      {section === "general" && <GeneralEmail selected={selected} setSelected={setSelected} feedback={setFeedback} />}
      {section === "reminders" && <RemindersAdmin />}
      {section === "logs" && <EmailLogs logs={logs.data || []} />}
    </div>
  );
}

function GeneralEmail({ selected, setSelected, feedback }: { selected: string[]; setSelected: (x: string[]) => void; feedback: (x: string) => void }) {
  const r = trpc.admin.registrations.useQuery({});
  const mail = useAdminMailServices(feedback);
  const [composerKey, setComposerKey] = useState(0);
  const [showComposer, setShowComposer] = useState(false);

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
      <Panel title={`Recipients (${selected.length} selected)`} icon={<Users className="ii-text-accent h-5 w-5" />}>
        <div className="max-h-[440px] space-y-2 overflow-auto">
          {(r.data || []).map(row => (
            <label key={row.id} className="ii-border flex items-center gap-3 rounded-xl border p-3 text-sm transition hover:bg-[var(--ii-surface-subtle)]">
              <input type="checkbox" className="accent-[#051E6A] dark:accent-[#CEDAFF]" checked={selected.includes(row.email)} onChange={e => setSelected(e.target.checked ? [...selected, row.email] : selected.filter(x => x !== row.email))} />
              <span className="min-w-0">
                <strong className="ii-text block truncate">{row.firstName} {row.lastName}</strong>
                <span className="ii-text-subtle text-xs">{row.email} · {row.status}</span>
              </span>
            </label>
          ))}
        </div>
      </Panel>
      <Panel title="Compose general email" icon={<Mail className="ii-text-accent h-5 w-5" />}>
        <p className="ii-text-muted text-sm leading-6">Select recipients on the left, then compose. Each recipient gets their own individually addressed email — To/Cc/Bcc in the composer just control who's on that list, since there's no shared envelope to Cc/Bcc into once every send is personalized.</p>
        <button
          onClick={() => {
            if (!selected.length) return feedback("Select at least one recipient.");
            setComposerKey(k => k + 1);
            setShowComposer(true);
          }}
          className="ii-btn-primary mt-5 rounded-xl px-4 py-3 font-semibold"
        >
          {`Compose message to ${selected.length} recipient${selected.length === 1 ? "" : "s"}`}
        </button>
      </Panel>
      {showComposer && (
        <ComposerPopup>
          <MailComposer key={composerKey} initialTo={selected} mailSender={mail.mailSender} attachmentService={mail.attachmentService} branding={EMAIL_BRANDING} onClose={() => setShowComposer(false)} />
        </ComposerPopup>
      )}
    </div>
  );
}

function EmailLogs({ logs }: { logs: any[] }) {
  return (
    <Panel title="Central email log" icon={<FileText className="ii-text-accent h-5 w-5" />}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="ii-text-subtle text-xs uppercase tracking-wide">
            <tr><th className="pb-3">Recipient</th><th className="pb-3">Type</th><th className="pb-3">Status</th><th className="pb-3">Time</th></tr>
          </thead>
          <tbody className="ii-divide divide-y">
            {logs.map(log => (
              <tr key={log.id}>
                <td className="ii-text py-3">{log.recipient}</td>
                <td className="ii-text-muted py-3">{log.emailType}</td>
                <td className={`py-3 font-medium ${log.status === "SENT" ? "text-emerald-700 dark:text-emerald-200" : log.status === "FAILED" ? "text-rose-700 dark:text-rose-200" : "ii-text-accent"}`}>{log.status}</td>
                <td className="ii-text-subtle py-3">{new Date(log.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!logs.length && <p className="ii-text-subtle py-8 text-center text-sm">No email attempts yet.</p>}
      </div>
    </Panel>
  );
}

function StandaloneNotifications() {
  const prefs = trpc.admin.notificationPreferences.useQuery();
  const save = trpc.admin.saveNotificationPreferences.useMutation({ onSuccess: () => prefs.refetch() });
  return <NotificationSettings prefs={prefs.data} save={save} />;
}

function NotificationSettings({ prefs, save }: { prefs: any; save: any }) {
  const [form, setForm] = useState({ masterEnabled: true, newRegistration: true, emailFailure: true, adminEvents: true });
  const [permission, setPermission] = useState<NotificationPermission>(() => typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default");
  const [feedback, setFeedback] = useState("");
  useEffect(() => { if (prefs) setForm(prefs); }, [prefs]);

  const requestPermission = async () => {
    if (!(typeof window !== "undefined" && "Notification" in window)) {
      setFeedback("This browser does not support notifications.");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    setFeedback(result === "granted" ? "Browser notifications are allowed." : result === "denied" ? "Browser notifications are blocked. Enable them in your browser settings." : "Notification access was not granted.");
  };

  const sendTest = async () => {
    if (permission !== "granted") {
      setFeedback("Allow browser notifications first.");
      return;
    }
    const options = { body: "Browser notifications are working.", icon: "/logo.png", badge: "/favicon.png", tag: "ii-test", requireInteraction: true, data: { url: "/admin" }, actions: [{ action: "open", title: "Open admin" }, { action: "dismiss", title: "Dismiss" }] };
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification("IDEATE & INNOVATE", options);
      setFeedback("Rich test notification sent.");
    } catch {
      new Notification("IDEATE & INNOVATE", options);
      setFeedback("Test notification sent (actions are unavailable in this browser).");
    }
  };

  return (
    <Panel title="Admin notifications" icon={<ShieldCheck className="ii-text-accent h-5 w-5" />}>
      <p className="ii-text-muted text-sm leading-6">Choose which admin events are recorded, then allow this browser to show rich notifications.</p>
      <div className="mt-6 space-y-3">
        {[["masterEnabled", "Master notifications"], ["newRegistration", "New registration alerts"], ["emailFailure", "Email delivery failures"], ["adminEvents", "Administrative events"]].map(([key, label]) => (
          <label key={key} className="ii-border ii-text flex items-center justify-between rounded-xl border px-4 py-3 text-sm">
            <span>{label}</span>
            <input type="checkbox" className="accent-[#051E6A] dark:accent-[#CEDAFF]" checked={(form as any)[key]} onChange={e => setForm({ ...form, [key]: e.target.checked })} />
          </label>
        ))}
      </div>
      <div className="ii-surface-subtle ii-border mt-6 rounded-xl border p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="ii-text text-sm font-medium">Browser access</div>
            <div className="ii-text-subtle mt-1 text-xs">Status: {permission}</div>
          </div>
          <button onClick={requestPermission} disabled={permission === "granted"} className="ii-btn-secondary inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">
            <Bell className="h-4 w-4" />{permission === "granted" ? "Allowed" : "Allow notifications"}
          </button>
        </div>
        <button onClick={sendTest} disabled={permission !== "granted"} className="ii-btn-primary mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
          <BellRing className="h-4 w-4" />Send rich test notification
        </button>
        {feedback && <p className="ii-text-muted mt-3 text-xs">{feedback}</p>}
      </div>
      <button onClick={() => save.mutate(form)} disabled={save.isPending} className="ii-btn-primary mt-6 rounded-xl px-4 py-3 font-semibold">
        {save.isPending ? "Saving…" : "Save notification settings"}
      </button>
    </Panel>
  );
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center gap-3">
        <span>{icon}</span>
        <h2 className="ii-heading font-display font-semibold">{title}</h2>
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Admins({ actor }: { actor: AdminSessionContext | null }) {
  const q = trpc.admin.admins.useQuery();
  const [confirmDismiss, setConfirmDismiss] = useState<{ id: number; label: string } | null>(null);
  const dismiss = trpc.admin.dismissAdmin.useMutation({ onSuccess: () => { setConfirmDismiss(null); q.refetch(); } });
  return (
    <div>
      <PageTitle icon={ShieldCheck} eyebrow="Access control" title="Manage administrators" description="Review active administrators, govern RBAC role scopes, and manage access privileges." />
      <RbacAdmin actor={actor} />
      <div className="mt-10">
        <div className="ii-text-subtle mb-3 text-xs font-semibold uppercase tracking-wide">
          Legacy session accounts (transition bridge)
        </div>
        <div className="glass overflow-x-auto rounded-2xl">
          <div className="ii-surface-subtle ii-text-subtle grid min-w-[560px] grid-cols-[1.5fr_1.2fr_1fr_auto] gap-4 px-5 py-3 text-xs uppercase tracking-wide">
            <span>Administrator</span><span>Sign-in</span><span>Last active</span><span>Action</span>
          </div>
          {q.isLoading ? (
            <Loading text="Loading administrators…" />
          ) : !q.data?.length ? (
            <div className="ii-text-subtle p-10 text-center text-sm">No administrators found.</div>
          ) : (
            <div className="ii-divide min-w-[560px] divide-y">
              {q.data.map(admin => (
                <div key={admin.id} className="grid grid-cols-[1.5fr_1.2fr_1fr_auto] items-center gap-4 px-5 py-4">
                  <div>
                    <div className="ii-text font-medium">{admin.name || admin.email || "Administrator"}</div>
                    <div className="ii-text-subtle text-xs">{admin.email}</div>
                  </div>
                  <div className="ii-text-muted text-sm">{admin.loginMethod || "Account"}</div>
                  <div className="ii-text-muted text-sm">{new Date(admin.lastSignedIn).toLocaleString()}</div>
                  <button
                    onClick={() => setConfirmDismiss({ id: admin.id, label: admin.name || admin.email || "this administrator" })}
                    disabled={dismiss.isPending}
                    className="ii-status-danger rounded-lg border px-3 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <ConfirmActionDialog
        open={Boolean(confirmDismiss)}
        title="Dismiss administrator?"
        message={confirmDismiss ? `Remove admin privileges from ${confirmDismiss.label}?` : ""}
        confirmLabel="Dismiss"
        busy={dismiss.isPending}
        onCancel={() => setConfirmDismiss(null)}
        onConfirm={() => confirmDismiss && dismiss.mutate({ id: confirmDismiss.id })}
      />
    </div>
  );
}

function Invites() {
  const [url, setUrl] = useState("");
  const [hours, setHours] = useState("24");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const q = trpc.admin.invites.useQuery();
  const create = trpc.admin.createInvite.useMutation({ onSuccess: r => { setUrl(r.url); q.refetch(); } });
  const revoke = trpc.admin.revokeInvite.useMutation({ onSuccess: () => q.refetch() });
  const remove = trpc.admin.deleteInvite.useMutation({ onSuccess: () => { setConfirmDeleteId(null); q.refetch(); } });

  return (
    <div>
      <PageTitle icon={ShieldCheck} eyebrow="Access control" title="Admin invites" description="Generate, expire, revoke, and delete one-time administrator links. Invitees create an account using the one-time link." />
      <div className="glass mt-8 max-w-2xl rounded-2xl p-6">
        <h2 className="ii-heading font-display font-semibold">Generate a secure invite</h2>
        <p className="ii-text-muted mt-2 text-sm leading-6">Choose an expiry window from 1 hour to 7 days. The invite works with a secure account.</p>
        <div className="mt-5 flex gap-3">
          <select value={hours} onChange={e => setHours(e.target.value)} className="ii-input rounded-xl px-4 py-3 text-sm">
            <option value="1">1 hour</option>
            <option value="6">6 hours</option>
            <option value="24">24 hours</option>
            <option value="72">3 days</option>
            <option value="168">7 days</option>
          </select>
          <button onClick={() => create.mutate({ origin: window.location.origin, hours: Number(hours) })} disabled={create.isPending} className="ii-btn-primary flex items-center gap-2 rounded-xl px-4 py-3 font-semibold">
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            {create.isPending ? "Generating…" : "Generate invite link"}
          </button>
        </div>
        {url && (
          <div className="ii-status-success mt-6 rounded-xl border p-4">
            <div className="text-xs uppercase tracking-wide font-semibold">Active invite link</div>
            <div className="ii-text mt-2 break-all text-sm">{url}</div>
            <button onClick={() => navigator.clipboard.writeText(url)} className="mt-4 flex items-center gap-2 text-xs font-medium hover:underline">
              <Clipboard className="h-3.5 w-3.5" /> Copy link
            </button>
          </div>
        )}
      </div>
      <div className="glass mt-6 overflow-x-auto rounded-2xl">
        <div className="ii-surface-subtle ii-text-subtle grid min-w-[540px] grid-cols-[1fr_1fr_1fr_auto] gap-4 px-5 py-3 text-xs uppercase tracking-wide">
          <span>Created</span><span>Expires</span><span>Status</span><span>Action</span>
        </div>
        <div className="ii-divide min-w-[540px] divide-y">
          {(q.data || []).map(invite => {
            const status = invite.usedAt ? "Used" : invite.revokedAt ? "Revoked" : new Date(invite.expiresAt) < new Date() ? "Expired" : "Active";
            return (
              <div key={invite.id} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-4 px-5 py-4 text-sm">
                <span className="ii-text-muted">{new Date(invite.createdAt).toLocaleString()}</span>
                <span className="ii-text-muted">{new Date(invite.expiresAt).toLocaleString()}</span>
                <span className={status === "Active" ? "font-medium text-emerald-700 dark:text-emerald-200" : "ii-text-subtle"}>{status}</span>
                <div className="flex gap-2">
                  {status === "Active" && <button onClick={() => revoke.mutate({ id: invite.id })} className="ii-btn-secondary rounded-lg px-3 py-2 text-xs font-medium">Revoke</button>}
                  <button onClick={() => setConfirmDeleteId(invite.id)} className="ii-status-danger rounded-lg border px-3 py-2 text-xs font-medium">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <ConfirmActionDialog
        open={confirmDeleteId !== null}
        title="Delete invite?"
        message="Delete this invite permanently?"
        confirmLabel="Delete"
        busy={remove.isPending}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId !== null && remove.mutate({ id: confirmDeleteId })}
      />
    </div>
  );
}

function ConfirmActionDialog({
  open,
  title,
  message,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-action-title">
      <div className="glass w-full max-w-sm rounded-2xl p-6">
        <h3 id="confirm-action-title" className="ii-heading font-display text-lg font-semibold">{title}</h3>
        <p className="ii-text-muted mt-2 text-sm leading-6">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="ii-btn-secondary rounded-xl px-4 py-2 text-sm font-medium">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="ii-status-danger rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {busy ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function AccountSettings({ user }: { user: any }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [profileFeedback, setProfileFeedback] = useState("");
  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setEmail(user.email || "");
    }
  }, [user]);

  const updateAccount = trpc.auth.updateAccount.useMutation({
    onSuccess: () => { utils.auth.me.invalidate(); setProfileFeedback("Profile updated."); },
    onError: (e: any) => setProfileFeedback(e.message || "Unable to update profile."),
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState("");
  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => { setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); setPasswordFeedback("Password updated."); },
    onError: (e: any) => setPasswordFeedback(e.message || "Unable to change password."),
  });

  return (
    <div>
      <PageTitle icon={UserCog} eyebrow="Your account" title="Account settings" description="Update the name, email, and password for your own administrator account. Changes here don't affect other administrators." />
      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Panel title="Profile" icon={<UserCog className="ii-text-accent h-5 w-5" />}>
          <div className="grid gap-4">
            <Field label="Name" value={name} onChange={setName} placeholder="Your name" />
            <Field label="Email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" />
            {profileFeedback && <p className="ii-text-muted text-sm">{profileFeedback}</p>}
            <button onClick={() => { setProfileFeedback(""); updateAccount.mutate({ name, email }); }} disabled={updateAccount.isPending || !name.trim() || !email.trim()} className="ii-btn-primary rounded-xl px-4 py-3 font-semibold disabled:opacity-50">
              {updateAccount.isPending ? "Saving…" : "Save profile"}
            </button>
          </div>
        </Panel>
        <Panel title="Password" icon={<KeyRound className="ii-text-accent h-5 w-5" />}>
          <div className="grid gap-4">
            <Field label="Current password" value={currentPassword} onChange={setCurrentPassword} type="password" />
            <Field label="New password" value={newPassword} onChange={setNewPassword} type="password" />
            <Field label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} type="password" />
            {passwordFeedback && <p className="ii-text-muted text-sm">{passwordFeedback}</p>}
            <button
              onClick={() => {
                setPasswordFeedback("");
                if (newPassword.length < 8) return setPasswordFeedback("New password must be at least 8 characters.");
                if (newPassword !== confirmPassword) return setPasswordFeedback("New passwords do not match.");
                changePassword.mutate({ currentPassword, newPassword });
              }}
              disabled={changePassword.isPending || !currentPassword || !newPassword || !confirmPassword}
              className="ii-btn-primary rounded-xl px-4 py-3 font-semibold disabled:opacity-50"
            >
              {changePassword.isPending ? "Updating…" : "Change password"}
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function PageTitle({ icon: Icon, eyebrow, title, description, action }: { icon: any; eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="ii-text-accent flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em]">
          <Icon className="h-4 w-4" />{eyebrow}
        </div>
        <h1 className="ii-heading font-display mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="ii-text-muted mt-2 max-w-2xl text-sm leading-6">{description}</p>
      </div>
      {action}
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (x: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="ii-text-muted text-sm font-medium">
      {label}
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="ii-input mt-2 w-full rounded-xl px-4 py-3 text-sm" />
    </label>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div className="ii-text-subtle flex items-center justify-center gap-3 p-12 text-sm">
      <Loader2 className="h-4 w-4 animate-spin" />{text}
    </div>
  );
}
