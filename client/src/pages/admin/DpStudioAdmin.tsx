"use client";

import {
  Camera,
  Check,
  ExternalLink,
  Images,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, Loading, inputCls } from "./ui";
import { DEFAULT_PLACEMENT_CONFIG } from "@src/shared/db/schema/iiPhase5";

export default function DpStudioAdmin({ canManage = true }: { canManage?: boolean }) {
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [loading, setLoading] = useState(true);

  const [templates, setTemplates] = useState<any[]>([]);
  const [mediaAssets, setMediaAssets] = useState<any[]>([]);

  // New template form
  const [templateName, setTemplateName] = useState("");
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [defaultShareText, setDefaultShareText] = useState(
    "Proudly attending Ideate & Innovate! Join me.",
  );
  const [isPublished, setIsPublished] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cohortRes, adminMediaRes] = await Promise.all([
        fetch("/api/admin/cohorts", { credentials: "include" }),
        fetch("/api/admin/media", { credentials: "include" }),
      ]);
      const cohortJson = await cohortRes.json();
      const adminMediaJson = await adminMediaRes.json();

      if (cohortJson?.cohorts) {
        setCohorts(cohortJson.cohorts);
        if (!selectedCohortId && cohortJson.cohorts.length > 0) {
          setSelectedCohortId(cohortJson.cohorts[0].cohort.id);
        }
      }
      if (adminMediaJson?.ok) {
        setTemplates(adminMediaJson.templates || []);
        setMediaAssets(adminMediaJson.mediaAssets || []);
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not load DP Studio data.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCohortId) return;
    setUploadingAsset(true);
    try {
      // 1. Get signature from server
      const publicId = `ii/dev/dp/templates/${selectedCohortId}/${crypto.randomUUID()}`;
      const sigRes = await fetch("/api/media/cloudinary-signature", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "get_signature",
          payload: { publicId, folder: `ii/dev/dp/templates/${selectedCohortId}`, timestamp: Math.floor(Date.now() / 1000), uploadPurpose: "dp_template" },
        }),
      });
      const sigJson = await sigRes.json();
      if (!sigRes.ok || !sigJson.ok) {
        throw new Error(sigJson.error || "Could not obtain Cloudinary upload signature.");
      }

      // 2. Upload directly to Cloudinary
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", sigJson.apiKey);
      formData.append("timestamp", String(sigJson.timestamp));
      formData.append("signature", sigJson.signature);
      formData.append("public_id", publicId);

      const cloudRes = await fetch(
        `https://api.cloudinary.com/v1_1/${sigJson.cloudName}/image/upload`,
        { method: "POST", body: formData },
      );
      const cloudJson = await cloudRes.json();
      if (!cloudRes.ok || cloudJson.error) {
        throw new Error(cloudJson.error?.message || "Cloudinary template upload failed.");
      }

      // 3. Record in media_assets
      const recRes = await fetch("/api/media/cloudinary-signature", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "record_asset",
          payload: {
            providerAssetId: cloudJson.public_id,
            secureUrl: cloudJson.secure_url,
            resourceType: "image",
            format: cloudJson.format || "png",
            width: cloudJson.width || 1200,
            height: cloudJson.height || 1200,
            bytes: cloudJson.bytes || file.size,
            altText: templateName || "DP Template Artwork",
            uploadPurpose: "dp_template",
          },
        }),
      });
      const recJson = await recRes.json();
      if (!recRes.ok || !recJson.ok) {
        throw new Error(recJson.error || "Failed to record uploaded media asset.");
      }

      toast.success("Template artwork uploaded successfully!");
      setSelectedAssetId(recJson.asset.id);
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Template upload failed.");
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCohortId || !selectedAssetId || !templateName.trim()) {
      toast.error("Please provide a template name, select a cohort, and upload artwork.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_template",
          cohortId: selectedCohortId,
          name: templateName.trim(),
          templateAssetId: selectedAssetId,
          canvasWidth: 1200,
          canvasHeight: 1200,
          placementConfig: DEFAULT_PLACEMENT_CONFIG,
          defaultShareText,
          isPublished,
          isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to create DP template.");
      }
      toast.success("DP template created successfully!");
      setTemplateName("");
      setSelectedAssetId("");
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Could not create DP template.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetActive = async (cohortId: string, templateId: string) => {
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_active_template",
          cohortId,
          templateId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to set active template.");
      }
      toast.success("Active DP template updated.");
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Could not update active template.");
    }
  };

  if (loading) return <Loading />;

  const currentCohortTemplates = templates.filter(
    (t: any) => t.cohortId === selectedCohortId,
  );
  const availableAssets = mediaAssets.filter(
    (m: any) => m.uploadPurpose === "dp_template",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #5 · DP Studio
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Cohort Display Picture (DP) Studio
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Upload branded frame artwork, configure normalized placement coordinates, and publish active DPs for participants.
          </p>
        </div>

        {cohorts.length > 0 && (
          <select
            value={selectedCohortId}
            onChange={e => setSelectedCohortId(e.target.value)}
            className="ii-input rounded-xl px-3.5 py-2 text-sm"
            aria-label="Select cohort"
          >
            {cohorts.map(c => (
              <option key={c.cohort.id} value={c.cohort.id}>
                {c.cohort.title} ({c.cohort.editionLabel})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Existing Templates List */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <h3 className="ii-heading font-display text-base font-semibold">
          Configured Templates for Selected Cohort ({currentCohortTemplates.length})
        </h3>

        {currentCohortTemplates.length === 0 ? (
          <p className="ii-text-muted text-xs">
            No DP templates created yet for this cohort. Use the form below to create one.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {currentCohortTemplates.map((t: any) => (
              <div key={t.id} className="ii-surface-subtle ii-border rounded-xl border p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="ii-heading text-sm font-semibold">{t.name}</div>
                    <div className="ii-text-subtext text-[11px]">Version v{t.versionNumber}</div>
                  </div>
                  {t.isActive ? (
                    <span className="ii-status-success rounded-md border px-2 py-0.5 text-[10px] font-semibold">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleSetActive(t.cohortId, t.id)}
                      className="ii-btn-secondary rounded-lg px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50"
                    >
                      Set Active
                    </button>
                  )}
                </div>

                <div className="ii-text-muted text-xs line-clamp-2">
                  Share text: {t.defaultShareText}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create New Template Form */}
      {canManage && (
        <form onSubmit={handleCreateTemplate} className="glass rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="ii-heading font-display text-lg font-semibold">
              Create New DP Template
            </h3>
            <p className="ii-text-muted mt-0.5 text-xs">
              Upload square PNG/WebP frame artwork with transparent overlay center.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="ii-text-muted block text-sm font-medium">
              Template Name <span className="ii-text-accent">*</span>
              <input
                type="text"
                value={templateName}
                onChange={e => setTemplateName(e.target.value)}
                placeholder="e.g. Ideate & Innovate 1.0 Gold Frame"
                className={inputCls}
                required
              />
            </label>

            <label className="ii-text-muted block text-sm font-medium">
              Artwork Asset <span className="ii-text-accent">*</span>
              <div className="mt-2 flex gap-2">
                <select
                  value={selectedAssetId}
                  onChange={e => setSelectedAssetId(e.target.value)}
                  className="ii-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">Select uploaded artwork…</option>
                  {availableAssets.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.altText || a.providerAssetId}
                    </option>
                  ))}
                </select>
                <label className="ii-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0">
                  {uploadingAsset ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/png,image/webp"
                    onChange={handleTemplateUpload}
                    className="hidden"
                    disabled={uploadingAsset}
                  />
                </label>
              </div>
            </label>
          </div>

          <label className="ii-text-muted block text-sm font-medium">
            Default Social Media Share Caption
            <textarea
              rows={3}
              value={defaultShareText}
              onChange={e => setDefaultShareText(e.target.value)}
              className={inputCls}
              required
            />
          </label>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={e => setIsPublished(e.target.checked)}
                className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
              />
              Publish template immediately
            </label>

            <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={isActive}
                onChange={e => setIsActive(e.target.checked)}
                className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
              />
              Set as active cohort template
            </label>
          </div>

          <div>
            <Btn type="submit" busy={saving}>
              <Sparkles className="h-4 w-4" />
              <span>Create &amp; Save DP Template</span>
            </Btn>
          </div>
        </form>
      )}
    </div>
  );
}
