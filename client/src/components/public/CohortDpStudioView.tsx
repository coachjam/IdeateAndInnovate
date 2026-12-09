"use client";

import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Share2,
  Sparkles,
  Upload,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { GetDpPublicState } from "@modules/media/service";

export function CohortDpStudioView({
  initialState,
  backHref,
  backLabel = "Back to cohort",
}: {
  initialState: GetDpPublicState;
  backHref: string;
  backLabel?: string;
}) {
  const [state] = useState<GetDpPublicState>(initialState);
  const [displayName, setDisplayName] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [verificationRef, setVerificationRef] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [shareText, setShareText] = useState("");
  const [copiedShare, setCopiedShare] = useState(false);

  const template = state.activeTemplate;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image file is too large. Please upload an image under 8MB.");
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template || !selectedFile) {
      setError("Please select a portrait photo and enter your display name.");
      return;
    }
    setError(null);
    setGenerating(true);

    try {
      const formData = new FormData();
      formData.append("slug", state.cohort.slug);
      formData.append("templateId", template.id);
      formData.append("displayName", displayName.trim());
      formData.append("portrait", selectedFile);
      if (verificationEmail) formData.append("verificationEmail", verificationEmail);
      if (verificationRef) formData.append("verificationRef", verificationRef);

      const res = await fetch(`/api/public/dp/${encodeURIComponent(state.cohort.slug)}/generate`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not generate Display Picture.");
      }
      setGeneratedUrl(json.generatedSecureUrl);
      setShareText(json.shareText);
      toast.success("Display Picture generated successfully!");
    } catch (e: any) {
      setError(e?.message || "DP generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyShare = () => {
    if (!shareText) return;
    navigator.clipboard.writeText(shareText);
    setCopiedShare(true);
    toast.success("Caption copied to clipboard!");
    setTimeout(() => setCopiedShare(false), 3000);
  };

  return (
    <section className="mx-auto max-w-3xl py-6 sm:py-12">
      <Link
        href={backHref}
        className="ii-text-subtle inline-flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)] sm:text-sm"
      >
        <span>{backLabel}</span>
      </Link>

      <div className="mt-5 sm:mt-6">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          DP Studio · {state.cohort.editionLabel || state.cohort.slug}
        </div>
        <h1 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-4xl">
          Official Display Picture (DP) Maker
        </h1>
        <p className="ii-text-muted mt-2 text-xs leading-6 sm:text-sm">
          Generate your official branded profile picture for {state.cohort.title} in seconds.
        </p>
      </div>

      {!template ? (
        <div className="glass mt-8 rounded-3xl p-8 text-center">
          <Camera className="ii-text-subtle mx-auto h-10 w-10" aria-hidden="true" />
          <h2 className="ii-heading font-display mt-4 text-lg font-semibold">
            DP template not yet released
          </h2>
          <p className="ii-text-muted mt-1 text-xs">
            The organisers are currently crafting the official DP template for this cohort. Please check back soon!
          </p>
        </div>
      ) : generatedUrl ? (
        <div className="glass mt-8 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="text-center">
            <span className="ii-status-success rounded-md border px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              DP Generated Successfully
            </span>
            <h2 className="ii-heading font-display mt-3 text-2xl font-semibold">
              Your Official Cohort DP is Ready
            </h2>
          </div>

          <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-3xl bg-black shadow-2xl">
            <Image
              src={generatedUrl}
              alt="Generated Display Picture"
              fill
              className="object-cover"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={generatedUrl}
              download="cohort-dp.png"
              target="_blank"
              rel="noreferrer"
              className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <Upload className="h-4 w-4 rotate-180" aria-hidden="true" />
              <span>Download DP (PNG)</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setGeneratedUrl(null);
                setSelectedFile(null);
                setPreviewUrl(null);
              }}
              className="ii-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold"
            >
              Generate another
            </button>
          </div>

          {shareText && (
            <div className="ii-surface-subtle ii-border rounded-2xl border p-5 space-y-3 text-xs">
              <div className="ii-heading font-semibold flex items-center justify-between">
                <span>Suggested Share Caption</span>
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedShare ? "Copied!" : "Copy caption"}</span>
                </button>
              </div>
              <p className="ii-text-muted whitespace-pre-wrap leading-6 font-mono bg-[var(--ii-surface)] rounded-xl p-3 border">
                {shareText}
              </p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleGenerate} className="glass mt-6 space-y-5 overflow-hidden rounded-3xl p-4 sm:mt-8 sm:space-y-6 sm:p-8">
          {error && (
            <div className="ii-status-danger rounded-xl border px-4 py-3 text-xs">
              {error}
            </div>
          )}

          {state.cohort.dpAccessPolicy === "registered_only" && (
            <div className="ii-surface-subtle ii-border min-w-0 space-y-3 rounded-2xl border p-3.5 text-xs sm:p-4">
              <div className="ii-heading font-semibold">
                Registered Participant Verification Required
              </div>
              <p className="ii-text-muted">
                This cohort restricts DP generation to accepted registrations. Enter your email or reference below.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  value={verificationEmail}
                  onChange={e => setVerificationEmail(e.target.value)}
                  placeholder="Registration email"
                  className="ii-input w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs"
                />
                <input
                  type="text"
                  value={verificationRef}
                  onChange={e => setVerificationRef(e.target.value)}
                  placeholder="Ref (e.g. II-1.0-9042)"
                  className="ii-input w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs uppercase"
                />
              </div>
            </div>
          )}

          <div className="min-w-0">
            <label className="ii-heading mb-1.5 block text-xs font-semibold sm:text-sm">
              Preferred Display Name <span className="ii-text-accent">*</span>
            </label>
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="e.g. Ada Lovelace"
              className="ii-input w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:px-4 sm:py-3 sm:text-sm"
              required
              maxLength={60}
            />
          </div>

          <div>
            <label className="ii-heading mb-1.5 block text-sm font-semibold">
              Upload Portrait Photo <span className="ii-text-accent">*</span>
            </label>
            <div className="ii-surface-subtle ii-border flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center">
              {previewUrl ? (
                <div className="space-y-3">
                  <div className="relative mx-auto aspect-square w-32 overflow-hidden rounded-full border shadow-md">
                    <Image
                      src={previewUrl}
                      alt="Portrait preview"
                      fill
                      className="object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <label className="ii-btn-secondary inline-block cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold">
                    <span>Change photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : (
                <div className="space-y-3">
                  <Camera className="ii-text-subtle mx-auto h-8 w-8" aria-hidden="true" />
                  <div className="text-xs">
                    <span className="ii-heading font-semibold">Click to upload photo</span>
                    <span className="ii-text-subtle block mt-0.5">JPG, PNG or WebP up to 8MB</span>
                  </div>
                  <label className="ii-btn-primary inline-block cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold">
                    <span>Select portrait</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileSelect}
                      className="hidden"
                      required
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={generating || !selectedFile || !displayName.trim()}
              className="ii-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Generating official DP…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Generate Display Picture</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
