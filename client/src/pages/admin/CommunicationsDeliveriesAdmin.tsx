"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type {
  CommunicationDeliveryDTO,
  CommunicationsHealthTelemetry,
} from "@src/shared/db/schema/iiPhase8";

export default function CommunicationsDeliveriesAdmin() {
  const [deliveries, setDeliveries] = useState<CommunicationDeliveryDTO[]>([]);
  const [telemetry, setTelemetry] = useState<CommunicationsHealthTelemetry | null>(null);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [delRes, telemRes] = await Promise.all([
        fetch(`/api/admin/communications/deliveries?state=${stateFilter === "all" ? "" : stateFilter}&search=${encodeURIComponent(searchQuery)}`, {
          credentials: "include",
        }),
        fetch("/api/admin/communications/telemetry", { credentials: "include" }),
      ]);

      const [delData, telemData] = await Promise.all([delRes.json(), telemRes.json()]);

      if (delRes.ok && delData.ok) {
        setDeliveries(delData.deliveries || []);
      }
      if (telemRes.ok && telemData.ok) {
        setTelemetry(telemData.telemetry || null);
      }
    } catch {
      toast.error("Failed to load communications delivery data.");
    } finally {
      setLoading(false);
    }
  }, [stateFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRetryDelivery = async (deliveryId: string) => {
    setRetryingId(deliveryId);
    try {
      const res = await fetch("/api/admin/communications/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ deliveryId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Delivery retry enqueued.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to retry delivery.");
    } finally {
      setRetryingId(null);
    }
  };

  const getBadge = (state: string) => {
    switch (state) {
      case "delivered":
        return "bg-emerald-500/10 text-emerald-600 border border-emerald-500/30";
      case "accepted_by_provider":
        return "bg-sky-500/10 text-sky-600 border border-sky-500/30";
      case "queued":
        return "bg-amber-500/10 text-amber-600 border border-amber-500/30";
      case "soft_bounced":
      case "hard_bounced":
        return "bg-orange-500/10 text-orange-600 border border-orange-500/30";
      default:
        return "bg-rose-500/10 text-rose-600 border border-rose-500/30";
    }
  };

  return (
    <div className="space-y-6">
      {/* Telemetry Cards */}
      {telemetry && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="glass rounded-2xl p-4 border">
            <span className="ii-text-subtle text-xs uppercase font-semibold">Total Deliveries</span>
            <div className="ii-heading font-display mt-2 text-2xl font-bold">{telemetry.totalDeliveries}</div>
          </div>
          <div className="glass rounded-2xl p-4 border">
            <span className="ii-text-subtle text-xs uppercase font-semibold">Delivered</span>
            <div className="text-emerald-600 font-display mt-2 text-2xl font-bold">{telemetry.deliveredCount}</div>
          </div>
          <div className="glass rounded-2xl p-4 border">
            <span className="ii-text-subtle text-xs uppercase font-semibold">Accepted by Provider</span>
            <div className="text-sky-600 font-display mt-2 text-2xl font-bold">{telemetry.acceptedByProvider}</div>
          </div>
          <div className="glass rounded-2xl p-4 border">
            <span className="ii-text-subtle text-xs uppercase font-semibold">Bounced / Blocked</span>
            <div className="text-orange-600 font-display mt-2 text-2xl font-bold">{telemetry.bouncedCount}</div>
          </div>
          <div className="glass rounded-2xl p-4 border">
            <span className="ii-text-subtle text-xs uppercase font-semibold">Dead Letter Jobs</span>
            <div className={`font-display mt-2 text-2xl font-bold ${telemetry.deadLetterJobsCount > 0 ? "text-rose-600 animate-pulse" : "ii-text"}`}>
              {telemetry.deadLetterJobsCount}
            </div>
          </div>
        </div>
      )}

      {/* Filters & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {["all", "accepted_by_provider", "delivered", "soft_bounced", "hard_bounced", "failed"].map(s => (
            <button
              key={s}
              onClick={() => setStateFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                stateFilter === s ? "ii-btn-primary" : "ii-btn-secondary"
              }`}
            >
              {s.replace(/_/g, " ")}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <div className="relative">
            <Search className="ii-text-subtle absolute inset-y-0 left-3 my-auto h-3.5 w-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search recipient..."
              className="ii-input rounded-xl pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
          <button
            onClick={loadData}
            className="ii-btn-secondary rounded-xl p-2"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Deliveries Table */}
      <div className="glass overflow-hidden rounded-2xl border">
        {loading ? (
          <div className="py-12 text-center ii-text-subtle text-sm">Loading delivery records…</div>
        ) : deliveries.length === 0 ? (
          <div className="py-12 text-center ii-text-subtle text-sm">No delivery events found for this filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="ii-surface-subtle ii-border border-b font-semibold">
                <tr>
                  <th className="p-3.5">Recipient</th>
                  <th className="p-3.5">Event Key</th>
                  <th className="p-3.5">Provider Message ID</th>
                  <th className="p-3.5">State</th>
                  <th className="p-3.5">Sent / Delivered</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ii-border)]">
                {deliveries.map(d => (
                  <tr key={d.id} className="hover:bg-[var(--ii-surface-subtle)] transition">
                    <td className="p-3.5 font-medium ii-text">{d.recipientEmail}</td>
                    <td className="p-3.5 font-mono text-[11px] ii-text-muted">{d.eventKey}</td>
                    <td className="p-3.5 font-mono text-[11px] ii-text-subtle truncate max-w-[140px]">
                      {d.providerMessageId || "—"}
                    </td>
                    <td className="p-3.5">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getBadge(d.deliveryState)}`}>
                        {d.deliveryState.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3.5 ii-text-muted">
                      {d.deliveredAt
                        ? new Date(d.deliveredAt).toLocaleTimeString()
                        : d.sentAt
                          ? new Date(d.sentAt).toLocaleTimeString()
                          : "Pending"}
                    </td>
                    <td className="p-3.5 text-right">
                      {(d.deliveryState === "failed" || d.deliveryState.includes("bounced")) && (
                        <button
                          disabled={retryingId === d.id}
                          onClick={() => handleRetryDelivery(d.id)}
                          className="ii-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        >
                          <RefreshCw className={`h-3 w-3 ${retryingId === d.id ? "animate-spin" : ""}`} />
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
