"use client";

import { useState, useEffect } from "react";
import { Building2, ExternalLink, Search, Webhook } from "lucide-react";
import { toast } from "sonner";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import PaystackSettingsAdmin from "./PaystackSettingsAdmin";

export default function PartnershipsAdmin() {
  const [view, setView] = useState<"queue" | "paystack">("queue");
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchApplications = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/partnerships?status=${statusFilter}`, {
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load partnership applications.");
      }
      setApplications(data.applications || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load partnership applications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleAction = async (
    appId: string,
    action: "approve" | "reject" | "clarify" | "publish",
  ) => {
    setActionLoading(true);
    try {
      const endpoint =
        action === "publish"
          ? `/api/admin/partnerships/${appId}/publish`
          : `/api/admin/partnerships/${appId}/review`;
      const body = action === "publish" ? {} : { action, notes: actionNote };
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update partnership application.");
      }
      toast.success(
        action === "publish"
          ? "Partner approved and published to showcase."
          : action === "approve"
            ? "Partnership application approved."
            : action === "clarify"
              ? "Clarification requested."
              : "Partnership application rejected.",
      );
      setSelectedApp(null);
      setActionNote("");
      await fetchApplications();
    } catch (err: any) {
      toast.error(err?.message || "Action failed.");
    } finally {
      setActionLoading(false);
    }
  };

  const filtered = applications.filter(app => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      app.applicationReference.toLowerCase().includes(q) ||
      app.organisation?.officialName?.toLowerCase().includes(q) ||
      app.contactEmail.toLowerCase().includes(q)
    );
  });

  const selectedWebsiteUrl = normalizeExternalUrl(selectedApp?.organisation?.websiteUrl);

  return (
    <div className="space-y-6">
      <div className="ii-surface-subtle ii-border flex w-fit rounded-xl border p-1">
        <button
          type="button"
          onClick={() => setView("queue")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            view === "queue" ? "ii-btn-primary" : "ii-text-muted hover:text-[var(--ii-ink)]"
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> Applications &amp; Review Queue
        </button>
        <button
          type="button"
          onClick={() => setView("paystack")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            view === "paystack" ? "ii-btn-primary" : "ii-text-muted hover:text-[var(--ii-ink)]"
          }`}
        >
          <Webhook className="h-3.5 w-3.5" /> Paystack &amp; Gateway Settings
        </button>
      </div>

      {view === "paystack" ? (
        <PaystackSettingsAdmin />
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="ii-heading font-display text-2xl font-bold">
                Partnerships &amp; Sponsorships
              </h2>
              <p className="ii-text-muted text-sm">
                Review partner applications, verify monetary contributions, and publish showcase profiles.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="ii-text-muted absolute inset-y-0 left-3 my-auto h-4 w-4" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search reference or org..."
                  className="ii-input rounded-xl border pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="ii-input rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="pending_payment">Pending Payment</option>
                <option value="payment_confirmed">Payment Confirmed</option>
                <option value="clarification_requested">Clarification Requested</option>
                <option value="approved">Approved</option>
                <option value="published">Published</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="glass overflow-hidden rounded-3xl shadow-sm">
            {loading ? (
              <div className="p-12 text-center ii-text-muted">
                Loading partnership applications…
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-12 text-center ii-text-muted">
                No partnership applications found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="ii-border border-b bg-[var(--ii-card-bg)] font-semibold">
                    <tr>
                      <th className="p-4">Reference</th>
                      <th className="p-4">Organisation</th>
                      <th className="p-4">Track</th>
                      <th className="p-4">Contribution</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ii-border)]">
                    {filtered.map(app => (
                      <tr key={app.id} className="hover:bg-[var(--ii-card-bg)]/50 transition">
                        <td className="p-4 font-mono font-medium">{app.applicationReference}</td>
                        <td className="p-4">
                          <div className="font-semibold">{app.organisation?.officialName}</div>
                          <div className="ii-text-muted text-xs">{app.contactEmail}</div>
                        </td>
                        <td className="p-4 capitalize">{app.partnershipType}</td>
                        <td className="p-4 uppercase text-xs font-semibold">
                          {app.contributionType}
                        </td>
                        <td className="p-4">
                          <span className="ii-badge rounded-full px-2.5 py-1 text-xs font-medium uppercase tracking-wider">
                            {app.applicationStatus}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => setSelectedApp(app)}
                            className="ii-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedApp && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
              <div className="glass max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6 sm:p-8 shadow-2xl">
                <div className="flex items-center justify-between border-b pb-4">
                  <div className="flex items-center gap-3">
                    {selectedApp.organisation?.logoAssetUrl && (
                      <img
                        src={selectedApp.organisation.logoAssetUrl}
                        alt={selectedApp.organisation?.officialName || "Logo"}
                        className="h-12 w-12 rounded-xl border ii-border bg-white object-contain p-1"
                      />
                    )}
                    <div>
                      <span className="ii-text-muted text-xs font-mono">
                        {selectedApp.applicationReference}
                      </span>
                      <h3 className="ii-heading font-display text-xl font-bold">
                        {selectedApp.organisation?.officialName}
                      </h3>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedApp(null)}
                    className="ii-text-muted hover:ii-text text-xl"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-6 space-y-4 text-sm">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="ii-text-muted block text-xs">Partnership Track</span>
                      <span className="ii-heading font-semibold uppercase">
                        {selectedApp.partnershipType}
                      </span>
                    </div>
                    <div>
                      <span className="ii-text-muted block text-xs">Contribution Type</span>
                      <span className="ii-heading font-semibold uppercase">
                        {selectedApp.contributionType}
                        {selectedApp.contribution?.proposedAmountMinor
                          ? ` (${selectedApp.contribution.currency || "NGN"} ${(
                              selectedApp.contribution.proposedAmountMinor / 100
                            ).toLocaleString()})`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="ii-text-muted block text-xs">Contact Name</span>
                      <span className="ii-heading font-medium">{selectedApp.contactName}</span>
                    </div>
                    <div>
                      <span className="ii-text-muted block text-xs">Contact Email</span>
                      <span className="ii-heading font-medium">{selectedApp.contactEmail}</span>
                    </div>
                    {selectedApp.cohortTitle && (
                      <div>
                        <span className="ii-text-muted block text-xs">Target Cohort</span>
                        <span className="ii-heading font-medium">{selectedApp.cohortTitle}</span>
                      </div>
                    )}
                    {selectedWebsiteUrl && (
                      <div>
                        <span className="ii-text-muted block text-xs">Website</span>
                        <a
                          href={selectedWebsiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ii-text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
                        >
                          {selectedWebsiteUrl} <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>

                  {selectedApp.contribution?.inKindDescription && (
                    <div>
                      <span className="ii-text-muted block text-xs">In-Kind Contribution</span>
                      <p className="ii-text mt-1 rounded-xl border bg-[var(--ii-card-bg)] p-3 text-xs leading-relaxed">
                        {selectedApp.contribution.inKindDescription}
                      </p>
                    </div>
                  )}

                  <div>
                    <span className="ii-text-muted block text-xs">Organisation Description</span>
                    <p className="ii-text mt-1 rounded-xl border bg-[var(--ii-card-bg)] p-3 text-xs leading-relaxed">
                      {selectedApp.organisationDescription}
                    </p>
                  </div>

                  {selectedApp.proposal && Object.keys(selectedApp.proposal).length > 0 && (
                    <div>
                      <span className="ii-text-muted block text-xs">Proposal / Goals</span>
                      <pre className="ii-text mt-1 whitespace-pre-wrap rounded-xl border bg-[var(--ii-card-bg)] p-3 text-xs font-mono">
                        {JSON.stringify(selectedApp.proposal, null, 2)}
                      </pre>
                    </div>
                  )}

                  <div>
                    <label className="ii-text block text-xs font-medium">
                      Review Notes / Feedback
                    </label>
                    <textarea
                      rows={2}
                      value={actionNote}
                      onChange={e => setActionNote(e.target.value)}
                      placeholder="Optional review notes..."
                      className="ii-input mt-1 w-full rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-3 pt-4 border-t">
                    <button
                      disabled={actionLoading}
                      onClick={() => handleAction(selectedApp.id, "reject")}
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      disabled={actionLoading}
                      onClick={() => handleAction(selectedApp.id, "clarify")}
                      className="ii-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      Request Clarification
                    </button>
                    <button
                      disabled={actionLoading}
                      onClick={() => handleAction(selectedApp.id, "approve")}
                      className="ii-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      Approve Application
                    </button>
                    <button
                      disabled={actionLoading}
                      onClick={() => handleAction(selectedApp.id, "publish")}
                      className="ii-btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      Approve &amp; Publish to Showcase
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
