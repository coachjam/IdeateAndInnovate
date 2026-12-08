"use client";

import {
  Ban,
  FileCheck2,
  Mail,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, Loading } from "./ui";

type CohortOption = {
  cohort: { id: string; slug: string; title: string; editionLabel: string };
  config: any;
};

export default function CertificateRecordsAdmin({
  cohorts,
  selectedCohortId,
  onSelectCohort,
  canIssue,
  canRevoke,
}: {
  cohorts: CohortOption[];
  selectedCohortId: string;
  onSelectCohort: (id: string) => void;
  canIssue: boolean;
  canRevoke: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<any[]>([]);

  const [reissueTarget, setReissueTarget] = useState<any | null>(null);
  const [correctedName, setCorrectedName] = useState("");
  const [reissueReason, setReissueReason] = useState("");

  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCohortId) params.set("cohortId", selectedCohortId);
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/certificates?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Could not load certificate records.");
      }
      setRecords(json.certificates || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load certificate records.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId, statusFilter, search]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const handleConfirmReissue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reissueTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reissue_certificate",
          certificateRecordId: reissueTarget.id,
          correctedHolderName: correctedName,
          reason: reissueReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Certificate reissue failed.");
      }
      toast.success(
        `Reissued as ${json.certificate.certificateId}. Prior credential marked superseded.`,
      );
      setReissueTarget(null);
      setCorrectedName("");
      setReissueReason("");
      await loadRecords();
    } catch (err: any) {
      toast.error(err?.message || "Could not reissue certificate.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke_certificate",
          certificateRecordId: revokeTarget.id,
          reason: revokeReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Certificate revocation failed.");
      }
      toast.success(`Revoked certificate ${json.certificate.certificateId}.`);
      setRevokeTarget(null);
      setRevokeReason("");
      await loadRecords();
    } catch (err: any) {
      toast.error(err?.message || "Could not revoke certificate.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #8 · Certificate Records
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Issued Credentials, Reissue &amp; Revocation
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Audit certificate statuses, monitor Brevo delivery outbox status, perform controlled name-correction reissues, or revoke invalid credentials.
          </p>
        </div>

        <select
          value={selectedCohortId}
          onChange={e => onSelectCohort(e.target.value)}
          aria-label="Filter by cohort"
          className="ii-input rounded-xl px-3.5 py-2 text-sm"
        >
          <option value="">All cohorts</option>
          {cohorts.map(c => (
            <option key={c.cohort.id} value={c.cohort.id}>
              {c.cohort.title} ({c.cohort.editionLabel})
            </option>
          ))}
        </select>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="ii-surface-subtle ii-border flex overflow-x-auto rounded-xl border p-1">
          {[
            ["", "All"],
            ["issued", "Issued"],
            ["revoked", "Revoked"],
            ["superseded", "Superseded"],
          ].map(([val, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === val
                  ? "ii-btn-primary"
                  : "ii-text-muted hover:text-[var(--ii-ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1">
          <Search
            className="ii-text-subtle pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by Certificate ID, holder name, email, or ref…"
            className="ii-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm"
          />
        </div>
      </div>

      {/* Records Table */}
      <div className="glass overflow-x-auto rounded-2xl">
        {loading ? (
          <Loading />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="ii-surface-subtle ii-text-subtle text-xs uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Certificate ID</th>
                <th className="px-4 py-3">Holder</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Email Outbox</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="ii-divide divide-y">
              {records.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="ii-text-subtle px-5 py-10 text-center text-sm"
                  >
                    No certificate records match your current filter.
                  </td>
                </tr>
              ) : (
                records.map(rec => (
                  <tr key={rec.id}>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold">
                      <span className="ii-text">{rec.certificateId}</span>
                      <div className="ii-text-subtle mt-0.5 font-sans text-[11px] font-normal">
                        {rec.registrationReference}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="ii-text font-medium">
                        {rec.holderNameSnapshot}
                      </div>
                      <div className="ii-text-subtle text-xs">
                        {rec.participantEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={`font-semibold uppercase ${
                          rec.status === "issued"
                            ? "text-emerald-700 dark:text-emerald-200"
                            : rec.status === "revoked"
                              ? "text-rose-700 dark:text-rose-200"
                              : "ii-text-accent"
                        }`}
                      >
                        {rec.status}
                      </span>
                      {rec.revocationReason && (
                        <div className="ii-text-subtle mt-0.5 max-w-[200px] truncate">
                          Reason: {rec.revocationReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="ii-text-accent h-3.5 w-3.5 shrink-0" />
                        <span className="capitalize">{rec.outboxStatus}</span>
                      </span>
                      {rec.outboxLastError && (
                        <div className="mt-0.5 max-w-[180px] truncate text-[11px] text-rose-700 dark:text-rose-200">
                          {rec.outboxLastError}
                        </div>
                      )}
                    </td>
                    <td className="ii-text-muted px-4 py-3.5 text-xs tabular-nums">
                      {new Date(rec.issuedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-2">
                        {canIssue && rec.status !== "superseded" && (
                          <button
                            type="button"
                            onClick={() => {
                              setReissueTarget(rec);
                              setCorrectedName(rec.holderNameSnapshot);
                              setReissueReason("");
                            }}
                            className="ii-btn-secondary inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                            <span>Reissue</span>
                          </button>
                        )}
                        {canRevoke && rec.status === "issued" && (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeTarget(rec);
                              setRevokeReason("");
                            }}
                            className="ii-status-danger inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <Ban className="h-3.5 w-3.5 shrink-0" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Controlled Correction / Reissue Modal */}
      {reissueTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleConfirmReissue}
            className="glass w-full max-w-md rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="ii-heading font-display text-lg font-semibold">
                  Controlled Reissue
                </h3>
                <p className="ii-text-subtle mt-1 font-mono text-xs">
                  Superseding {reissueTarget.certificateId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReissueTarget(null)}
                aria-label="Close modal"
                className="ii-text-muted rounded-lg p-1 hover:bg-[var(--ii-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="ii-text-muted block text-sm font-medium">
              Corrected Holder Name <span className="ii-text-accent">*</span>
              <input
                type="text"
                required
                minLength={2}
                value={correctedName}
                onChange={e => setCorrectedName(e.target.value)}
                className="ii-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="ii-text-muted block text-sm font-medium">
              Audit Reason for Reissue <span className="ii-text-accent">*</span>
              <textarea
                rows={3}
                required
                minLength={3}
                value={reissueReason}
                onChange={e => setReissueReason(e.target.value)}
                placeholder="e.g. Participant requested spelling correction for middle name"
                className="ii-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Btn
                variant="ghost"
                onClick={() => setReissueTarget(null)}
                disabled={submitting}
              >
                Cancel
              </Btn>
              <Btn type="submit" busy={submitting}>
                <FileCheck2 className="h-4 w-4 shrink-0" />
                <span>Confirm Reissue</span>
              </Btn>
            </div>
          </form>
        </div>
      )}

      {/* Revocation Modal */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleConfirmRevoke}
            className="glass w-full max-w-md rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="ii-heading font-display text-lg font-semibold">
                  Revoke Certificate
                </h3>
                <p className="ii-text-subtle mt-1 font-mono text-xs">
                  {revokeTarget.certificateId} ·{" "}
                  {revokeTarget.holderNameSnapshot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                aria-label="Close modal"
                className="ii-text-muted rounded-lg p-1 hover:bg-[var(--ii-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="ii-text-muted text-xs leading-5">
              Revoking immediately blocks certificate retrieval downloads and updates
              public verification to show Revoked status. Your private reason is stored
              in the admin audit log only.
            </p>

            <label className="ii-text-muted block text-sm font-medium">
              Mandatory Revocation Reason{" "}
              <span className="ii-text-accent">*</span>
              <textarea
                rows={3}
                required
                minLength={3}
                value={revokeReason}
                onChange={e => setRevokeReason(e.target.value)}
                placeholder="State the reason for revocation…"
                className="ii-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Btn
                variant="ghost"
                onClick={() => setRevokeTarget(null)}
                disabled={submitting}
              >
                Cancel
              </Btn>
              <Btn type="submit" variant="danger" busy={submitting}>
                <Ban className="h-4 w-4 shrink-0" />
                <span>Revoke Credential</span>
              </Btn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
