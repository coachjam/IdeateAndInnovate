"use client";

import { FileClock, Loader2, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

type AuditLogRow = {
  id: string;
  actorEmailSnapshot: string;
  action: string;
  entityType: string;
  entityId: string;
  correlationId: string;
  summary: Record<string, unknown>;
  createdAt: string;
};

export default function AuditRecordsAdmin() {
  const [entries, setEntries] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const loadAudit = useCallback(async (searchQuery: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "75" });
      if (searchQuery.trim()) {
        params.set("search", searchQuery.trim());
      }
      const response = await fetch(`/api/admin/audit?${params.toString()}`, {
        credentials: "include",
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to load audit records.");
      }
      setEntries(payload.entries || []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load audit records.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAudit("");
  }, [loadAudit]);

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em]">
            <FileClock className="h-4 w-4" /> Governance &amp; compliance
          </div>
          <h1 className="ii-heading font-display mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Audit records
          </h1>
          <p className="ii-text-muted mt-2 max-w-2xl text-sm leading-6">
            Append-only administrative event log inside <code className="text-xs">ii.audit_logs</code> with sanitized diff summaries and correlation IDs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAudit(search)}
          className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          void loadAudit(search);
        }}
        className="mt-7 flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="ii-text-subtle pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter by action, entity, actor email, or correlation ID…"
            className="ii-input w-full rounded-xl py-3 pl-10 pr-4 text-sm"
          />
        </div>
        <button
          type="submit"
          className="ii-btn-primary rounded-xl px-5 py-3 text-sm font-semibold"
        >
          Search
        </button>
      </form>

      <div className="glass mt-6 overflow-x-auto rounded-2xl">
        {loading ? (
          <div className="ii-text-subtle flex items-center justify-center gap-3 p-12 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading audit records…
          </div>
        ) : entries.length === 0 ? (
          <div className="ii-text-subtle p-12 text-center text-sm">
            No audit events recorded yet. Administrative actions will appear here automatically.
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="ii-surface-subtle ii-text-subtle uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Actor</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Entity</th>
                <th className="px-5 py-3">Summary</th>
                <th className="px-5 py-3">Correlation ID</th>
              </tr>
            </thead>
            <tbody className="ii-divide divide-y">
              {entries.map(row => (
                <tr key={row.id} className="align-top">
                  <td className="ii-text-muted whitespace-nowrap px-5 py-4">
                    {new Date(row.createdAt).toLocaleString()}
                  </td>
                  <td className="ii-text px-5 py-4 font-medium">
                    {row.actorEmailSnapshot}
                  </td>
                  <td className="px-5 py-4">
                    <span className="ii-surface-subtle ii-border ii-text inline-block rounded-md border px-2 py-0.5 font-medium">
                      {row.action}
                    </span>
                  </td>
                  <td className="ii-text-muted px-5 py-4">
                    {row.entityType}:{row.entityId.slice(0, 12)}
                  </td>
                  <td className="ii-text-muted max-w-xs break-words px-5 py-4">
                    {Object.keys(row.summary || {}).length > 0
                      ? JSON.stringify(row.summary)
                      : "—"}
                  </td>
                  <td className="ii-text-subtle whitespace-nowrap px-5 py-4">
                    {row.correlationId.slice(0, 14)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
