"use client";

import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  DEFAULT_COUNTRIES,
} from "@modules/registrations/schemas";
import type {
  PublicCohortRegistrationFormPayload,
  SubmitCohortRegistrationResult,
} from "@modules/registrations/service";
import { formatInCohortTimezone } from "@src/shared/validation/timezone";
import { normalizeExternalUrl } from "@src/shared/validation/url";

export function DynamicRegistrationForm({
  formPayload,
  backHref,
  backLabel = "Back to cohort",
}: {
  formPayload: PublicCohortRegistrationFormPayload;
  backHref?: string;
  backLabel?: string;
}) {
  const { cohort, registration, formVersion, fields } = formPayload;
  const resolvedBackHref =
    backHref ?? (cohort.slug === "1.0" ? "/1.0" : `/cohorts/${cohort.slug}`);

  const [answers, setAnswers] = useState<Record<string, unknown>>(() => {
    const initial: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.fieldType === "checkbox") initial[f.fieldKey] = false;
      else if (f.fieldType === "multiselect") initial[f.fieldKey] = [];
      else initial[f.fieldKey] = "";
    }
    return initial;
  });

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmitCohortRegistrationResult | null>(
    null,
  );
  const [copiedRef, setCopiedRef] = useState(false);

  const setFieldValue = (key: string, value: unknown) => {
    setAnswers(prev => ({ ...prev, [key]: value }));
  };

  const toggleMultiOption = (key: string, option: string) => {
    setAnswers(prev => {
      const current = Array.isArray(prev[key]) ? (prev[key] as string[]) : [];
      const exists = current.includes(option);
      return {
        ...prev,
        [key]: exists ? current.filter(x => x !== option) : [...current, option],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!consentAccepted) {
      setError(
        "Please acknowledge the Privacy Policy and Terms of Participation before registering.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/cohorts/${encodeURIComponent(cohort.slug)}/register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            answers,
            consentAccepted: true,
            consentVersion: registration.consentVersion,
            source: "web",
          }),
        },
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(
          data?.error ||
            "Could not complete your registration. Please check your details.",
        );
      }
      setSubmitted(data.registration);
    } catch (err: any) {
      setError(
        err?.message || "Something went wrong while submitting your registration.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyReference = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="mx-auto max-w-3xl py-6 sm:py-12">
      <Link
        href={resolvedBackHref}
        className="ii-text-subtle inline-flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)] sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <div className="mt-4 sm:mt-5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em]">
          {cohort.editionLabel && (
            <span className="ii-status-info rounded-md border px-2.5 py-1">
              {cohort.editionLabel}
            </span>
          )}
          <span className="ii-surface-subtle ii-border ii-text-subtle rounded-md border px-2.5 py-1">
            {registration.mode === "manual"
              ? "Application Review"
              : "Instant Confirmation"}
          </span>
          <span className="ii-text-subtle">Form v{formVersion.versionNumber}</span>
        </div>

        <h1 className="ii-heading font-display mt-3 text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {cohort.title}
        </h1>
        {cohort.theme && (
          <p className="ii-text-accent mt-2 text-xs font-medium sm:text-sm">{cohort.theme}</p>
        )}

        <div className="ii-text-muted mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
          {cohort.startsAt && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formatInCohortTimezone(cohort.startsAt, cohort.timezone)}</span>
            </div>
          )}
          {cohort.deliveryMode && (
            <div className="flex items-center gap-1.5">
              <Globe className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {cohort.deliveryMode} · {cohort.timezone}
              </span>
            </div>
          )}
        </div>
      </div>

      {submitted ? (
        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="ii-surface-subtle ii-border grid h-12 w-12 shrink-0 place-items-center rounded-2xl border">
              {submitted.status === "accepted" ? (
                <CheckCircle2
                  className="h-6 w-6 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
              ) : (
                <Clock className="ii-text-accent h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
                {submitted.status === "accepted"
                  ? "Registration Confirmed"
                  : "Registration Submitted"}
              </div>
              <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
                {submitted.status === "accepted"
                  ? `You're in for ${submitted.cohortTitle}`
                  : `Your registration is under review`}
              </h2>
              <p className="ii-text-muted mt-2 text-sm leading-6">
                {submitted.status === "accepted"
                  ? "Your spot has been confirmed and an onboarding confirmation email has been queued for your inbox."
                  : "Thank you for applying. Our cohort review team will inspect your registration and email you once a decision is made."}
              </p>
            </div>
          </div>

          <div className="ii-surface-subtle ii-border mt-6 grid gap-4 rounded-2xl border p-5 sm:grid-cols-2">
            <div>
              <div className="ii-text-subtle text-[11px] uppercase tracking-wider">
                Registration Reference
              </div>
              <div className="mt-1 flex items-center gap-2">
                <code className="ii-heading font-mono text-base font-semibold tracking-wider">
                  {submitted.registrationReference}
                </code>
                <button
                  type="button"
                  onClick={() => copyReference(submitted.registrationReference)}
                  className="ii-text-muted rounded-lg p-1.5 hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"
                  title="Copy registration reference"
                  aria-label="Copy registration reference"
                >
                  {copiedRef ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <div className="ii-text-subtle text-[11px] uppercase tracking-wider">
                Registration Status
              </div>
              <div className="mt-1.5">
                <span
                  className={`inline-block rounded-md border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${
                    submitted.status === "accepted"
                      ? "ii-status-success"
                      : "ii-status-info"
                  }`}
                >
                  {submitted.status === "accepted" ? "Accepted" : "Pending Review"}
                </span>
              </div>
            </div>
          </div>

          {submitted.status === "accepted" &&
            (() => {
              const groupHref = normalizeExternalUrl(submitted.officialGroupLink);
              const channelHref = normalizeExternalUrl(submitted.officialChannelLink);
              if (!groupHref && !channelHref) return null;
              return (
                <div className="ii-border mt-6 rounded-2xl border p-5">
                  <div className="ii-heading font-display text-sm font-semibold">
                    Official Cohort Channels
                  </div>
                  <p className="ii-text-muted mt-1 text-xs leading-5">
                    Join the official cohort spaces below so you do not miss live session links or announcements.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {groupHref && (
                      <a
                        href={groupHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                      >
                        <span>Join Official Group</span>
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                    {channelHref && (
                      <a
                        href={channelHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                      >
                        <span>Official Cohort Channel</span>
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={resolvedBackHref}
              className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to cohort page</span>
            </Link>
          </div>
        </section>
      ) : !registration.isOpen ? (
        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Registration Unavailable
          </div>
          <h2 className="ii-heading font-display mt-2 text-2xl font-semibold">
            Registration is currently closed
          </h2>
          <p className="ii-text-muted mt-2 text-sm leading-6">
            {registration.closedReason ||
              "Registration is not currently open for this cohort."}
          </p>
          <div className="mt-5">
            <Link
              href={resolvedBackHref}
              className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>View cohort details</span>
            </Link>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="glass mt-6 space-y-5 overflow-hidden rounded-3xl p-4 sm:mt-8 sm:space-y-6 sm:p-8">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            {fields.map(field => {
              const value = answers[field.fieldKey];
              const inputId = `field-${field.fieldKey}`;

              if (field.fieldType === "checkbox") {
                return (
                  <div
                    key={field.id}
                    className="ii-surface-subtle ii-border rounded-2xl border p-4"
                  >
                    <label
                      htmlFor={inputId}
                      className="ii-text flex cursor-pointer items-start gap-3 text-sm font-medium"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={Boolean(value)}
                        onChange={e =>
                          setFieldValue(field.fieldKey, e.target.checked)
                        }
                        required={field.isRequired}
                        className="mt-0.5 h-5 w-5 shrink-0 accent-[#051E6A] dark:accent-[#CEDAFF]"
                      />
                      <span>
                        {field.label}
                        {field.isRequired && (
                          <span className="ii-text-accent"> *</span>
                        )}
                      </span>
                    </label>
                    {field.helpText && (
                      <p className="ii-text-subtle mt-1.5 pl-8 text-xs">
                        {field.helpText}
                      </p>
                    )}
                  </div>
                );
              }

              if (field.fieldType === "multiselect") {
                const selected = Array.isArray(value)
                  ? (value as string[])
                  : [];
                return (
                  <div key={field.id} className="space-y-2">
                    <div className="ii-text-muted text-sm font-medium">
                      {field.label}
                      {field.isRequired && (
                        <span className="ii-text-accent"> *</span>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {field.options.map(option => {
                        const checked = selected.includes(option);
                        return (
                          <label
                            key={option}
                            className={`ii-border flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                              checked
                                ? "ii-surface-subtle border-[var(--ii-accent-ink)]"
                                : "hover:bg-[var(--ii-surface-subtle)]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleMultiOption(field.fieldKey, option)
                              }
                              className="h-4 w-4 accent-[#051E6A] dark:accent-[#CEDAFF]"
                            />
                            <span className="ii-text">{option}</span>
                          </label>
                        );
                      })}
                    </div>
                    {field.helpText && (
                      <p className="ii-text-subtle text-xs">{field.helpText}</p>
                    )}
                  </div>
                );
              }

              if (field.fieldType === "select" || field.fieldType === "country") {
                const options =
                  field.options.length > 0
                    ? field.options
                    : field.fieldType === "country"
                      ? [...DEFAULT_COUNTRIES]
                      : [];

                if (field.fieldType === "country" && options.length === 0) {
                  return (
                    <label key={field.id} htmlFor={inputId} className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
                      {field.label}
                      {field.isRequired && <span className="ii-text-accent"> *</span>}
                      <input
                        id={inputId}
                        type="text"
                        required={field.isRequired}
                        value={typeof value === "string" ? value : ""}
                        placeholder={field.placeholder || "Country / City"}
                        onChange={e => setFieldValue(field.fieldKey, e.target.value)}
                        className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
                      />
                      {field.helpText && (
                        <span className="ii-text-subtle mt-1.5 block text-xs font-normal">
                          {field.helpText}
                        </span>
                      )}
                    </label>
                  );
                }

                return (
                  <label key={field.id} htmlFor={inputId} className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
                    {field.label}
                    {field.isRequired && <span className="ii-text-accent"> *</span>}
                    <select
                      id={inputId}
                      required={field.isRequired}
                      value={typeof value === "string" ? value : ""}
                      onChange={e => setFieldValue(field.fieldKey, e.target.value)}
                      className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
                    >
                      <option value="">
                        {field.placeholder || `Select ${field.label}`}
                      </option>
                      {options.map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {field.helpText && (
                      <span className="ii-text-subtle mt-1.5 block text-xs font-normal">
                        {field.helpText}
                      </span>
                    )}
                  </label>
                );
              }

              if (field.fieldType === "textarea") {
                return (
                  <label key={field.id} htmlFor={inputId} className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
                    {field.label}
                    {field.isRequired && <span className="ii-text-accent"> *</span>}
                    <textarea
                      id={inputId}
                      rows={4}
                      required={field.isRequired}
                      minLength={field.validationRules?.minLength}
                      maxLength={field.validationRules?.maxLength}
                      placeholder={field.placeholder}
                      value={typeof value === "string" ? value : ""}
                      onChange={e => setFieldValue(field.fieldKey, e.target.value)}
                      className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
                    />
                    {field.helpText && (
                      <span className="ii-text-subtle mt-1.5 block text-xs font-normal">
                        {field.helpText}
                      </span>
                    )}
                  </label>
                );
              }

              const inputType =
                field.fieldType === "email"
                  ? "email"
                  : field.fieldType === "phone"
                    ? "tel"
                    : field.fieldType === "url"
                      ? "url"
                      : "text";

              return (
                <label key={field.id} htmlFor={inputId} className="ii-text-muted block min-w-0 text-xs font-medium sm:text-sm">
                  {field.label}
                  {field.isRequired && <span className="ii-text-accent"> *</span>}
                  <input
                    id={inputId}
                    type={inputType}
                    required={field.isRequired}
                    minLength={field.validationRules?.minLength}
                    maxLength={field.validationRules?.maxLength}
                    placeholder={field.placeholder}
                    value={typeof value === "string" ? value : ""}
                    onChange={e => setFieldValue(field.fieldKey, e.target.value)}
                    className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:mt-2 sm:px-4 sm:py-3 sm:text-sm"
                  />
                  {field.helpText && (
                    <span className="ii-text-subtle mt-1.5 block text-xs font-normal">
                      {field.helpText}
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          <div className="ii-surface-subtle ii-border rounded-2xl border p-4">
            <label className="ii-text flex cursor-pointer items-start gap-3 text-xs leading-6">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={e => setConsentAccepted(e.target.checked)}
                required
                className="mt-1 h-4 w-4 shrink-0 accent-[#051E6A] dark:accent-[#CEDAFF]"
              />
              <span>
                I understand that no participant login account is created, and I accept the{" "}
                <Link href="/legal/privacy" className="ii-text-accent underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/legal/terms" className="ii-text-accent underline">
                  Terms of Participation
                </Link>{" "}
                for receiving cohort communications and verification records (consent v
                {registration.consentVersion}).
              </span>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="ii-status-danger rounded-xl border px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="ii-text-subtle flex items-center gap-2 text-xs">
              <ShieldCheck className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Instant reference issued upon submission</span>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="ii-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Submitting…</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{registration.ctaLabel || "Submit Registration"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
