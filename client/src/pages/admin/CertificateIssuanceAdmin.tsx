"use client";

import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Send,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, Loading } from "./ui";

type CohortOption = {
  cohort: { id: string; slug: string; title: string; editionLabel: string };
  config: any;
};

export default function CertificateIssuanceAdmin({
  cohorts,
  selectedCohortId,
  onSelectCohort,
  canIssue,
}: {
  cohorts: CohortOption[];
  selectedCohortId: string;
  onSelectCohort: (id: string) => void;
  canIssue: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTemplate, setActiveTemplate] = useState<any>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);

  const loadOverview = useCallback(async () => {
    if (!selectedCohortId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/certificates?cohortId=${encodeURIComponent(selectedCohortId)}`,
        { credentials: "include" },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Could not load issuance overview.");
      }
      setActiveTemplate(json.activeTemplate || null);
      setCandidates(json.candidates || []);
      setJobs(json.jobs || []);
      setSelectedRegIds([]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load issuance overview.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleEvaluate = async () => {
    setBusyAction("evaluate");
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate_eligibility",
          cohortId: selectedCohortId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Eligibility evaluation failed.");
      }
      toast.success(
        `Evaluated ${json.summary.total} accepted participants (${json.summary.eligibleCount} eligible >60%).`,
      );
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || "Could not evaluate eligibility.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleIssue = async (onlySelected: boolean) => {
    if (!activeTemplate) {
      toast.error("Publish and activate a certificate template in Studio first.");
      return;
    }
    setBusyAction(onlySelected ? "issue_selected" : "issue_all");
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue_issuance",
          cohortId: selectedCohortId,
          ...(onlySelected ? { registrationIds: selectedRegIds } : {}),
          autoProcess: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Issuance batch failed.");
      }
      const completed = (json.jobs || []).filter(
        (j: any) => j.status === "completed",
      ).length;
      const failed = (json.jobs || []).filter(
        (j: any) => j.status === "failed",
      ).length;
      toast.success(
        `Processed ${completed} issuance job(s)${failed ? `, ${failed} failed` : ""}${json.alreadyIssuedCount ? ` · ${json.alreadyIssuedCount} already issued` : ""}.`,
      );
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || "Certificate issuance failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryJobs = async (jobId?: string) => {
    setBusyAction(jobId || "retry_all");
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retry_jobs",
          cohortId: selectedCohortId,
          ...(jobId ? { jobId } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Retry failed.");
      }
      toast.success(`Retried ${json.retriedCount} job(s).`);
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || "Could not retry failed jobs.");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <Loading />;

  const eligibleUnissued = candidates.filter(
    c => c.snapshot?.isEligible && !c.activeCertificate,
  );
  const eligibleCount = candidates.filter(c => c.snapshot?.isEligible).length;
  const ineligibleCount = candidates.filter(c => !c.snapshot?.isEligible).length;
  const issuedCount = candidates.filter(c => Boolean(c.activeCertificate)).length;
  const failedJobs = jobs.filter(
    j => j.status === "failed" || j.status === "queued",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #7 · Certificate Issuance
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Eligibility Snapshots &amp; Retry-Safe Issuance
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Evaluate strict &gt;60% attendance eligibility, generate idempotent certificates, and queue Brevo delivery emails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {cohorts.length > 0 && (
            <select
              value={selectedCohortId}
              onChange={e => onSelectCohort(e.target.value)}
              aria-label="Select cohort"
              className="ii-input rounded-xl px-3.5 py-2 text-sm"
            >
              {cohorts.map(c => (
                <option key={c.cohort.id} value={c.cohort.id}>
                  {c.cohort.title} ({c.cohort.editionLabel})
                </option>
              ))}
            </select>
          )}
          {canIssue && (
            <Btn
              variant="ghost"
              busy={busyAction === "evaluate"}
              onClick={handleEvaluate}
            >
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Evaluate Eligibility</span>
            </Btn>
          )}
        </div>
      </div>

      {/* Template Status Warning */}
      {!activeTemplate ? (
        <div className="ii-status-danger flex items-center gap-3 rounded-2xl border p-4 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>
            No active published certificate template exists for this cohort. Publish and activate a template in Module #6 before issuing certificates.
          </span>
        </div>
      ) : (
        <div className="ii-status-info flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <Award className="h-4 w-4 shrink-0" />
            <span>
              Active template: <strong>{activeTemplate.name}</strong> (v
              {activeTemplate.versionNumber})
            </span>
          </div>
          {canIssue && (
            <div className="flex flex-wrap gap-2">
              {selectedRegIds.length > 0 && (
                <Btn
                  variant="ghost"
                  busy={busyAction === "issue_selected"}
                  onClick={() => handleIssue(true)}
                >
                  <Send className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">
                    Issue Selected ({selectedRegIds.length})
                  </span>
                </Btn>
              )}
              <Btn
                variant="primary"
                busy={busyAction === "issue_all"}
                disabled={eligibleUnissued.length === 0}
                onClick={() => handleIssue(false)}
              >
                <Send className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  Issue All Eligible ({eligibleUnissued.length})
                </span>
              </Btn>
            </div>
          )}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass rounded-2xl p-4">
          <div className="ii-text-subtle text-xs uppercase tracking-wider">
            Evaluated Accepted
          </div>
          <div className="ii-heading font-display mt-2 text-2xl font-semibold tabular-nums">
            {candidates.length}
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="ii-text-subtle text-xs uppercase tracking-wider">
            Eligible (&gt; 60%)
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-200">
            {eligibleCount}
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="ii-text-subtle text-xs uppercase tracking-wider">
            Ineligible (&le; 60%)
          </div>
          <div className="ii-text-muted font-display mt-2 text-2xl font-semibold tabular-nums">
            {ineligibleCount}
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="ii-text-subtle text-xs uppercase tracking-wider">
            Active Issued
          </div>
          <div className="ii-text-accent font-display mt-2 text-2xl font-semibold tabular-nums">
            {issuedCount}
          </div>
        </div>
      </div>

      {/* Candidate Table */}
      <div className="glass overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-sm">
          <thead className="ii-surface-subtle ii-text-subtle text-xs uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 w-10">
                <span className="sr-only">Select</span>
              </th>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Attendance</th>
              <th className="px-4 py-3">Eligibility (&gt;60%)</th>
              <th className="px-4 py-3">Certificate Status</th>
            </tr>
          </thead>
          <tbody className="ii-divide divide-y">
            {candidates.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="ii-text-subtle px-5 py-10 text-center text-sm"
                >
                  No eligibility snapshots found yet. Click &ldquo;Evaluate Eligibility&rdquo; to snapshot accepted participants.
                </td>
              </tr>
            ) : (
              candidates.map(c => {
                const selectable =
                  canIssue && c.snapshot?.isEligible && !c.activeCertificate;
                const checked = selectedRegIds.includes(c.registrationId);
                return (
                  <tr key={c.registrationId}>
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        disabled={!selectable}
                        checked={checked}
                        onChange={e =>
                          setSelectedRegIds(prev =>
                            e.target.checked
                              ? [...prev, c.registrationId]
                              : prev.filter(id => id !== c.registrationId),
                          )
                        }
                        aria-label={`Select ${c.fullName}`}
                        className="h-4 w-4 accent-[#051E6A] disabled:opacity-30 dark:accent-[#CEDAFF]"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="ii-text font-medium">{c.fullName}</div>
                      <div className="ii-text-subtle text-xs">{c.email}</div>
                    </td>
                    <td className="ii-text-muted px-4 py-3.5 font-mono text-xs">
                      {c.registrationReference}
                    </td>
                    <td className="ii-text px-4 py-3.5 text-xs tabular-nums">
                      {c.snapshot.attendedSessionsCount}/
                      {c.snapshot.totalApplicableSessions} (
                      {Number(c.snapshot.attendanceRate).toFixed(2)}%)
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">
                      {c.snapshot.isEligible ? (
                        <span className="text-emerald-700 dark:text-emerald-200">
                          Eligible
                        </span>
                      ) : (
                        <span className="ii-text-subtle">Ineligible</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {c.activeCertificate ? (
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-700 dark:text-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{c.activeCertificate.certificateId}</span>
                        </span>
                      ) : c.latestJob?.status === "failed" ? (
                        <span className="text-rose-700 dark:text-rose-200">
                          Failed: {c.latestJob.lastError || "Job error"}
                        </span>
                      ) : (
                        <span className="ii-text-subtle">Not issued</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Failed / Queued Issuance Jobs */}
      {jobs.length > 0 && (
        <div className="glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="ii-heading font-display text-base font-semibold">
                Issuance Jobs ({jobs.length})
              </h3>
              <p className="ii-text-subtle text-xs">
                Idempotent queue records protecting against duplicate credentials across retries.
              </p>
            </div>
            {canIssue && failedJobs.length > 0 && (
              <Btn
                variant="ghost"
                busy={busyAction === "retry_all"}
                onClick={() => handleRetryJobs()}
              >
                <RefreshCw className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  Retry Failed ({failedJobs.length})
                </span>
              </Btn>
            )}
          </div>

          <div className="ii-divide divide-y text-xs">
            {jobs.slice(0, 20).map(job => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="ii-text font-mono truncate">
                    {job.idempotencyKey}
                  </div>
                  <div className="ii-text-subtle mt-0.5 tabular-nums">
                    Status: <strong>{job.status}</strong> · Attempts:{" "}
                    {job.attemptCount}
                    {job.lastError ? ` · Error: ${job.lastError}` : ""}
                  </div>
                </div>
                {canIssue &&
                  (job.status === "failed" || job.status === "queued") && (
                    <button
                      type="button"
                      disabled={busyAction === job.id}
                      onClick={() => handleRetryJobs(job.id)}
                      className="ii-btn-secondary whitespace-nowrap rounded-lg px-3 py-1.5 font-semibold"
                    >
                      Retry Job
                    </button>
                  )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
