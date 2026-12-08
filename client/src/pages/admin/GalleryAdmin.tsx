"use client";

import {
  ExternalLink,
  Images,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, Loading, inputCls } from "./ui";

export default function GalleryAdmin({ canManage = true }: { canManage?: boolean }) {
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [loading, setLoading] = useState(true);

  const [cohortMedia, setCohortMedia] = useState<any[]>([]);
  const [centralItems, setCentralItems] = useState<any[]>([]);
  const [mediaAssets, setMediaAssets] = useState<any[]>([]);

  // Add media form
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [featureInCentral, setFeatureInCentral] = useState(true);
  const [featuredNote, setFeaturedNote] = useState("Highlight");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [saving, setSaving] = useState(false);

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
        setCohortMedia(adminMediaJson.cohortMedia || []);
        setCentralItems(adminMediaJson.centralItems || []);
        setMediaAssets(adminMediaJson.mediaAssets || []);
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not load Gallery admin data.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCohortId) return;
    setUploadingMedia(true);
    try {
      const publicId = `ii/dev/gallery/${selectedCohortId}/${crypto.randomUUID()}`;
      const sigRes = await fetch("/api/media/cloudinary-signature", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "get_signature",
          payload: { publicId, folder: `ii/dev/gallery/${selectedCohortId}`, timestamp: Math.floor(Date.now() / 1000), uploadPurpose: "gallery" },
        }),
      });
      const sigJson = await sigRes.json();
      if (!sigRes.ok || !sigJson.ok) {
        throw new Error(sigJson.error || "Could not obtain upload signature.");
      }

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
        throw new Error(cloudJson.error?.message || "Cloudinary image upload failed.");
      }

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
            height: cloudJson.height || 900,
            bytes: cloudJson.bytes || file.size,
            altText: title || "Cohort Gallery Highlight",
            uploadPurpose: "gallery",
          },
        }),
      });
      const recJson = await recRes.json();
      if (!recRes.ok || !recJson.ok) {
        throw new Error(recJson.error || "Failed to record media asset.");
      }

      toast.success("Gallery photo uploaded!");
      setSelectedAssetId(recJson.asset.id);
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Upload failed.");
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAddCohortMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCohortId || !selectedAssetId) {
      toast.error("Please select a cohort and upload/select a media asset.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_cohort_media",
          cohortId: selectedCohortId,
          mediaAssetId: selectedAssetId,
          title: title.trim() || null,
          caption: caption.trim() || null,
          isPublished: true,
          featureInCentral,
          featuredNote: featuredNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to add cohort gallery item.");
      }
      toast.success("Gallery item added!");
      setTitle("");
      setCaption("");
      setSelectedAssetId("");
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Could not add gallery item.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCentral = async (cohortMediaId: string, currentFeatured: boolean) => {
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_central_gallery",
          cohortMediaId,
          featuredInCentral: !currentFeatured,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to toggle central gallery feature.");
      }
      toast.success("Central gallery feature updated.");
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Could not update central gallery status.");
    }
  };

  const handleDeleteMedia = async (cohortMediaId: string) => {
    if (!confirm("Are you sure you want to remove this gallery item?")) return;
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_cohort_media",
          cohortMediaId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to delete gallery item.");
      }
      toast.success("Gallery item removed.");
      await loadData();
    } catch (e: any) {
      toast.error(e?.message || "Could not delete gallery item.");
    }
  };

  if (loading) return <Loading />;

  const currentCohortMedia = cohortMedia.filter(
    (cm: any) => cm.cohortId === selectedCohortId,
  );
  const availableAssets = mediaAssets.filter(
    (m: any) => m.uploadPurpose === "gallery",
  );
  const centralMediaIds = new Set(centralItems.map((ci: any) => ci.cohortMediaId));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #9 · Gallery Management
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Cohort &amp; Central Gallery Management
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Curate photographs and videos, publish cohort highlights, and feature items in the Central Gallery without file duplication.
          </p>
        </div>

        <div className="flex items-center gap-3">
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
          <a
            href="/gallery"
            target="_blank"
            rel="noreferrer"
            className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <span>View Public Gallery</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Existing Cohort Gallery Items */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <h3 className="ii-heading font-display text-base font-semibold">
          Gallery Items for Selected Cohort ({currentCohortMedia.length})
        </h3>

        {currentCohortMedia.length === 0 ? (
          <p className="ii-text-muted text-xs">
            No gallery items published yet for this cohort.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {currentCohortMedia.map((cm: any) => {
              const asset = mediaAssets.find((m: any) => m.id === cm.mediaAssetId);
              const isFeatured = centralMediaIds.has(cm.id);
              return (
                <div key={cm.id} className="ii-surface-subtle ii-border rounded-xl border p-4 space-y-3">
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-black">
                    {asset && (
                      <Image
                        src={asset.secureUrl}
                        alt={cm.title || "Gallery item"}
                        fill
                        className="object-cover"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                  <div>
                    <div className="ii-heading text-sm font-semibold">{cm.title || "Untitled Highlight"}</div>
                    <div className="ii-text-muted text-xs line-clamp-1">{cm.caption}</div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggleCentral(cm.id, isFeatured)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        isFeatured ? "ii-status-success" : "ii-btn-secondary"
                      }`}
                    >
                      {isFeatured ? "Featured in Central" : "Feature in Central"}
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMedia(cm.id)}
                        className="ii-status-danger rounded-lg border p-1.5 transition hover:opacity-80"
                        title="Delete media item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Media Form */}
      {canManage && (
        <form onSubmit={handleAddCohortMedia} className="glass rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="ii-heading font-display text-lg font-semibold">
              Add Photo or Video to Cohort Gallery
            </h3>
            <p className="ii-text-muted mt-0.5 text-xs">
              Upload high-resolution media and optionally feature it in the cross-cohort Central Gallery.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="ii-text-muted block text-sm font-medium">
              Media Title (optional)
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Keynote Pitch Presentation"
                className={inputCls}
              />
            </label>

            <label className="ii-text-muted block text-sm font-medium">
              Media Asset <span className="ii-text-accent">*</span>
              <div className="mt-2 flex gap-2">
                <select
                  value={selectedAssetId}
                  onChange={e => setSelectedAssetId(e.target.value)}
                  className="ii-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">Select uploaded asset…</option>
                  {availableAssets.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.altText || a.providerAssetId}
                    </option>
                  ))}
                </select>
                <label className="ii-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0">
                  {uploadingMedia ? <Loading /> : <Upload className="h-4 w-4" />}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleMediaUpload}
                    className="hidden"
                    disabled={uploadingMedia}
                  />
                </label>
              </div>
            </label>
          </div>

          <label className="ii-text-muted block text-sm font-medium">
            Caption / Description
            <textarea
              rows={2}
              value={caption}
              onChange={e => setCaption(e.target.value)}
              placeholder="Brief caption describing this highlight…"
              className={inputCls}
            />
          </label>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="ii-text-muted flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={featureInCentral}
                onChange={e => setFeatureInCentral(e.target.checked)}
                className="h-5 w-5 accent-[#051E6A] dark:accent-[#CEDAFF]"
              />
              Feature this item in the Central Gallery (/gallery)
            </label>
          </div>

          {featureInCentral && (
            <label className="ii-text-muted block max-w-sm text-sm font-medium">
              Featured Badge Note
              <input
                type="text"
                value={featuredNote}
                onChange={e => setFeaturedNote(e.target.value)}
                placeholder="e.g. Editor's Pick"
                className={inputCls}
              />
            </label>
          )}

          <div>
            <Btn type="submit" busy={saving}>
              <Images className="h-4 w-4" />
              <span>Publish to Cohort Gallery</span>
            </Btn>
          </div>
        </form>
      )}
    </div>
  );
}
