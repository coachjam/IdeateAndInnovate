"use client";

import { useState } from "react";
import { Building2, CheckCircle2, DollarSign, Handshake, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { FormError } from "@/components/programs/forms";

export default function PartnerStudioView() {
  const [step, setStep] = useState(1);
  const [partnershipType, setPartnershipType] = useState<"partner" | "sponsor" | "affiliate">("partner");
  const [contributionType, setContributionType] = useState<"free" | "monetary" | "in_kind">("free");
  const [cohortId, setCohortId] = useState("");
  const [organisationName, setOrganisationName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [organisationDescription, setOrganisationDescription] = useState("");
  const [proposedAmount, setProposedAmount] = useState("5000"); // NGN
  const [inKindDescription, setInKindDescription] = useState("");
  const [whyCollaborate, setWhyCollaborate] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<{ reference: string; authorizationUrl?: string | null } | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/public/partnerships/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: cohortId || null,
          partnershipType,
          contributionType,
          organisationName,
          websiteUrl,
          organisationDescription,
          contactName,
          contactEmail,
          contactPhone,
          proposedAmountMinor: contributionType === "monetary" ? Number(proposedAmount) * 100 : undefined,
          inKindDescription: contributionType === "in_kind" ? inKindDescription : undefined,
          proposal: { whyCollaborate },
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
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (successData) {
    return (
      <div className="glass mx-auto max-w-lg rounded-3xl p-8 text-center shadow-xl">
        <div className="mb-4 flex justify-center">
          <div className="ii-status-success inline-flex h-16 w-16 items-center justify-center rounded-full border">
            <CheckCircle2 className="h-8 w-8" />
          </div>
        </div>
        <h2 className="ii-heading font-display text-2xl font-bold">Proposal Received!</h2>
        <p className="ii-text-muted mt-2 text-sm leading-relaxed">
          Reference Code: <strong className="ii-heading font-mono">{successData.reference}</strong>
        </p>
        <p className="ii-text-muted mt-2 text-sm">
          {successData.authorizationUrl
            ? "Redirecting to Paystack secure checkout..."
            : "Your proposal is now pending review by the organizing committee. We will reach out by email soon."}
        </p>
      </div>
    );
  }

  return (
    <div className="glass mx-auto max-w-2xl rounded-3xl p-6 sm:p-10 shadow-xl">
      <div className="mb-8 flex items-center justify-between border-b pb-4">
        <div>
          <span className="ii-text-muted text-xs font-semibold uppercase tracking-wider">Step {step} of 3</span>
          <h2 className="ii-heading font-display text-xl font-bold">
            {step === 1 && "Choose Partnership Track & Cohort"}
            {step === 2 && "Organisation & Contact Details"}
            {step === 3 && "Contribution Arrangement"}
          </h2>
        </div>
        <div className="flex gap-1.5">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className={`h-2.5 w-8 rounded-full transition-all ${
                step === i ? "bg-[var(--ii-primary)] w-10" : step > i ? "bg-[var(--ii-border)]" : "bg-[var(--ii-border)] opacity-40"
              }`}
            />
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {step === 1 && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <label className="ii-text block text-sm font-medium">Select Partnership Track</label>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  { id: "partner", label: "Partner", icon: Handshake, desc: "Collaborate on programs & ecosystem building" },
                  { id: "sponsor", label: "Sponsor", icon: Sparkles, desc: "Fund cohort resources, prizes & operations" },
                  { id: "affiliate", label: "Affiliate", icon: Building2, desc: "Community alliance & institutional network" },
                ].map(item => {
                  const Icon = item.icon;
                  const active = partnershipType === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setPartnershipType(item.id as any)}
                      className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                        active
                          ? "border-[var(--ii-primary)] bg-[var(--ii-card-bg)] shadow-md ring-2 ring-[var(--ii-primary)]/20"
                          : "ii-border hover:border-[var(--ii-primary)]/50"
                      }`}
                    >
                      <Icon className={`h-6 w-6 ${active ? "text-[var(--ii-primary)]" : "ii-text-muted"}`} />
                      <span className="ii-heading font-display mt-3 font-semibold">{item.label}</span>
                      <span className="ii-text-muted mt-1 text-xs leading-relaxed">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="ii-text block text-sm font-medium">Select Target Cohort (Optional)</label>
              <select
                value={cohortId}
                onChange={e => setCohortId(e.target.value)}
                className="ii-input mt-2 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
              >
                <option value="">General Ecosystem Partnership (All Cohorts)</option>
                <option value="cohort-1.0">Ideate &amp; Innovate 1.0</option>
              </select>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="ii-btn-primary rounded-xl px-6 py-3 text-sm font-semibold transition"
              >
                Continue to Organisation Details →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="ii-text block text-sm font-medium">Official Organisation Name *</label>
                <input
                  required
                  type="text"
                  value={organisationName}
                  onChange={e => setOrganisationName(e.target.value)}
                  placeholder="e.g. Aurelith Labs"
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
              <div>
                <label className="ii-text block text-sm font-medium">Official Website (Optional)</label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={e => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="ii-text block text-sm font-medium">Contact Person Name *</label>
                <input
                  required
                  type="text"
                  value={contactName}
                  onChange={e => setContactName(e.target.value)}
                  placeholder="Jane Doe"
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
              <div>
                <label className="ii-text block text-sm font-medium">Official Email *</label>
                <input
                  required
                  type="email"
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  placeholder="jane@example.com"
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
              <div>
                <label className="ii-text block text-sm font-medium">Phone / WhatsApp</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="+234..."
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="ii-text block text-sm font-medium">Organisation Short Description *</label>
              <textarea
                required
                rows={3}
                value={organisationDescription}
                onChange={e => setOrganisationDescription(e.target.value)}
                placeholder="Briefly describe your organisation and mission..."
                className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
              />
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="ii-btn-secondary rounded-xl px-6 py-3 text-sm font-semibold transition"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="ii-btn-primary rounded-xl px-6 py-3 text-sm font-semibold transition"
              >
                Continue to Contribution Arrangement →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <label className="ii-text block text-sm font-medium">Select Contribution Track</label>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  { id: "free", label: "Free Collaboration", desc: "Advisory, mentorship, or community alliance" },
                  { id: "monetary", label: "Monetary Support", desc: "Secure Paystack checkout (₦1,000+)" },
                  { id: "in_kind", label: "In-Kind / Assets", desc: "Venue, equipment, or technical resources" },
                ].map(item => {
                  const active = contributionType === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setContributionType(item.id as any)}
                      className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                        active
                          ? "border-[var(--ii-primary)] bg-[var(--ii-card-bg)] shadow-md ring-2 ring-[var(--ii-primary)]/20"
                          : "ii-border hover:border-[var(--ii-primary)]/50"
                      }`}
                    >
                      <span className="ii-heading font-display font-semibold">{item.label}</span>
                      <span className="ii-text-muted mt-1 text-xs leading-relaxed">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {contributionType === "monetary" && (
              <div className="rounded-2xl border bg-[var(--ii-card-bg)] p-4">
                <label className="ii-text block text-sm font-medium">Proposed Amount (NGN)</label>
                <div className="relative mt-2">
                  <span className="ii-text-muted absolute inset-y-0 left-0 flex items-center pl-4 font-semibold">₦</span>
                  <input
                    type="number"
                    min="1000"
                    step="500"
                    value={proposedAmount}
                    onChange={e => setProposedAmount(e.target.value)}
                    className="ii-input w-full rounded-xl border pl-8 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                  />
                </div>
                <p className="ii-text-muted mt-1.5 text-xs">Minimum contribution is ₦1,000. Secured via Paystack.</p>
              </div>
            )}

            {contributionType === "in_kind" && (
              <div>
                <label className="ii-text block text-sm font-medium">In-Kind Description *</label>
                <textarea
                  required
                  rows={3}
                  value={inKindDescription}
                  onChange={e => setInKindDescription(e.target.value)}
                  placeholder="Describe the venue, equipment, or technical resources you are providing..."
                  className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
                />
              </div>
            )}

            <div>
              <label className="ii-text block text-sm font-medium">Why collaborate with Ideate &amp; Innovate? *</label>
              <textarea
                required
                rows={3}
                value={whyCollaborate}
                onChange={e => setWhyCollaborate(e.target.value)}
                placeholder="Share your goals and vision for this collaboration..."
                className="ii-input mt-1.5 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ii-primary)]"
              />
            </div>

            <FormError message={error} />

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="ii-btn-secondary rounded-xl px-6 py-3 text-sm font-semibold transition"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="ii-btn-primary rounded-xl px-8 py-3 text-sm font-semibold transition disabled:opacity-50"
              >
                {isSubmitting ? "Submitting Proposal..." : contributionType === "monetary" ? "Proceed to Paystack Checkout →" : "Submit Partnership Proposal"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
