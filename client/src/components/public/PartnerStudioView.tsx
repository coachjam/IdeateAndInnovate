"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Handshake,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { FormError } from "@/components/programs/forms";

export type PartnershipCohortOption = {
  id: string;
  slug: string;
  title: string;
  editionLabel?: string;
  partnershipEnabled?: boolean;
};

type PartnerStudioViewProps = {
  cohorts?: PartnershipCohortOption[];
  minContributionMinor?: number;
  currency?: string;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function PartnerStudioView({
  cohorts: initialCohorts,
  minContributionMinor = 100000,
  currency = "NGN",
}: PartnerStudioViewProps) {
  const normalizedCurrency = (currency || "NGN").trim().toUpperCase();
  const currencySymbol = normalizedCurrency === "NGN" ? "₦" : `${normalizedCurrency} `;
  const effectiveMinMinor = Math.max(minContributionMinor ?? 100000, 100);
  const minAmountMajor = Math.max(Math.ceil(effectiveMinMinor / 100), 1);

  const [cohorts, setCohorts] = useState<PartnershipCohortOption[]>(
    () => (initialCohorts || []).filter(c => c.partnershipEnabled !== false),
  );
  const [step, setStep] = useState(1);
  const [partnershipType, setPartnershipType] = useState<"partner" | "sponsor" | "affiliate">("partner");
  const [contributionType, setContributionType] = useState<"free" | "monetary" | "in_kind">("free");
  const [cohortId, setCohortId] = useState("");

  const [organisationName, setOrganisationName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [logoAssetId, setLogoAssetId] = useState("");
  const [logoAssetUrl, setLogoAssetUrl] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [socialLinks, setSocialLinks] = useState<Array<{ label: string; url: string }>>([]);

  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [organisationDescription, setOrganisationDescription] = useState("");

  const [proposedAmount, setProposedAmount] = useState(() =>
    String(Math.max(5000, minAmountMajor)),
  );
  const [inKindDescription, setInKindDescription] = useState("");
  const [whyCollaborate, setWhyCollaborate] = useState("");
  const [valueToContribute, setValueToContribute] = useState("");
  const [expectedOutcomes, setExpectedOutcomes] = useState("");
  const [freeJustification, setFreeJustification] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<{
    reference: string;
    authorizationUrl?: string | null;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialCohorts && initialCohorts.length > 0) return;
    let active = true;
    fetch("/api/public/cohorts")
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!active || !data?.ok || !Array.isArray(data.cohorts)) return;
        setCohorts(
          data.cohorts.filter(
            (c: PartnershipCohortOption) => c.partnershipEnabled !== false,
          ),
        );
      })
      .catch(() => {
        // Non-blocking fallback: General Ecosystem Partnership option remains selectable
      });
    return () => {
      active = false;
    };
  }, [initialCohorts]);

  const parsedAmountMajor = useMemo(() => {
    const val = Number(proposedAmount);
    return Number.isFinite(val) ? val : 0;
  }, [proposedAmount]);

  const handleLogoUpload = async (file: File) => {
    setError("");
    setLogoUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/public/partnerships/upload-logo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to upload organisation logo.");
      }
      setLogoAssetId(data.logoAssetId || "");
      setLogoAssetUrl(data.logoAssetUrl || "");
    } catch (err: any) {
      setError(err?.message || "Could not upload organisation logo.");
    } finally {
      setLogoUploading(false);
    }
  };

  const validateStep2 = (): string | null => {
    if (organisationName.trim().length < 2) {
      return "Please enter your official organisation name.";
    }
    if (websiteUrl.trim() && !normalizeExternalUrl(websiteUrl)) {
      return "Please enter a valid official website URL (e.g. https://example.com).";
    }
    if (logoAssetUrl.trim() && !normalizeExternalUrl(logoAssetUrl)) {
      return "Please enter a valid logo URL (e.g. https://...).";
    }
    for (const item of socialLinks) {
      if (item.url.trim() && !normalizeExternalUrl(item.url)) {
        return `Please enter a valid URL for social link "${item.label || "Social"}".`;
      }
    }
    if (contactName.trim().length < 2) {
      return "Please enter the contact person's full name.";
    }
    if (!EMAIL_REGEX.test(contactEmail.trim())) {
      return "Please enter a valid official email address.";
    }
    if (organisationDescription.trim().length < 5) {
      return "Please enter a short description of your organisation.";
    }
    return null;
  };

  const handleContinueToStep3 = () => {
    const step2Error = validateStep2();
    if (step2Error) {
      setError(step2Error);
      return;
    }
    setError("");
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const step2Error = validateStep2();
    if (step2Error) {
      setError(step2Error);
      setStep(2);
      return;
    }

    if (contributionType === "monetary") {
      if (!Number.isFinite(parsedAmountMajor) || parsedAmountMajor < minAmountMajor) {
        setError(
          `Minimum monetary contribution is ${currencySymbol}${minAmountMajor.toLocaleString()}.`,
        );
        return;
      }
    }

    if (contributionType === "in_kind" && inKindDescription.trim().length < 5) {
      setError("Please describe the in-kind or asset resources you are contributing.");
      return;
    }

    if (whyCollaborate.trim().length < 5) {
      setError("Please explain why you would like to collaborate with IDEATE & INNOVATE.");
      return;
    }

    if (contributionType === "free" && freeJustification.trim().length < 5) {
      setError("Please share why a free / advisory partnership track fits your organisation.");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanWebsite = websiteUrl.trim()
        ? normalizeExternalUrl(websiteUrl) || websiteUrl.trim()
        : "";
      const cleanLogoUrl = logoAssetUrl.trim()
        ? normalizeExternalUrl(logoAssetUrl) || logoAssetUrl.trim()
        : undefined;
      const cleanSocialLinks = socialLinks
        .filter(s => s.url.trim())
        .map(s => ({
          label: s.label.trim() || "Social",
          url: normalizeExternalUrl(s.url) || s.url.trim(),
        }));

      const callbackUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/partner-with-us/status`
          : undefined;

      const res = await fetch("/api/public/partnerships/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: cohortId || null,
          partnershipType,
          contributionType,
          organisationName: organisationName.trim(),
          websiteUrl: cleanWebsite,
          socialLinks: cleanSocialLinks,
          logoAssetId: logoAssetId || undefined,
          logoAssetUrl: cleanLogoUrl,
          organisationDescription: organisationDescription.trim(),
          contactName: contactName.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          proposedAmountMinor:
            contributionType === "monetary" ? Math.round(parsedAmountMajor * 100) : undefined,
          inKindDescription:
            contributionType === "in_kind" ? inKindDescription.trim() : undefined,
          proposal: {
            whyCollaborate: whyCollaborate.trim(),
            ...(valueToContribute.trim() ? { valueToContribute: valueToContribute.trim() } : {}),
            ...(expectedOutcomes.trim() ? { expectedOutcomes: expectedOutcomes.trim() } : {}),
            ...(freeJustification.trim() ? { freeJustification: freeJustification.trim() } : {}),
          },
          callbackUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit partnership application.");
      }
      setSuccessData({
        reference: data.applicationReference,
        authorizationUrl: data.authorizationUrl,
      });
      if (data.authorizationUrl && typeof window !== "undefined") {
        window.location.assign(data.authorizationUrl);
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (successData) {
    return (
      <div className="glass mx-auto w-full max-w-lg rounded-3xl p-5 text-center shadow-xl sm:p-8">
        <div className="mb-4 flex justify-center">
          <div className="ii-status-success inline-flex h-14 w-14 items-center justify-center rounded-full border sm:h-16 sm:w-16">
            <CheckCircle2 className="h-7 w-7 sm:h-8 sm:w-8" />
          </div>
        </div>
        <h2 className="ii-heading font-display text-xl font-bold sm:text-2xl">Proposal Received!</h2>
        <p className="ii-text-muted mt-2 text-xs leading-relaxed sm:text-sm">
          Reference Code:{" "}
          <strong className="ii-heading break-all font-mono">{successData.reference}</strong>
        </p>
        <p className="ii-text-muted mt-2 text-xs sm:text-sm">
          {successData.authorizationUrl
            ? "Redirecting you to Paystack secure checkout…"
            : "Your proposal is now pending review by the organizing committee. We will reach out by email soon."}
        </p>
        {successData.authorizationUrl && (
          <div className="mt-6">
            <a
              href={successData.authorizationUrl}
              className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold sm:w-auto sm:px-6 sm:text-sm"
            >
              <span>Proceed to Paystack Checkout</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="glass mx-auto w-full max-w-2xl overflow-hidden rounded-3xl p-4 shadow-xl sm:p-10">
      <div className="ii-border mb-6 flex flex-wrap items-start justify-between gap-3 border-b pb-4 sm:mb-8 sm:items-center">
        <div className="min-w-0 flex-1">
          <span className="ii-text-muted text-[11px] font-semibold uppercase tracking-wider sm:text-xs">
            Step {step} of 3
          </span>
          <h2 className="ii-heading font-display text-lg font-bold leading-snug sm:text-xl">
            {step === 1 && "Choose Partnership Track & Cohort"}
            {step === 2 && "Organisation & Contact Details"}
            {step === 3 && "Contribution Arrangement"}
          </h2>
        </div>
        <div className="flex shrink-0 gap-1.5 pt-1 sm:pt-0">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className={`h-2 rounded-full transition-all sm:h-2.5 ${
                step === i
                  ? "w-8 bg-[var(--ii-accent-ink)] sm:w-10"
                  : step > i
                    ? "w-6 bg-[var(--ii-surface-border)] sm:w-8"
                    : "w-6 bg-[var(--ii-surface-border)] opacity-40 sm:w-8"
              }`}
            />
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="min-w-0 space-y-5 sm:space-y-6">
        {step === 1 && (
          <div className="min-w-0 space-y-5 animate-fadeIn sm:space-y-6">
            <div className="min-w-0">
              <label className="ii-text block text-xs font-medium sm:text-sm">
                Select Partnership Track
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    id: "partner",
                    label: "Partner",
                    icon: Handshake,
                    desc: "Collaborate on programs & ecosystem building",
                  },
                  {
                    id: "sponsor",
                    label: "Sponsor",
                    icon: Sparkles,
                    desc: "Fund cohort resources, prizes & operations",
                  },
                  {
                    id: "affiliate",
                    label: "Affiliate",
                    icon: Building2,
                    desc: "Community alliance & institutional network",
                  },
                ].map(item => {
                  const Icon = item.icon;
                  const active = partnershipType === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setPartnershipType(item.id as any)}
                      className={`flex min-w-0 flex-col items-start rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
                        active
                          ? "ii-surface-subtle border-[var(--ii-accent-ink)] shadow-md ring-2 ring-[var(--ii-accent-ink)]/20"
                          : "ii-border hover:border-[var(--ii-accent-ink)]/50"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 sm:h-6 sm:w-6 ${active ? "ii-text-accent" : "ii-text-muted"}`}
                      />
                      <span className="ii-heading font-display mt-2.5 text-sm font-semibold sm:mt-3 sm:text-base">
                        {item.label}
                      </span>
                      <span className="ii-text-muted mt-1 text-xs leading-relaxed">
                        {item.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0">
              <label className="ii-text block text-xs font-medium sm:text-sm">
                Select Target Cohort (Optional)
              </label>
              <select
                value={cohortId}
                onChange={e => setCohortId(e.target.value)}
                className="ii-input mt-2 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
              >
                <option value="">General Ecosystem Partnership (All Cohorts)</option>
                {cohorts.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                    {c.editionLabel ? ` (${c.editionLabel})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end pt-2 sm:pt-4">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(2);
                }}
                className="ii-btn-primary w-full rounded-xl px-5 py-3 text-center text-xs font-semibold transition sm:w-auto sm:px-6 sm:text-sm"
              >
                Continue to Organisation Details →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="min-w-0 space-y-4 animate-fadeIn">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Official Organisation Name *
                </label>
                <input
                  required
                  type="text"
                  value={organisationName}
                  onChange={e => setOrganisationName(e.target.value)}
                  placeholder="e.g. Aurelith Labs"
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Official Website (Optional)
                </label>
                <input
                  type="text"
                  value={websiteUrl}
                  onChange={e => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
            </div>

            <div className="ii-border ii-surface-subtle min-w-0 rounded-2xl border p-3.5 sm:p-4">
              <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label className="ii-text block text-xs font-medium sm:text-sm">
                    Organisation Logo (Optional)
                  </label>
                  <p className="ii-text-muted mt-0.5 text-xs leading-relaxed">
                    Upload PNG, JPEG, or WebP (max 2MB) or paste a direct image URL.
                  </p>
                </div>
                <div className="shrink-0">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) void handleLogoUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={logoUploading}
                    onClick={() => logoInputRef.current?.click()}
                    className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span>{logoUploading ? "Uploading…" : "Upload Logo"}</span>
                  </button>
                </div>
              </div>
              <div className="mt-3 flex min-w-0 items-center gap-2.5 sm:gap-3">
                {logoAssetUrl && (
                  <img
                    src={logoAssetUrl}
                    alt="Organisation logo preview"
                    className="ii-border h-10 w-10 shrink-0 rounded-xl border bg-white object-contain p-1 sm:h-11 sm:w-11"
                  />
                )}
                <input
                  type="text"
                  value={logoAssetUrl}
                  onChange={e => {
                    setLogoAssetUrl(e.target.value);
                    setLogoAssetId("");
                  }}
                  placeholder="Paste logo URL (https://...)"
                  className="ii-input min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Contact Person Name *
                </label>
                <input
                  required
                  type="text"
                  value={contactName}
                  onChange={e => setContactName(e.target.value)}
                  placeholder="Jane Doe"
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Official Email *
                </label>
                <input
                  required
                  type="email"
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  placeholder="jane@example.com"
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="+234..."
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="ii-text block text-xs font-medium sm:text-sm">
                Organisation Short Description *
              </label>
              <textarea
                required
                rows={3}
                value={organisationDescription}
                onChange={e => setOrganisationDescription(e.target.value)}
                placeholder="Briefly describe your organisation..."
                className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
              />
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Social Links (Optional)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSocialLinks(prev =>
                      prev.length < 5 ? [...prev, { label: "", url: "" }] : prev,
                    )
                  }
                  className="ii-text-accent inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" /> Add Social Link
                </button>
              </div>
              {socialLinks.map((link, idx) => (
                <div
                  key={idx}
                  className="ii-border flex min-w-0 flex-col gap-2 rounded-xl border p-2.5 sm:flex-row sm:items-center sm:border-0 sm:p-0"
                >
                  <input
                    type="text"
                    value={link.label}
                    onChange={e =>
                      setSocialLinks(prev =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="e.g. LinkedIn"
                    className="ii-input w-full min-w-0 rounded-xl border px-3 py-2 text-xs sm:w-40"
                  />
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={link.url}
                      onChange={e =>
                        setSocialLinks(prev =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, url: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="https://linkedin.com/..."
                      className="ii-input min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSocialLinks(prev => prev.filter((_, i) => i !== idx))
                      }
                      className="ii-text-muted shrink-0 p-1.5 hover:text-rose-500"
                      aria-label="Remove social link"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between sm:pt-4">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
                className="ii-btn-secondary w-full rounded-xl px-5 py-3 text-center text-xs font-semibold transition sm:w-auto sm:px-6 sm:text-sm"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={handleContinueToStep3}
                className="ii-btn-primary w-full rounded-xl px-5 py-3 text-center text-xs font-semibold transition sm:w-auto sm:px-6 sm:text-sm"
              >
                Continue to Contribution →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="min-w-0 space-y-5 animate-fadeIn sm:space-y-6">
            <div className="min-w-0">
              <label className="ii-text block text-xs font-medium sm:text-sm">
                Select Contribution Track
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    id: "free",
                    label: "Free Collaboration",
                    desc: "Advisory, mentorship, or community alliance",
                  },
                  {
                    id: "monetary",
                    label: "Monetary Support",
                    desc: `Secure Paystack checkout (${currencySymbol}${minAmountMajor.toLocaleString()}+)`,
                  },
                  {
                    id: "in_kind",
                    label: "In-Kind / Assets",
                    desc: "Venue, equipment, or technical resources",
                  },
                ].map(item => {
                  const active = contributionType === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setContributionType(item.id as any)}
                      className={`flex min-w-0 flex-col items-start rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
                        active
                          ? "ii-surface-subtle border-[var(--ii-accent-ink)] shadow-md ring-2 ring-[var(--ii-accent-ink)]/20"
                          : "ii-border hover:border-[var(--ii-accent-ink)]/50"
                      }`}
                    >
                      <span className="ii-heading font-display text-sm font-semibold sm:text-base">
                        {item.label}
                      </span>
                      <span className="ii-text-muted mt-1 text-xs leading-relaxed">
                        {item.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {contributionType === "monetary" && (
              <div className="ii-border ii-surface-subtle min-w-0 rounded-2xl border p-3.5 sm:p-4">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Proposed Amount ({normalizedCurrency})
                </label>
                <div className="relative mt-2 min-w-0">
                  <span className="ii-text-muted absolute inset-y-0 left-0 flex items-center pl-3.5 text-xs font-semibold sm:pl-4 sm:text-sm">
                    {currencySymbol.trim()}
                  </span>
                  <input
                    type="number"
                    min={minAmountMajor}
                    step="100"
                    value={proposedAmount}
                    onChange={e => setProposedAmount(e.target.value)}
                    className="ii-input w-full min-w-0 max-w-full rounded-xl border py-2.5 pl-9 pr-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:py-3 sm:pl-10 sm:pr-4 sm:text-sm"
                  />
                </div>
                <p className="ii-text-muted mt-1.5 text-xs">
                  Minimum contribution is {currencySymbol}
                  {minAmountMajor.toLocaleString()}. Secured via Paystack.
                </p>
              </div>
            )}

            {contributionType === "in_kind" && (
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  In-Kind Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={inKindDescription}
                  onChange={e => setInKindDescription(e.target.value)}
                  placeholder="Describe venue, equipment, or resources..."
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
            )}

            {contributionType === "free" && (
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Free Collaboration Justification *
                </label>
                <textarea
                  required
                  rows={2}
                  value={freeJustification}
                  onChange={e => setFreeJustification(e.target.value)}
                  placeholder="Why partner via the free or advisory track?"
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
                />
              </div>
            )}

            <div className="min-w-0">
              <label className="ii-text block text-xs font-medium sm:text-sm">
                Why collaborate with Ideate &amp; Innovate? *
              </label>
              <textarea
                required
                rows={3}
                value={whyCollaborate}
                onChange={e => setWhyCollaborate(e.target.value)}
                placeholder="Your collaboration goals and vision..."
                className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:py-3 sm:text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Value to Contribute (Optional)
                </label>
                <textarea
                  rows={2}
                  value={valueToContribute}
                  onChange={e => setValueToContribute(e.target.value)}
                  placeholder="Mentors, speakers, outreach..."
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="ii-text block text-xs font-medium sm:text-sm">
                  Expected Outcomes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={expectedOutcomes}
                  onChange={e => setExpectedOutcomes(e.target.value)}
                  placeholder="Co-branded showcases, impact..."
                  className="ii-input mt-1.5 w-full min-w-0 max-w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ii-focus-outline)] sm:px-4 sm:text-sm"
                />
              </div>
            </div>

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between sm:pt-4">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(2);
                }}
                className="ii-btn-secondary w-full rounded-xl px-5 py-3 text-center text-xs font-semibold transition sm:w-auto sm:px-6 sm:text-sm"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="ii-btn-primary w-full rounded-xl px-5 py-3 text-center text-xs font-semibold transition disabled:opacity-50 sm:w-auto sm:px-8 sm:text-sm"
              >
                {isSubmitting
                  ? "Submitting Proposal..."
                  : contributionType === "monetary"
                    ? "Proceed to Paystack Checkout →"
                    : "Submit Partnership Proposal"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
