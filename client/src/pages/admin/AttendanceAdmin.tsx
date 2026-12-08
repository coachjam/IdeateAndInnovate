"use client";

import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  AdminAttendanceMonitorData,
  AdminAttendanceParticipantRow,
  AdminAttendanceSessionSummary,
} from "@modules/attendance/service";
import type { AttendanceRecordStatus } from "@src/shared/db/schema/ii";
import {
  formatInCohortTimezone,
  utcToLocalDateTimeInput,
} from "@src/shared/validation/timezone";
import { Btn, Loading, inputCls } from "./ui";

type SubView = "monitor" | "sessions" | "policy";

function statusClass(status: string): string {
  switch (status) {
    case "open":
    case "present":
      return "ii-status-success";
    case "late":
    case "scheduled":
      return "ii-status-info";
    case "cancelled":
      return "ii-status-danger";
    default:
      return "ii-status-neutral";
  }
}

export default function AttendanceAdmin({
  canManage = true,
  canOverride = true,
}: {
  canManage?: boolean;
  canOverride?: boolean;
}) {
  const [selectedCohortId, setSelectedCohortId] = useState<string>("");
  const [data, setData] = useState<AdminAttendanceMonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<SubView>("monitor");

  // Search & filter in Monitor
  const [search, setSearch] = useState("");
  const [eligibilityFilter, setEligibilityFilter] = useState<
    "all" | "eligible" | "ineligible"
  >("all");

  // Policy draft
  const [attendanceEnabled, setAttendanceEnabled] = useState(false);
  const [allowSelfCheckIn, setAllowSelfCheckIn] = useState(true);
  const [lateCountsAsPresent, setLateCountsAsPresent] = useState(true);
  const [excusedCountsAsPresent, setExcusedCountsAsPresent] = useState(true);
  const [minimumCheckInsRequired, setMinimumCheckInsRequired] = useState(1);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Session create/edit modal/drawer state
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionName, setSessionName] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [opensAtLocal, setOpensAtLocal] = useState("");
  const [closesAtLocal, setClosesAtLocal] = useState("");
  const [lateCutoffAtLocal, setLateCutoffAtLocal] = useState("");
  const [sessionStatus, setSessionStatus] = useState<
    "scheduled" | "open" | "closed" | "cancelled"
  >("scheduled");
  const [isApplicable, setIsApplicable] = useState(true);
  const [savingSession, setSavingSession] = useState(false);

  // Override drawer state
  const [overrideTarget, setOverrideTarget] = useState<{
    participant: AdminAttendanceParticipantRow;
    sessionId: string;
    attendanceStatus: AttendanceRecordStatus;
    overrideReason: string;
  } | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);

  const loadMonitor = useCallback(async (cohortIdOverride?: string) => {
    setLoading(true);
    try {
      const targetId = cohortIdOverride ?? selectedCohortId;
      const qs = targetId
        ? `?cohortId=${encodeURIComponent(targetId)}`
        : "";
      const res = await fetch(`/api/admin/attendance${qs}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to load attendance data.");
      }
      const monitor: AdminAttendanceMonitorData = json;
      setData(monitor);
      if (monitor.selectedCohort && !targetId) {
        setSelectedCohortId(monitor.selectedCohort.id);
      }
      setAttendanceEnabled(monitor.attendanceEnabled);
      setAllowSelfCheckIn(monitor.policy.allowSelfCheckIn);
      setLateCountsAsPresent(monitor.policy.lateCountsAsPresent ?? true);
      setExcusedCountsAsPresent(monitor.policy.excusedCountsAsPresent ?? true);
      setMinimumCheckInsRequired(monitor.policy.minimumCheckInsRequired ?? 1);
    } catch (e: any) {
      toast.error(e?.message || "Could not load attendance monitor.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId]);

  useEffect(() => {
    loadMonitor();
  }, [loadMonitor]);

  const resetSessionForm = () => {
    setEditingSessionId(null);
    setSessionName("");
    setSessionDate("");
    setOpensAtLocal("");
    setClosesAtLocal("");
    setLateCutoffAtLocal("");
    setSessionStatus("scheduled");
    setIsApplicable(true);
  };

  const populateSessionForEdit = (s: AdminAttendanceSessionSummary) => {
    const tz = data?.selectedCohort?.timezone || "Africa/Lagos";
    setEditingSessionId(s.id);
    setSessionName(s.name);
    setSessionDate(String(s.sessionDate));
    setOpensAtLocal(utcToLocalDateTimeInput(s.opensAt, tz));
    setClosesAtLocal(utcToLocalDateTimeInput(s.closesAt, tz));
    setLateCutoffAtLocal(
      s.lateCutoffAt ? utcToLocalDateTimeInput(s.lateCutoffAt, tz) : "",
    );
    setSessionStatus(s.status);
    setIsApplicable(s.isApplicable);
    setSubView("sessions");
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.selectedCohort) return;
    setSavingPolicy(true);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_policy",
          payload: {
            cohortId: data.selectedCohort.id,
            attendanceEnabled,
            allowSelfCheckIn,
            lateCountsAsPresent,
            excusedCountsAsPresent,
            minimumCheckInsRequired: Number(minimumCheckInsRequired) || 1,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not save attendance policy.");
      }
      toast.success("Attendance policy saved.");
      await loadMonitor(data.selectedCohort.id);
    } catch (e: any) {
      toast.error(e?.message || "Failed to save attendance policy.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.selectedCohort) return;
    setSavingSession(true);
    try {
      const action = editingSessionId ? "update_session" : "create_session";
      const payload = editingSessionId
        ? {
            sessionId: editingSessionId,
            name: sessionName,
            sessionDate,
            opensAtLocal,
            closesAtLocal,
            lateCutoffAtLocal: lateCutoffAtLocal.trim() || null,
            status: sessionStatus,
            isApplicable,
          }
        : {
            cohortId: data.selectedCohort.id,
            name: sessionName,
            sessionDate,
            opensAtLocal,
            closesAtLocal,
            lateCutoffAtLocal: lateCutoffAtLocal.trim() || null,
            status: sessionStatus,
            isApplicable,
            displayOrder: data.sessions.length,
          };

      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to save session.");
      }
      toast.success(
        editingSessionId
          ? "Attendance session updated."
          : "Attendance session scheduled.",
      );
      resetSessionForm();
      await loadMonitor(data.selectedCohort.id);
    } catch (e: any) {
      toast.error(e?.message || "Could not save attendance session.");
    } finally {
      setSavingSession(false);
    }
  };

  const handleQuickSessionStatus = async (
    sessionId: string,
    nextStatus: "open" | "closed" | "cancelled",
  ) => {
    if (!data?.selectedCohort) return;
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_session",
          payload: { sessionId, status: nextStatus },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to update session status.");
      }
      toast.success(`Session marked ${nextStatus}.`);
      await loadMonitor(data.selectedCohort.id);
    } catch (e: any) {
      toast.error(e?.message || "Could not update session status.");
    }
  };

  const handleSubmitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.selectedCohort || !overrideTarget) return;
    setSavingOverride(true);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: data.selectedCohort.id,
          sessionId: overrideTarget.sessionId,
          registrationId: overrideTarget.participant.registrationId,
          attendanceStatus: overrideTarget.attendanceStatus,
          overrideReason: overrideTarget.overrideReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not record override.");
      }
      toast.success("Manual attendance override logged.");
      setOverrideTarget(null);
      await loadMonitor(data.selectedCohort.id);
    } catch (e: any) {
      toast.error(e?.message || "Failed to apply override.");
    } finally {
      setSavingOverride(false);
    }
  };

  const filteredParticipants = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.participants.filter(p => {
      if (eligibilityFilter === "eligible" && !p.eligibility.isEligible) {
        return false;
      }
      if (eligibilityFilter === "ineligible" && p.eligibility.isEligible) {
        return false;
      }
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.registrationReference.toLowerCase().includes(q)
      );
    });
  }, [data, search, eligibilityFilter]);

  if (loading && !data) return <Loading />;

  const cohort = data?.selectedCohort ?? null;
  const publicUrl = cohort
    ? cohort.slug === "1.0"
      ? "/1.0/attendance"
      : `/cohorts/${cohort.slug}/attendance`
    : null;

  const applicableCount =
    data?.sessions.filter(s => s.status !== "cancelled" && s.isApplicable)
      .length ?? 0;
  const liveOpenCount =
    data?.sessions.filter(s => s.isCurrentlyOpen).length ?? 0;
  const eligibleCount =
    data?.participants.filter(p => p.eligibility.isEligible).length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header & Cohort Picker */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #4 · Attendance &amp; Eligibility
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Cohort Attendance Engine
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Schedule local-timezone check-in windows, verify &gt; 60% certificate eligibility, and record audited overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data && data.cohorts.length > 0 && (
            <select
              value={selectedCohortId || cohort?.id || ""}
              onChange={e => {
                const id = e.target.value;
                setSelectedCohortId(id);
                loadMonitor(id);
              }}
              className="ii-input rounded-xl px-3.5 py-2 text-sm"
              aria-label="Select cohort"
            >
              {data.cohorts.map(c => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.timezone})
                </option>
              ))}
            </select>
          )}
          {publicUrl && (
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <span>Public sheet</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          <Btn variant="ghost" onClick={() => loadMonitor(cohort?.id)}>
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </Btn>
        </div>
      </div>

      {!cohort ? (
        <div className="glass rounded-2xl p-8 text-center">
          <p className="ii-text-muted text-sm">
            Create a cohort first in the Cohorts tab before scheduling attendance sessions.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="glass rounded-2xl p-4">
              <div className="ii-text-subtle text-xs font-medium">
                Cohort Timezone
              </div>
              <div className="ii-heading font-display mt-1 text-lg font-semibold">
                {cohort.timezone}
              </div>
            </div>
            <div className="glass rounded-2xl p-4">
              <div className="ii-text-subtle text-xs font-medium">
                Applicable Sessions
              </div>
              <div className="ii-heading font-display mt-1 text-lg font-semibold">
                {applicableCount}
              </div>
            </div>
            <div className="glass rounded-2xl p-4">
              <div className="ii-text-subtle text-xs font-medium">
                Live Open Sheets
              </div>
              <div className="ii-heading font-display mt-1 text-lg font-semibold">
                {liveOpenCount}
              </div>
            </div>
            <div className="glass rounded-2xl p-4">
              <div className="ii-text-subtle text-xs font-medium">
                &gt; 60% Eligible Roster
              </div>
              <div className="ii-heading font-display mt-1 text-lg font-semibold">
                {eligibleCount} / {data?.participants.length ?? 0}
              </div>
            </div>
          </div>

          {/* Sub-navigation */}
          <div className="ii-surface-subtle ii-border flex w-fit flex-wrap gap-1 rounded-xl border p-1">
            <button
              type="button"
              onClick={() => setSubView("monitor")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                subView === "monitor" ? "ii-btn-primary" : "ii-text-muted"
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Monitor &amp; Roster</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("sessions")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                subView === "sessions" ? "ii-btn-primary" : "ii-text-muted"
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Session Scheduler ({data?.sessions.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("policy")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                subView === "policy" ? "ii-btn-primary" : "ii-text-muted"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Policy &amp; Rules</span>
            </button>
          </div>

          {/* Monitor & Eligibility Roster */}
          {subView === "monitor" && (
            <div className="space-y-6">
              {/* Live Sessions Overview */}
              <div className="glass rounded-2xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="ii-heading font-display text-base font-semibold">
                    Session Windows
                  </h3>
                  {canManage && (
                    <Btn
                      variant="ghost"
                      onClick={() => {
                        resetSessionForm();
                        setSubView("sessions");
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Schedule session</span>
                    </Btn>
                  )}
                </div>

                {data && data.sessions.length === 0 ? (
                  <p className="ii-text-muted mt-3 text-xs">
                    No attendance sessions scheduled yet for this cohort.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data?.sessions.map(s => (
                      <div
                        key={s.id}
                        className="ii-surface-subtle ii-border rounded-xl border p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="ii-heading text-sm font-semibold">
                              {s.name}
                            </div>
                            <div className="ii-text-subtle mt-0.5 text-xs">
                              {s.sessionDate} · {s.isApplicable ? "Counts toward > 60%" : "Excluded"}
                            </div>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusClass(
                              s.isCurrentlyOpen ? "open" : s.status,
                            )}`}
                          >
                            {s.isCurrentlyOpen ? "Live Open" : s.status}
                          </span>
                        </div>
                        <div className="ii-text-muted mt-2 text-[11px] leading-5">
                          Opens: {formatInCohortTimezone(s.opensAt, cohort.timezone)}
                          <br />
                          Closes: {formatInCohortTimezone(s.closesAt, cohort.timezone)}
                        </div>
                        <div className="ii-text-subtle mt-2 flex flex-wrap gap-3 text-[11px]">
                          <span>Present: {s.presentCount}</span>
                          <span>Late: {s.lateCount}</span>
                          <span>Excused: {s.excusedCount}</span>
                        </div>
                        {canManage && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => populateSessionForEdit(s)}
                              className="ii-btn-secondary rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                            >
                              Edit
                            </button>
                            {s.status !== "open" && s.status !== "cancelled" && (
                              <button
                                type="button"
                                onClick={() => handleQuickSessionStatus(s.id, "open")}
                                className="ii-status-success rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Open
                              </button>
                            )}
                            {s.status === "open" && (
                              <button
                                type="button"
                                onClick={() => handleQuickSessionStatus(s.id, "closed")}
                                className="ii-status-neutral rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Close
                              </button>
                            )}
                            {s.status !== "cancelled" && (
                              <button
                                type="button"
                                onClick={() => handleQuickSessionStatus(s.id, "cancelled")}
                                className="ii-status-danger rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Participant Roster & Eligibility Matrix */}
              <div className="glass rounded-2xl p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="ii-heading font-display text-base font-semibold">
                      Accepted Participant Eligibility (&gt; 60% strict)
                    </h3>
                    <p className="ii-text-muted text-xs">
                      60.00% is marked Ineligible; 60.01% or higher is Eligible.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Filter name, email, ref…"
                      className="ii-input rounded-xl px-3 py-1.5 text-xs"
                    />
                    <select
                      value={eligibilityFilter}
                      onChange={e =>
                        setEligibilityFilter(
                          e.target.value as "all" | "eligible" | "ineligible",
                        )
                      }
                      className="ii-input rounded-xl px-3 py-1.5 text-xs"
                    >
                      <option value="all">All participants</option>
                      <option value="eligible">Eligible (&gt; 60%)</option>
                      <option value="ineligible">Ineligible (&le; 60%)</option>
                    </select>
                  </div>
                </div>

                {filteredParticipants.length === 0 ? (
                  <p className="ii-text-muted mt-4 text-xs">
                    No accepted registrations match the current filter.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="ii-border ii-text-subtle border-b">
                          <th className="py-2.5 pr-3 font-semibold">Participant</th>
                          <th className="py-2.5 pr-3 font-semibold">Attended</th>
                          <th className="py-2.5 pr-3 font-semibold">Percentage</th>
                          <th className="py-2.5 pr-3 font-semibold">Eligibility</th>
                          {data?.sessions
                            .filter(s => s.status !== "cancelled")
                            .map(s => (
                              <th key={s.id} className="py-2.5 pr-3 font-semibold">
                                {s.name}
                              </th>
                            ))}
                          {canOverride && <th className="py-2.5 text-right font-semibold">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--ii-border)]">
                        {filteredParticipants.map(row => (
                          <tr key={row.registrationId}>
                            <td className="py-3 pr-3">
                              <div className="ii-heading font-semibold">{row.fullName}</div>
                              <div className="ii-text-subtle text-[11px]">
                                {row.email} · {row.registrationReference}
                              </div>
                            </td>
                            <td className="ii-text py-3 pr-3 font-mono">
                              {row.eligibility.attendedCount} /{" "}
                              {row.eligibility.totalApplicableSessions}
                            </td>
                            <td className="ii-heading py-3 pr-3 font-mono font-semibold">
                              {row.eligibility.displayPercentage}
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                  row.eligibility.isEligible
                                    ? "ii-status-success"
                                    : "ii-status-danger"
                                }`}
                              >
                                {row.eligibility.isEligible ? (
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                  <XCircle className="h-3 w-3" aria-hidden="true" />
                                )}
                                {row.eligibility.isEligible ? "Eligible" : "Ineligible"}
                              </span>
                            </td>
                            {data?.sessions
                              .filter(s => s.status !== "cancelled")
                              .map(s => {
                                const rec = row.recordsBySessionId[s.id];
                                return (
                                  <td key={s.id} className="py-3 pr-3">
                                    {rec ? (
                                      <span
                                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusClass(
                                          rec.status,
                                        )}`}
                                        title={
                                          rec.overrideReason
                                            ? `Override: ${rec.overrideReason}`
                                            : `Method: ${rec.verificationMethod}`
                                        }
                                      >
                                        {rec.status}
                                      </span>
                                    ) : (
                                      <span className="ii-text-subtle">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            {canOverride && (
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  disabled={!data?.sessions.length}
                                  onClick={() =>
                                    setOverrideTarget({
                                      participant: row,
                                      sessionId: data?.sessions[0]?.id ?? "",
                                      attendanceStatus: "present",
                                      overrideReason: "",
                                    })
                                  }
                                  className="ii-btn-secondary rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40"
                                >
                                  Override
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Session Scheduler */}
          {subView === "sessions" && (
            <div className="glass rounded-2xl p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="ii-heading font-display text-lg font-semibold">
                    {editingSessionId ? "Edit Attendance Session" : "Schedule New Attendance Session"}
                  </h3>
                  <p className="ii-text-muted mt-0.5 text-xs">
                    All local times below are interpreted strictly in <strong>{cohort.timezone}</strong>. Overnight windows (e.g., opening 10:00 PM Day 1 and closing 8:00 AM Day 2) are supported.
                  </p>
                </div>
                {editingSessionId && (
                  <Btn variant="ghost" onClick={resetSessionForm}>
                    New session
                  </Btn>
                )}
              </div>

              <form onSubmit={handleSaveSession} className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="ii-text-muted block text-sm font-medium">
                  Session Name <span className="ii-text-accent">*</span>
                  <input
                    type="text"
                    value={sessionName}
                    onChange={e => setSessionName(e.target.value)}
                    placeholder="e.g. Day 1 — Design Thinking Kickoff"
                    className={inputCls}
                    required
                  />
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Session Date <span className="ii-text-accent">*</span>
                  <input
                    type="date"
                    value={sessionDate}
                    onChange={e => setSessionDate(e.target.value)}
                    className={inputCls}
                    required
                  />
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Opens At ({cohort.timezone}) <span className="ii-text-accent">*</span>
                  <input
                    type="datetime-local"
                    value={opensAtLocal}
                    onChange={e => setOpensAtLocal(e.target.value)}
                    className={inputCls}
                    required
                  />
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Closes At ({cohort.timezone}) <span className="ii-text-accent">*</span>
                  <input
                    type="datetime-local"
                    value={closesAtLocal}
                    onChange={e => setClosesAtLocal(e.target.value)}
                    className={inputCls}
                    required
                  />
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Late Cutoff ({cohort.timezone}, optional)
                  <input
                    type="datetime-local"
                    value={lateCutoffAtLocal}
                    onChange={e => setLateCutoffAtLocal(e.target.value)}
                    className={inputCls}
                  />
                  <span className="ii-text-subtle mt-1 block text-xs font-normal">
                    Check-ins after this instant are recorded as &ldquo;late&rdquo;.
                  </span>
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Session Status
                  <select
                    value={sessionStatus}
                    onChange={e => setSessionStatus(e.target.value as any)}
                    className={inputCls}
                  >
                    <option value="scheduled">Scheduled (auto-opens at Opens At)</option>
                    <option value="open">Open (active within window)</option>
                    <option value="closed">Closed (locked)</option>
                    <option value="cancelled">Cancelled (excluded from &gt; 60%)</option>
                  </select>
                </label>

                <div className="sm:col-span-2">
                  <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={isApplicable}
                      onChange={e => setIsApplicable(e.target.checked)}
                      className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
                    />
                    Include this session in &gt; 60% certificate eligibility calculation
                  </label>
                </div>

                {canManage && (
                  <div className="sm:col-span-2 flex gap-3 pt-2">
                    <Btn type="submit" busy={savingSession}>
                      <Save className="h-4 w-4" />
                      <span>{editingSessionId ? "Save session changes" : "Schedule session"}</span>
                    </Btn>
                    {editingSessionId && (
                      <Btn variant="ghost" onClick={resetSessionForm}>
                        Cancel edit
                      </Btn>
                    )}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Attendance Policy & Rules */}
          {subView === "policy" && (
            <form onSubmit={handleSavePolicy} className="glass rounded-2xl p-6 space-y-5">
              <div>
                <h3 className="ii-heading font-display text-lg font-semibold">
                  Cohort Attendance Policy
                </h3>
                <p className="ii-text-muted mt-0.5 text-xs">
                  Controls self-service visibility (always stays hidden before cohort start time) and how late/excused records count toward strict &gt; 60% eligibility.
                </p>
              </div>

              <div className="space-y-3">
                <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={attendanceEnabled}
                    onChange={e => setAttendanceEnabled(e.target.checked)}
                    className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
                  />
                  Enable Attendance module for this cohort (active after cohort start time)
                </label>

                <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={allowSelfCheckIn}
                    onChange={e => setAllowSelfCheckIn(e.target.checked)}
                    className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
                  />
                  Allow participant self-service email OTP check-in
                </label>

                <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={lateCountsAsPresent}
                    onChange={e => setLateCountsAsPresent(e.target.checked)}
                    className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
                  />
                  Count &ldquo;late&rdquo; check-ins toward &gt; 60% certificate eligibility
                </label>

                <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={excusedCountsAsPresent}
                    onChange={e => setExcusedCountsAsPresent(e.target.checked)}
                    className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
                  />
                  Count &ldquo;excused&rdquo; overrides toward &gt; 60% certificate eligibility
                </label>
              </div>

              <label className="ii-text-muted block max-w-xs text-sm font-medium">
                Minimum informational check-ins target
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={minimumCheckInsRequired}
                  onChange={e => setMinimumCheckInsRequired(Number(e.target.value))}
                  className={inputCls}
                />
              </label>

              {canManage && (
                <div>
                  <Btn type="submit" busy={savingPolicy}>
                    <ClipboardCheck className="h-4 w-4" />
                    <span>Save attendance policy</span>
                  </Btn>
                </div>
              )}
            </form>
          )}

          {/* Audited Manual Override Modal */}
          {overrideTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
              <form
                onSubmit={handleSubmitOverride}
                className="glass w-full max-w-lg rounded-3xl p-6 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="ii-text-accent mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <h3 className="ii-heading font-display text-lg font-semibold">
                      Audited Manual Attendance Override
                    </h3>
                    <p className="ii-text-muted text-xs">
                      Participant: <strong>{overrideTarget.participant.fullName}</strong> ({overrideTarget.participant.registrationReference})
                    </p>
                  </div>
                </div>

                <label className="ii-text-muted block text-sm font-medium">
                  Target Session
                  <select
                    value={overrideTarget.sessionId}
                    onChange={e =>
                      setOverrideTarget(prev =>
                        prev ? { ...prev, sessionId: e.target.value } : prev,
                      )
                    }
                    className={inputCls}
                  >
                    {data?.sessions.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.sessionDate})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Attendance Status
                  <select
                    value={overrideTarget.attendanceStatus}
                    onChange={e =>
                      setOverrideTarget(prev =>
                        prev
                          ? {
                              ...prev,
                              attendanceStatus: e.target.value as AttendanceRecordStatus,
                            }
                          : prev,
                      )
                    }
                    className={inputCls}
                  >
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="excused">Excused</option>
                  </select>
                </label>

                <label className="ii-text-muted block text-sm font-medium">
                  Mandatory Override Reason (recorded in audit log){" "}
                  <span className="ii-text-accent">*</span>
                  <textarea
                    rows={3}
                    value={overrideTarget.overrideReason}
                    onChange={e =>
                      setOverrideTarget(prev =>
                        prev ? { ...prev, overrideReason: e.target.value } : prev,
                      )
                    }
                    placeholder="e.g., Participant joined livestream on backup link and verified via WhatsApp support."
                    className={inputCls}
                    required
                    minLength={3}
                  />
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <Btn variant="ghost" onClick={() => setOverrideTarget(null)}>
                    Cancel
                  </Btn>
                  <Btn type="submit" busy={savingOverride}>
                    Confirm audited override
                  </Btn>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
