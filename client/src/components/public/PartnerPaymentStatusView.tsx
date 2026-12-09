"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export function PartnerPaymentStatusView() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("reference") || searchParams.get("trxref") || "";

  const [referenceInput, setReferenceInput] = useState(initialRef);
  const [activeReference, setActiveReference] = useState(initialRef);
  const [loading, setLoading] = useState(Boolean(initialRef));
  const [statusData, setStatusData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async (ref: string) => {
    if (!ref.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/partnerships/verify-payment?reference=${encodeURIComponent(ref.trim())}`);
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Payment record not found or verification error.");
      }
      setStatusData(data);
    } catch (err: any) {
      setError(err?.message || "Failed to verify transaction status.");
      setStatusData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeReference) {
      checkStatus(activeReference);
    }
  }, [activeReference, checkStatus]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (referenceInput.trim()) {
      setActiveReference(referenceInput.trim());
    }
  };

  const isConfirmed = statusData?.paymentStatus === "confirmed";
  const isPending = statusData?.paymentStatus === "initialized" || statusData?.paymentStatus === "pending";
  const isFailed = statusData?.paymentStatus === "failed" || statusData?.paymentStatus === "abandoned";

  return (
    <div className="mx-auto max-w-2xl py-8 sm:px-6 sm:py-20">
      {/* Header */}
      <div className="text-center">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.2em]">
          Partnership Status
        </div>
        <h1 className="ii-heading font-display mt-3 text-2xl font-bold sm:text-4xl">
          Contribution &amp; Verification
        </h1>
        <p className="ii-text-muted mx-auto mt-2.5 max-w-lg text-xs leading-relaxed sm:mt-3 sm:text-sm">
          Real-time transaction status verified directly with the Paystack settlement gateway.
        </p>
      </div>

      {/* Main Status Card */}
      <div className="glass ii-border mt-6 rounded-3xl border p-4 shadow-lg sm:mt-8 sm:p-8">
        {loading ? (
          <div className="py-12 text-center">
            <RefreshCw className="ii-text-accent h-8 w-8 animate-spin mx-auto" />
            <p className="ii-text-muted mt-4 text-sm font-medium">Verifying transaction with Paystack…</p>
            <p className="ii-text-subtle text-xs mt-1">Please wait a few moments while we confirm your payment.</p>
          </div>
        ) : error ? (
          <div className="py-6 text-center space-y-4">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <XCircle className="h-7 w-7" />
            </div>
            <div>
              <h2 className="ii-heading text-lg font-bold">Verification Error</h2>
              <p className="ii-text-muted text-xs mt-1 max-w-md mx-auto">{error}</p>
            </div>
            <button
              onClick={() => checkStatus(activeReference)}
              className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry Verification
            </button>
          </div>
        ) : isConfirmed ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4 border-b ii-border pb-5 sm:pb-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 sm:h-12 sm:w-12">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  Payment Confirmed
                </span>
                <h2 className="ii-heading font-display mt-1 text-lg font-bold sm:text-xl">Thank You For Your Partnership!</h2>
              </div>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="ii-surface-subtle ii-border min-w-0 rounded-xl border p-3">
                <span className="ii-text-subtle block">Application Reference:</span>
                <span className="font-mono font-bold ii-text mt-0.5 block break-all">
                  {statusData?.applicationReference || "Registered"}
                </span>
              </div>
              <div className="ii-surface-subtle ii-border min-w-0 rounded-xl border p-3">
                <span className="ii-text-subtle block">Transaction Reference:</span>
                <span className="font-mono font-semibold ii-text mt-0.5 block truncate">
                  {activeReference}
                </span>
              </div>
              {statusData?.amountMinor && (
                <div className="ii-surface-subtle ii-border min-w-0 rounded-xl border p-3">
                  <span className="ii-text-subtle block">Contribution Amount:</span>
                  <span className="font-bold ii-heading mt-0.5 block text-sm">
                    ₦{(statusData.amountMinor / 100).toLocaleString()} {statusData.currency || "NGN"}
                  </span>
                </div>
              )}
              <div className="ii-surface-subtle ii-border min-w-0 rounded-xl border p-3">
                <span className="ii-text-subtle block">Application Status:</span>
                <span className="font-semibold text-emerald-600 mt-0.5 block capitalize">
                  Payment Confirmed &amp; Queued for Committee Review
                </span>
              </div>
            </div>

            <div className="ii-surface-subtle ii-border rounded-2xl border p-4 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold ii-text">
                <ShieldCheck className="h-4 w-4 shrink-0 ii-text-accent" /> Next Steps &amp; Review Workflow
              </div>
              <p className="ii-text-muted leading-relaxed">
                Your partnership proposal has advanced to our review queue. Our committee examines all submissions
                and will reach out via your contact email with onboarding materials and cohort collaboration details.
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <Link
                href="/partner-with-us"
                className="ii-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                Back to Partnership Portal
              </Link>
              <Link
                href="/"
                className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                Return to Home <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : isPending ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4 border-b ii-border pb-5 sm:pb-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/30 sm:h-12 sm:w-12">
                <Clock className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  Pending Settlement
                </span>
                <h2 className="ii-heading font-display mt-1 text-lg font-bold sm:text-xl">Transaction In Progress</h2>
              </div>
            </div>

            <p className="ii-text-muted text-xs leading-relaxed">
              We have recorded your transaction request. If you just completed payment on Paystack, the webhook notification
              may take a few seconds to settle. You can refresh below to check live confirmation.
            </p>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => checkStatus(activeReference)}
                className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Check Payment Status Again
              </button>
            </div>
          </div>
        ) : isFailed ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4 border-b ii-border pb-5 sm:pb-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/30 sm:h-12 sm:w-12">
                <XCircle className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  Payment Not Completed
                </span>
                <h2 className="ii-heading font-display mt-1 text-lg font-bold sm:text-xl">Transaction Cancelled or Failed</h2>
              </div>
            </div>

            <p className="ii-text-muted text-xs leading-relaxed">
              The transaction was not successfully debited. No charges were made to your account. You can re-attempt the contribution
              or reach out to our team if you encountered an issue during checkout.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/partner-with-us"
                className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                Try Again
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="ii-text-muted text-xs">
              Enter your Paystack transaction reference to look up and verify payment status:
            </p>
            <form onSubmit={handleManualSearch} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={referenceInput}
                onChange={e => setReferenceInput(e.target.value)}
                placeholder="PS-PARTNER-..."
                className="ii-input min-w-0 flex-1 rounded-xl border px-3 py-2.5 font-mono text-xs"
              />
              <button
                type="submit"
                className="ii-btn-primary w-full rounded-xl px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                Verify
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
