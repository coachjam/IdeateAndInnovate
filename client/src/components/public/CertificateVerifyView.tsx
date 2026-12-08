"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { PublicCertificateVerificationDTO } from "@src/shared/db/schema/iiPhase6";

type VerificationCohortOption = {
  id: string;
  slug: string;
  title: string;
  editionLabel: string;
};

export function CertificateVerifyView({
  cohorts,
}: {
  cohorts: VerificationCohortOption[];
}) {
  const [mode, setMode] = useState<"cohort_suffix" | "full_id">("cohort_suffix");
  const [selectedCohort, setSelectedCohort] = useState(
    cohorts[0]?.slug ?? "",
  );
  const [suffix, setSuffix] = useState("");
  const [fullId, setFullId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [searched, setSearched] = useState(false);
  const [result, setResult] = useState<PublicCertificateVerificationDTO | null>(
    null,
  );

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSearched(false);
    setResult(null);

    if (mode === "cohort_suffix") {
      const cleanSuffix = suffix.trim().replace(/[^A-Za-z0-9.-]/g, "");
      if (!selectedCohort) {
        setErrorMessage("Select a cohort to verify against.");
        return;
      }
      if (cleanSuffix.length < 6) {
        setErrorMessage(
          "Enter at least the last 6 characters of the Certificate ID.",
        );
        return;
      }
    } else if (fullId.trim().length < 6) {
      setErrorMessage("Enter a valid full Certificate ID.");
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        mode === "cohort_suffix"
          ? {
              mode: "cohort_suffix",
              cohortSlugOrId: selectedCohort,
              suffix: suffix.trim(),
            }
          : {
              mode: "full_id",
              certificateId: fullId.trim(),
            };

      const res = await fetch("/api/public/certificates/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMessage(
          json?.error || "Unable to verify certificate right now.",
        );
        return;
      }
      setSearched(true);
      setResult(json.found ? json.certificate : null);
    } catch {
      setErrorMessage("Network error while checking credential status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-8 sm:py-12">
      <Link
        href="/cohorts"
        className="ii-text-subtle inline-flex items-center gap-2 text-sm transition hover:text-[var(--ii-ink)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>All cohorts</span>
      </Link>

      <div className="mt-6 max-w-2xl">
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.2em]">
          Aurelith · Public Credential Verification
        </div>
        <h1 className="ii-heading font-display mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          Verify an IDEATE &amp; INNOVATE Certificate
        </h1>
        <p className="ii-text-muted mt-3 text-sm leading-6">
          Confirm the authenticity and live status of any IDEATE &amp; INNOVATE
          credential issued by Aurelith using either the Cohort and last 6+ characters
          or the full Certificate ID.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,440px)_1fr] lg:items-start">
        <form onSubmit={handleVerify} className="glass rounded-3xl p-6 space-y-5">
          <div className="ii-surface-subtle ii-border grid grid-cols-2 gap-1 rounded-xl border p-1">
            <button
              type="button"
              onClick={() => {
                setMode("cohort_suffix");
                setErrorMessage("");
              }}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${
                mode === "cohort_suffix" ? "ii-btn-primary" : "ii-text-muted"
              }`}
            >
              Cohort + Suffix
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("full_id");
                setErrorMessage("");
              }}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${
                mode === "full_id" ? "ii-btn-primary" : "ii-text-muted"
              }`}
            >
              Full Certificate ID
            </button>
          </div>

          {mode === "cohort_suffix" ? (
            <>
              <label className="ii-text-muted block text-sm font-medium">
                Cohort <span className="ii-text-accent">*</span>
                <select
                  value={selectedCohort}
                  onChange={e => setSelectedCohort(e.target.value)}
                  className="ii-input mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  required
                >
                  {cohorts.length === 0 && (
                    <option value="">No published cohorts available</option>
                  )}
                  {cohorts.map(c => (
                    <option key={c.id} value={c.slug}>
                      {c.title} ({c.editionLabel})
                    </option>
                  ))}
                </select>
              </label>

              <label className="ii-text-muted block text-sm font-medium">
                Last 6+ Characters of Certificate ID{" "}
                <span className="ii-text-accent">*</span>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={suffix}
                  onChange={e => setSuffix(e.target.value.toUpperCase())}
                  placeholder="e.g. 2C1D0E"
                  className="ii-input mt-2 w-full rounded-xl px-4 py-3 font-mono text-sm uppercase tracking-wider"
                />
                <span className="ii-text-subtle mt-1.5 block text-xs font-normal">
                  Minimum 6 characters required for unambiguous cohort lookup.
                </span>
              </label>
            </>
          ) : (
            <label className="ii-text-muted block text-sm font-medium">
              Full Certificate ID <span className="ii-text-accent">*</span>
              <input
                type="text"
                required
                minLength={6}
                value={fullId}
                onChange={e => setFullId(e.target.value.toUpperCase())}
                placeholder="e.g. II-1.0-4A9B2C1D0E"
                className="ii-input mt-2 w-full rounded-xl px-4 py-3 font-mono text-sm uppercase tracking-wider"
              />
            </label>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="ii-status-danger rounded-xl border px-4 py-3 text-xs leading-5"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 text-sm font-semibold transition disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{submitting ? "Checking registry…" : "Verify Certificate"}</span>
          </button>

          <div className="ii-border border-t pt-4 text-xs">
            <span className="ii-text-subtle">Are you the certificate holder? </span>
            <Link
              href="/get-certificate"
              className="ii-text-accent inline-flex items-center gap-1 font-medium hover:underline"
            >
              <span>Download your copy</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </form>

        <div className="glass rounded-3xl p-6 sm:p-8">
          {searched && result ? (
            <div className="space-y-6">
              {result.status === "issued" && (
                <div className="ii-status-success flex items-center gap-3 rounded-2xl border p-4">
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold">
                      Valid Official Credential
                    </div>
                    <div className="text-xs opacity-90">
                      This certificate is active and verified in the IDEATE &amp;
                      INNOVATE registry.
                    </div>
                  </div>
                </div>
              )}

              {result.status === "revoked" && (
                <div className="ii-status-danger flex items-center gap-3 rounded-2xl border p-4">
                  <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold">
                      Certificate Revoked
                    </div>
                    <div className="text-xs opacity-90">
                      This credential is no longer valid
                      {result.revokedAt
                        ? ` as of ${new Date(result.revokedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`
                        : ""}
                      .
                    </div>
                  </div>
                </div>
              )}

              {result.status === "superseded" && (
                <div className="ii-status-info flex items-center gap-3 rounded-2xl border p-4">
                  <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold">
                      Certificate Superseded
                    </div>
                    <div className="text-xs opacity-90">
                      This credential was replaced by an updated issuance. Ask the
                      holder for their latest Certificate ID.
                    </div>
                  </div>
                </div>
              )}

              <dl className="ii-surface-subtle ii-border grid gap-5 rounded-2xl border p-5 sm:grid-cols-2">
                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Holder Full Name
                  </dt>
                  <dd className="ii-heading font-display mt-1 text-lg font-semibold">
                    {result.holderName}
                  </dd>
                </div>

                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Certificate ID
                  </dt>
                  <dd className="ii-text mt-1 font-mono text-sm font-semibold">
                    {result.certificateId}
                  </dd>
                </div>

                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Cohort
                  </dt>
                  <dd className="ii-text mt-1 text-sm font-medium">
                    {result.cohortTitle} · {result.cohortEdition}
                  </dd>
                </div>

                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Issued Date
                  </dt>
                  <dd className="ii-text mt-1 text-sm font-medium tabular-nums">
                    {new Date(result.issuedAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </dd>
                </div>
              </dl>
            </div>
          ) : searched && !result ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
              <AlertTriangle
                className="ii-text-accent h-9 w-9"
                aria-hidden="true"
              />
              <h2 className="ii-heading font-display mt-4 text-lg font-semibold">
                No matching certificate found
              </h2>
              <p className="ii-text-muted mt-2 max-w-md text-sm leading-6">
                Check that the cohort and Certificate ID characters are exact. If using
                Cohort + Suffix, provide at least 6 trailing characters (or the full ID
                if a short suffix is ambiguous).
              </p>
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
              <ShieldCheck
                className="ii-text-accent h-10 w-10 opacity-80"
                aria-hidden="true"
              />
              <h2 className="ii-heading font-display mt-4 text-lg font-semibold">
                Verification status appears here
              </h2>
              <p className="ii-text-muted mt-2 max-w-md text-sm leading-6">
                Public verification confirms only the holder&apos;s name, cohort, issue
                date, and active credential status without exposing private contact or
                attendance details.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
