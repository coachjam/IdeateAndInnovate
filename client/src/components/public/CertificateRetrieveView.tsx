"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { PublicCertificateRetrieveDTO } from "@src/shared/db/schema/iiPhase6";

type VerificationCohortOption = {
  id: string;
  slug: string;
  title: string;
  editionLabel: string;
};

export function CertificateRetrieveView({
  scopedCohort,
  cohorts = [],
  backHref = "/cohorts",
  backLabel = "All cohorts",
}: {
  scopedCohort?: {
    slug: string;
    title: string;
    editionLabel: string;
  } | null;
  cohorts?: VerificationCohortOption[];
  backHref?: string;
  backLabel?: string;
}) {
  const [fullName, setFullName] = useState("");
  const [certificateId, setCertificateId] = useState("");
  const [cohortSlug, setCohortSlug] = useState(scopedCohort?.slug ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [matched, setMatched] = useState<PublicCertificateRetrieveDTO | null>(
    null,
  );
  const [showPreview, setShowPreview] = useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setMatched(null);

    if (!fullName.trim() || !certificateId.trim()) {
      setErrorMessage(
        "Enter both your full name and unique certificate ID to retrieve your certificate.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/certificates/retrieve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          certificateId: certificateId.trim(),
          ...(cohortSlug ? { cohortSlug } : {}),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok || !json.certificate) {
        setErrorMessage(
          json?.error ||
            "We could not match a valid certificate with those details.",
        );
        return;
      }
      setMatched(json.certificate);
      setShowPreview(true);
    } catch {
      setErrorMessage(
        "Unable to complete retrieval right now. Please try again in a moment.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-6 sm:py-12">
      <Link
        href={backHref}
        className="ii-text-subtle inline-flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)] sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <div className="mt-5 max-w-2xl sm:mt-6">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.2em] sm:text-xs">
          {scopedCohort
            ? `${scopedCohort.editionLabel} · Certificate Portal`
            : "Official Credential Retrieval"}
        </div>
        <h1 className="ii-heading font-display mt-2 text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {scopedCohort
            ? `Retrieve your ${scopedCohort.title} certificate`
            : "Retrieve your I&I certificate"}
        </h1>
        <p className="ii-text-muted mt-2.5 text-xs leading-6 sm:mt-3 sm:text-sm">
          Enter the full name printed on your cohort record together with your unique
          Certificate ID from your issuance email. Name-only search is disabled to
          protect participant records.
        </p>
      </div>

      <div className="mt-6 grid gap-6 sm:mt-8 sm:gap-8 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <form onSubmit={handleSubmit} className="glass min-w-0 space-y-4 rounded-3xl p-4 sm:space-y-5 sm:p-6">
          {!scopedCohort && cohorts.length > 0 && (
            <label className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
              Cohort (optional)
              <select
                value={cohortSlug}
                onChange={e => setCohortSlug(e.target.value)}
                className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
              >
                <option value="">All released cohorts</option>
                {cohorts.map(c => (
                  <option key={c.id} value={c.slug}>
                    {c.title} ({c.editionLabel})
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
            Full Name <span className="ii-text-accent">*</span>
            <input
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder="e.g. Adaobi Okafor"
              className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
            />
          </label>

          <label className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
            Unique Certificate ID <span className="ii-text-accent">*</span>
            <input
              type="text"
              required
              value={certificateId}
              onChange={e => setCertificateId(e.target.value.toUpperCase())}
              placeholder="e.g. II-1.0-4A9B2C1D"
              className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 font-mono text-xs uppercase tracking-wider sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
            />
          </label>

          {errorMessage && (
            <div
              role="alert"
              className="ii-status-danger flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-5"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold transition disabled:opacity-50 sm:text-sm"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{submitting ? "Verifying details…" : "Find & Retrieve Certificate"}</span>
          </button>

          <div className="ii-border border-t pt-4 text-xs">
            <span className="ii-text-subtle">Checking someone else&apos;s credential? </span>
            <Link
              href="/verify-certificate"
              className="ii-text-accent inline-flex items-center gap-1 font-medium hover:underline"
            >
              <span>Public verification portal</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </form>

        <div className="glass min-w-0 rounded-3xl p-4 sm:p-8">
          {matched ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="ii-status-success inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Official Credential Verified</span>
                  </div>
                  <h2 className="ii-heading font-display mt-3 text-2xl font-semibold">
                    {matched.holderName}
                  </h2>
                  <p className="ii-text-muted mt-1 text-sm">
                    {matched.cohortTitle}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowPreview(v => !v)}
                    className="ii-btn-secondary inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
                  >
                    <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{showPreview ? "Hide Preview" : "Preview"}</span>
                  </button>
                  <a
                    href={matched.downloadUrl}
                    download
                    className="ii-btn-primary inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Download Certificate</span>
                  </a>
                </div>
              </div>

              <dl className="ii-surface-subtle ii-border grid gap-4 rounded-2xl border p-4 sm:grid-cols-2">
                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Certificate ID
                  </dt>
                  <dd className="ii-text mt-1 font-mono text-sm font-medium">
                    {matched.certificateId}
                  </dd>
                </div>
                <div>
                  <dt className="ii-text-subtle text-xs uppercase tracking-wider">
                    Date Issued
                  </dt>
                  <dd className="ii-text mt-1 text-sm font-medium tabular-nums">
                    {new Date(matched.issuedAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </dd>
                </div>
              </dl>

              {showPreview && (
                <div className="ii-border overflow-hidden rounded-2xl border bg-[#020C32]">
                  <img
                    src={`${matched.downloadUrl}&preview=1`}
                    alt={`Certificate preview for ${matched.holderName}`}
                    className="block aspect-video w-full object-contain"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
              <ShieldCheck
                className="ii-text-accent h-10 w-10 opacity-80"
                aria-hidden="true"
              />
              <h2 className="ii-heading font-display mt-4 text-lg font-semibold">
                Your credential preview appears here
              </h2>
              <p className="ii-text-muted mt-2 max-w-md text-sm leading-6">
                Once your full name and certificate ID match a released credential,
                you can inspect the rendered certificate and download an official copy.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
