"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { REGISTRATION_STATUS_LABELS } from "@modules/registrations/schemas";
import type {
  PaginatedRegistrationsResult,
  RegistrationDetailResult,
} from "@modules/registrations/service";
import type { RegistrationStatus } from "@src/shared/db/schema/ii";
import { Btn, Loading } from "./ui";

const STATUS_TABS: Array<[RegistrationStatus | "", string]> = [
  ["", "All"],
  ["pending", "Pending"],
  ["accepted", "Accepted"],
  ["waitlisted", "Waitlisted"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
];

function statusBadgeClass(status: RegistrationStatus): string {
  switch (status) {
    case "accepted":
      return "ii-status-success";
    case "pending":
      return "ii-status-info";
    case "rejected":
      return "ii-status-danger";
    default:
      return "ii-status-neutral";
  }
}

export default function RegistrationsV2Admin({
  canReview = true,
  canExport = true,
}: {
  canReview?: boolean;
  canExport?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<RegistrationStatus | "">("");
  const [cohortId, setCohortId] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PaginatedRegistrationsResult | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] =
    useState<RegistrationDetailResult | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "20");
      if (cohortId) params.set("cohortId", cohortId);
      if (statusFilter) params.set("status", statusFilter);
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

      const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to load registrations.");
      }
      setData(json);
    } catch (e: any) {
      toast.error(e?.message || "Could not load registrations.");
    } finally {
      setLoading(false);
    }
  }, [page, cohortId, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openDetail = async (registrationId: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/admin/registrations?id=${encodeURIComponent(registrationId)}`,
        { credentials: "include" },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to load registration detail.");
      }
      setSelectedDetail(json.detail);
      setReviewNote(json.detail?.registration?.reviewNote || "");
    } catch (e: any) {
      toast.error(e?.message || "Could not open registration detail.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDecision = async (
    registrationId: string,
    nextStatus: "accepted" | "rejected" | "waitlisted" | "withdrawn",
    note = "",
  ) => {
    setReviewBusy(true);
    try {
      const res = await fetch("/api/admin/registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          registrationId,
          status: nextStatus,
          reviewNote: note,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not update registration status.");
      }
      toast.success(
        `Registration marked as ${REGISTRATION_STATUS_LABELS[nextStatus]}.`,
      );
      if (selectedDetail?.registration.id === registrationId) {
        setSelectedDetail(json.detail);
      }
      await loadList();
    } catch (e: any) {
      toast.error(e?.message || "Status update failed.");
    } finally {
      setReviewBusy(false);
    }
  };

  const handleExport = () => {
    const params = new URLSearchParams();
    if (cohortId) params.set("cohortId", cohortId);
    if (statusFilter) params.set("status", statusFilter);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    window.location.href = `/api/admin/registrations/export?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Participant Queue
          </div>
          <h2 className="ii-heading font-display mt-2 text-2xl font-semibold sm:text-3xl">
            Cohort Registrations
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Inspect dynamic cohort applications, review pending entries, and export audited participant datasets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={loadList}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Btn>
          {canExport && (
            <Btn variant="ghost" onClick={handleExport}>
              <Download className="h-4 w-4" /> Export CSV
            </Btn>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="ii-surface-subtle ii-border flex overflow-x-auto rounded-xl border p-1">
          {STATUS_TABS.map(([val, label]) => {
            const count =
              data?.countsByStatus?.[val === "" ? "all" : val] ?? null;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition ${
                  statusFilter === val
                    ? "ii-btn-primary"
                    : "ii-text-muted hover:text-[var(--ii-ink)]"
                }`}
              >
                {label}
                {count !== null ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>

        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search name, email, or II-REG-..."
          className="ii-input min-w-0 flex-1 rounded-xl px-4 py-2.5 text-sm"
        />

        <select
          value={cohortId}
          onChange={e => {
            setCohortId(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by cohort"
          className="ii-input rounded-xl px-3 py-2.5 text-sm lg:w-64"
        >
          <option value="">All cohorts</option>
          {(data?.cohorts ?? []).map(c => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      <div className="glass overflow-x-auto rounded-2xl">
        <div className="ii-surface-subtle ii-text-subtle hidden grid-cols-[1.1fr_1.2fr_1fr_.8fr_auto] gap-4 px-5 py-3 text-xs uppercase tracking-wider md:grid">
          <span>Participant</span>
          <span>Cohort &amp; Reference</span>
          <span>Contact</span>
          <span>Status</span>
          <span>Actions</span>
        </div>

        {loading ? (
          <Loading />
        ) : !data?.rows.length ? (
          <div className="ii-text-subtle p-12 text-center text-sm">
            <Users className="mx-auto mb-3 h-7 w-7 opacity-40" />
            No matching registrations found.
          </div>
        ) : (
          <div className="ii-divide divide-y">
            {data.rows.map(item => (
              <div
                key={item.registration.id}
                className="grid gap-3 px-5 py-4 md:grid-cols-[1.1fr_1.2fr_1fr_.8fr_auto] md:items-center"
              >
                <div className="min-w-0">
                  <div className="ii-text truncate font-medium">
                    {item.participant.fullName}
                  </div>
                  <div className="ii-text-subtle mt-0.5 text-xs">
                    {item.participant.location || "Location unspecified"} ·{" "}
                    {new Date(item.registration.submittedAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="min-w-0 text-sm">
                  <div className="ii-text truncate font-medium">
                    {item.cohort.title}
                  </div>
                  <code className="ii-text-accent mt-0.5 block font-mono text-xs">
                    {item.registration.registrationReference}
                  </code>
                </div>

                <div className="ii-text-muted min-w-0 text-xs">
                  <div className="truncate">{item.participant.email}</div>
                  {item.participant.phone && (
                    <div className="mt-0.5 truncate">{item.participant.phone}</div>
                  )}
                </div>

                <div>
                  <span
                    className={`inline-block rounded-md border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${statusBadgeClass(item.registration.status)}`}
                  >
                    {REGISTRATION_STATUS_LABELS[item.registration.status]}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {canReview && item.registration.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={reviewBusy}
                        onClick={() =>
                          handleDecision(item.registration.id, "accepted")
                        }
                        className="ii-status-success rounded-lg border p-2 hover:opacity-90"
                        title="Accept"
                        aria-label={`Accept ${item.participant.fullName}`}
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={reviewBusy}
                        onClick={() =>
                          handleDecision(item.registration.id, "rejected")
                        }
                        className="ii-status-danger rounded-lg border p-2 hover:opacity-90"
                        title="Reject"
                        aria-label={`Reject ${item.participant.fullName}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openDetail(item.registration.id)}
                    className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspect</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs">
          <div className="ii-text-subtle">
            Showing page {data.page} of {data.totalPages} ({data.total} total)
          </div>
          <div className="flex gap-2">
            <Btn
              variant="ghost"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Btn>
            <Btn
              variant="ghost"
              disabled={page >= data.totalPages}
              onClick={() => setPage(p => Math.min(data.totalPages, p + 1))}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Btn>
          </div>
        </div>
      )}

      {(selectedDetail || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          onClick={() => !reviewBusy && setSelectedDetail(null)}
        >
          <div
            className="ii-page-shell ii-border h-full w-full max-w-xl overflow-y-auto border-l p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            {detailLoading || !selectedDetail ? (
              <Loading />
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <code className="ii-text-accent font-mono text-xs font-semibold">
                      {selectedDetail.registration.registrationReference}
                    </code>
                    <h3 className="ii-heading font-display mt-1 text-2xl font-semibold">
                      {selectedDetail.participant.fullName}
                    </h3>
                    <p className="ii-text-muted text-xs">
                      {selectedDetail.cohort.title} · Form v
                      {selectedDetail.formVersion?.versionNumber ?? 1}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="ii-text-muted rounded-lg p-2 hover:bg-[var(--ii-surface-subtle)]"
                    aria-label="Close detail drawer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="ii-surface-subtle ii-border grid gap-3 rounded-2xl border p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="ii-text-subtle block uppercase tracking-wider">
                      Status
                    </span>
                    <span
                      className={`mt-1 inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${statusBadgeClass(selectedDetail.registration.status)}`}
                    >
                      {REGISTRATION_STATUS_LABELS[selectedDetail.registration.status]}
                    </span>
                  </div>
                  <div>
                    <span className="ii-text-subtle block uppercase tracking-wider">
                      Submitted
                    </span>
                    <span className="ii-text mt-1 block">
                      {new Date(
                        selectedDetail.registration.submittedAt,
                      ).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="ii-text-subtle block uppercase tracking-wider">
                      Email
                    </span>
                    <span className="ii-text mt-1 block break-all">
                      {selectedDetail.participant.email}
                    </span>
                  </div>
                  <div>
                    <span className="ii-text-subtle block uppercase tracking-wider">
                      Consent Recorded
                    </span>
                    <span className="ii-text mt-1 block">
                      v{selectedDetail.registration.consentVersion} ·{" "}
                      {new Date(
                        selectedDetail.registration.consentAcceptedAt,
                      ).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="ii-heading font-display text-sm font-semibold">
                    Submitted Form Answers
                  </div>
                  {selectedDetail.answers.length === 0 ? (
                    <p className="ii-text-subtle text-xs">
                      No custom form answers stored.
                    </p>
                  ) : (
                    selectedDetail.answers.map(ans => {
                      const displayVal =
                        ans.valueJson !== null && ans.valueJson !== undefined
                          ? Array.isArray(ans.valueJson)
                            ? ans.valueJson.join(", ")
                            : typeof ans.valueJson === "boolean"
                              ? ans.valueJson
                                ? "Yes"
                                : "No"
                              : JSON.stringify(ans.valueJson)
                          : ans.valueText || "—";

                      return (
                        <div
                          key={ans.fieldKey}
                          className="ii-border rounded-xl border p-3.5"
                        >
                          <div className="ii-text-subtle text-[11px] font-medium uppercase tracking-wider">
                            {ans.label}
                          </div>
                          <div className="ii-text mt-1 whitespace-pre-wrap text-sm">
                            {displayVal}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {canReview && (
                  <div className="ii-border space-y-3 border-t pt-5">
                    <label className="ii-text-muted block text-xs font-medium">
                      Reviewer Note (included in decision notification email if provided)
                      <textarea
                        rows={3}
                        value={reviewNote}
                        onChange={e => setReviewNote(e.target.value)}
                        placeholder="Optional message for participant..."
                        className="ii-input mt-2 w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Btn
                        busy={reviewBusy}
                        onClick={() =>
                          handleDecision(
                            selectedDetail.registration.id,
                            "accepted",
                            reviewNote,
                          )
                        }
                      >
                        <Check className="h-4 w-4" /> Accept
                      </Btn>
                      <Btn
                        variant="ghost"
                        busy={reviewBusy}
                        onClick={() =>
                          handleDecision(
                            selectedDetail.registration.id,
                            "waitlisted",
                            reviewNote,
                          )
                        }
                      >
                        <Clock className="h-4 w-4" /> Waitlist
                      </Btn>
                      <Btn
                        variant="danger"
                        busy={reviewBusy}
                        onClick={() =>
                          handleDecision(
                            selectedDetail.registration.id,
                            "rejected",
                            reviewNote,
                          )
                        }
                      >
                        <X className="h-4 w-4" /> Reject
                      </Btn>
                      <Btn
                        variant="ghost"
                        busy={reviewBusy}
                        onClick={() =>
                          handleDecision(
                            selectedDetail.registration.id,
                            "withdrawn",
                            reviewNote,
                          )
                        }
                      >
                        Mark Withdrawn
                      </Btn>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
