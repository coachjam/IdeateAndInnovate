"use client";

import {
  Check,
  CopyPlus,
  Loader2,
  Palette,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_CERTIFICATE_RENDER_CONFIG,
  type CertificateRenderConfig,
} from "@src/shared/db/schema/iiPhase6";
import { Btn, Loading, inputCls } from "./ui";

type CohortOption = {
  cohort: { id: string; slug: string; title: string; editionLabel: string };
  config: any;
};

type TemplateRow = {
  id: string;
  cohortId: string;
  versionNumber: number;
  name: string;
  templateAssetId: string;
  templateAssetUrl: string | null;
  renderConfiguration: CertificateRenderConfig;
  status: "draft" | "published" | "archived";
  isActive: boolean;
  usedByCertificatesCount: number;
};

export default function CertificateStudioAdmin({
  cohorts,
  selectedCohortId,
  onSelectCohort,
  canIssue,
}: {
  cohorts: CohortOption[];
  selectedCohortId: string;
  onSelectCohort: (id: string) => void;
  canIssue: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [mediaAssets, setMediaAssets] = useState<any[]>([]);

  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [name, setName] = useState("Official Completion Certificate");
  const [templateAssetId, setTemplateAssetId] = useState("");
  const [config, setConfig] = useState<CertificateRenderConfig>(
    DEFAULT_CERTIFICATE_RENDER_CONFIG,
  );
  const [sampleName, setSampleName] = useState("Adaobi Grace Okafor");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const selectedCohort = cohorts.find(c => c.cohort.id === selectedCohortId);

  const loadTemplates = useCallback(async () => {
    if (!selectedCohortId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/certificates?cohortId=${encodeURIComponent(selectedCohortId)}`,
        { credentials: "include" },
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Could not load certificate templates.");
      }
      setTemplates(json.templates || []);
      setMediaAssets(json.mediaAssets || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load certificate studio.");
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleUploadTemplateArtwork = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCohortId) return;
    setUploading(true);
    try {
      const publicId = `ii/dev/certificates/templates/${selectedCohortId}/${crypto.randomUUID()}`;
      const sigRes = await fetch("/api/media/cloudinary-signature", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "get_signature",
          payload: {
            publicId,
            folder: `ii/dev/certificates/templates/${selectedCohortId}`,
            timestamp: Math.floor(Date.now() / 1000),
            uploadPurpose: "certificate_template",
          },
        }),
      });
      const sigJson = await sigRes.json();
      if (!sigRes.ok || !sigJson.ok) {
        throw new Error(
          sigJson.error ||
            "Cloudinary upload is unavailable. You can still use the built-in official vector canvas.",
        );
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
        throw new Error(cloudJson.error?.message || "Cloudinary upload failed.");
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
            width: cloudJson.width || 1920,
            height: cloudJson.height || 1080,
            bytes: cloudJson.bytes || file.size,
            altText: name || "Certificate Template Background",
            uploadPurpose: "certificate_template",
          },
        }),
      });
      const recJson = await recRes.json();
      if (!recRes.ok || !recJson.ok) {
        throw new Error(recJson.error || "Could not record template asset.");
      }

      setTemplateAssetId(recJson.asset.id);
      toast.success("Certificate template artwork uploaded.");
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.message || "Template artwork upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveTemplate = async (publishAndActivate: boolean) => {
    if (!selectedCohortId || name.trim().length < 2) {
      toast.error("Provide a cohort and template name (at least 2 characters).");
      return;
    }
    setSaving(true);
    try {
      const payload = editingTemplateId
        ? {
            action: "update_template",
            templateId: editingTemplateId,
            name: name.trim(),
            ...(templateAssetId ? { templateAssetId } : {}),
            renderConfiguration: config,
            publish: publishAndActivate,
            setActive: publishAndActivate,
          }
        : {
            action: "create_template",
            cohortId: selectedCohortId,
            name: name.trim(),
            ...(templateAssetId ? { templateAssetId } : {}),
            renderConfiguration: config,
            status: publishAndActivate ? "published" : "draft",
            isActive: publishAndActivate,
          };

      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Could not save certificate template.");
      }
      toast.success(
        editingTemplateId
          ? `Saved template version v${json.template.versionNumber}.`
          : `Created template v${json.template.versionNumber}.`,
      );
      setEditingTemplateId(json.template.id);
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save certificate template.");
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (templateId: string) => {
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate_template", templateId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Could not activate template.");
      }
      toast.success(`Version v${json.template.versionNumber} is now active.`);
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.message || "Activation failed.");
    }
  };

  const loadTemplateIntoEditor = (tpl: TemplateRow) => {
    setEditingTemplateId(tpl.id);
    setName(tpl.name);
    setTemplateAssetId(tpl.templateAssetId);
    setConfig(tpl.renderConfiguration || DEFAULT_CERTIFICATE_RENDER_CONFIG);
  };

  const startNewTemplate = () => {
    setEditingTemplateId(null);
    setName(`${selectedCohort?.cohort.title || "Cohort"} Certificate`);
    setTemplateAssetId("");
    setConfig(DEFAULT_CERTIFICATE_RENDER_CONFIG);
  };

  const selectedAssetUrl =
    mediaAssets.find(a => a.id === templateAssetId)?.secureUrl || "";

  const editingRow = templates.find(t => t.id === editingTemplateId);
  const willForkImmutable = Boolean(
    editingRow &&
      (editingRow.status === "published" || editingRow.usedByCertificatesCount > 0),
  );

  if (loading) return <Loading />;

  const w = config.canvasWidth || 1920;
  const h = config.canvasHeight || 1080;
  const mapAnchor = (align: "left" | "center" | "right") =>
    align === "center" ? "middle" : align === "right" ? "end" : "start";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Module #6 · Certificate Studio
          </div>
          <h2 className="ii-heading font-display mt-1 text-2xl font-semibold">
            Template Versioning &amp; Coordinate Studio
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Configure background artwork and normalized typography coordinates. Editing a published or previously used template creates an immutable new version automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {cohorts.length > 0 && (
            <select
              value={selectedCohortId}
              onChange={e => onSelectCohort(e.target.value)}
              aria-label="Select cohort"
              className="ii-input rounded-xl px-3.5 py-2 text-sm"
            >
              {cohorts.map(c => (
                <option key={c.cohort.id} value={c.cohort.id}>
                  {c.cohort.title} ({c.cohort.editionLabel})
                </option>
              ))}
            </select>
          )}
          {canIssue && (
            <Btn variant="ghost" onClick={startNewTemplate}>
              <CopyPlus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">New Template</span>
            </Btn>
          )}
        </div>
      </div>

      {/* Existing versions list */}
      <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="ii-heading font-display text-base font-semibold">
            Template Versions ({templates.length})
          </h3>
        </div>

        {templates.length === 0 ? (
          <p className="ii-text-muted text-xs">
            No certificate templates created for this cohort yet. Use the studio below to create and publish v1.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map(tpl => (
              <div
                key={tpl.id}
                className={`ii-surface-subtle ii-border rounded-xl border p-4 space-y-3 ${
                  editingTemplateId === tpl.id
                    ? "ring-2 ring-[var(--ii-accent)]"
                    : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="ii-heading truncate text-sm font-semibold">
                      {tpl.name}
                    </div>
                    <div className="ii-text-subtle mt-0.5 text-xs tabular-nums">
                      v{tpl.versionNumber} · {tpl.status} · Used{" "}
                      {tpl.usedByCertificatesCount} time(s)
                    </div>
                  </div>
                  {tpl.isActive && (
                    <span className="ii-status-success shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold">
                      Active
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => loadTemplateIntoEditor(tpl)}
                    className="ii-btn-secondary whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold"
                  >
                    {tpl.status === "published" || tpl.usedByCertificatesCount > 0
                      ? "Fork / Inspect"
                      : "Edit Draft"}
                  </button>
                  {canIssue && !tpl.isActive && (
                    <button
                      type="button"
                      onClick={() => handleActivate(tpl.id)}
                      className="ii-btn-primary inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold"
                    >
                      <Check className="h-3 w-3 shrink-0" />
                      <span>Set Active</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editor + Live SVG Preview */}
      <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
        <div className="glass rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="ii-heading font-display text-lg font-semibold">
                {editingRow
                  ? `Template v${editingRow.versionNumber}`
                  : "Create Certificate Template"}
              </h3>
              {willForkImmutable && (
                <p className="ii-text-accent mt-1 text-xs">
                  This version is published or issued. Saving creates immutable v
                  {Math.max(...templates.map(t => t.versionNumber), 0) + 1}.
                </p>
              )}
            </div>
            <Palette className="ii-text-accent h-5 w-5 shrink-0" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="ii-text-muted block text-sm font-medium">
              Template Name <span className="ii-text-accent">*</span>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className={inputCls}
                disabled={!canIssue}
              />
            </label>

            <label className="ii-text-muted block text-sm font-medium">
              Background Artwork
              <div className="mt-2 flex gap-2">
                <select
                  value={templateAssetId}
                  onChange={e => setTemplateAssetId(e.target.value)}
                  disabled={!canIssue}
                  className="ii-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">
                    Built-in Aurelith Vector Canvas (Default)
                  </option>
                  {mediaAssets.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.altText || a.providerAssetId}
                    </option>
                  ))}
                </select>
                {canIssue && (
                  <label className="ii-btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4 shrink-0" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleUploadTemplateArtwork}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                )}
              </div>
            </label>
          </div>

          {/* Holder Name Placement */}
          <div className="ii-surface-subtle ii-border rounded-xl border p-4 space-y-3">
            <div className="ii-text text-xs font-semibold uppercase tracking-wider">
              Holder Name Placement
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="ii-text-subtle text-xs">
                X (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={config.holderName.xPercent}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      holderName: {
                        ...prev.holderName,
                        xPercent: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Y (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={config.holderName.yPercent}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      holderName: {
                        ...prev.holderName,
                        yPercent: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Scale Ratio
                <input
                  type="number"
                  min={0.01}
                  max={0.12}
                  step={0.002}
                  value={config.holderName.fontSizeRatio}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      holderName: {
                        ...prev.holderName,
                        fontSizeRatio: Number(e.target.value) || 0.042,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Text Color
                <input
                  type="text"
                  value={config.holderName.color}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      holderName: { ...prev.holderName, color: e.target.value },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-sm"
                />
              </label>
            </div>
          </div>

          {/* Certificate ID Placement */}
          <div className="ii-surface-subtle ii-border rounded-xl border p-4 space-y-3">
            <div className="ii-text text-xs font-semibold uppercase tracking-wider">
              Certificate ID Placement
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="ii-text-subtle text-xs">
                X (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={config.certificateId.xPercent}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      certificateId: {
                        ...prev.certificateId,
                        xPercent: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Y (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={config.certificateId.yPercent}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      certificateId: {
                        ...prev.certificateId,
                        yPercent: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Scale Ratio
                <input
                  type="number"
                  min={0.008}
                  max={0.06}
                  step={0.002}
                  value={config.certificateId.fontSizeRatio}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      certificateId: {
                        ...prev.certificateId,
                        fontSizeRatio: Number(e.target.value) || 0.016,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="ii-text-subtle text-xs">
                Text Color
                <input
                  type="text"
                  value={config.certificateId.color}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      certificateId: {
                        ...prev.certificateId,
                        color: e.target.value,
                      },
                    }))
                  }
                  className="ii-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-sm"
                />
              </label>
            </div>
          </div>

          {canIssue && (
            <div className="flex flex-wrap gap-3 pt-1">
              <Btn
                variant="ghost"
                busy={saving}
                onClick={() => handleSaveTemplate(false)}
              >
                <Save className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Save Draft</span>
              </Btn>
              <Btn
                variant="primary"
                busy={saving}
                onClick={() => handleSaveTemplate(true)}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Publish &amp; Set Active</span>
              </Btn>
            </div>
          )}
        </div>

        {/* Live Vector Preview */}
        <div className="glass rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="ii-heading font-display text-base font-semibold">
              Live Render Preview
            </h3>
            <input
              type="text"
              value={sampleName}
              onChange={e => setSampleName(e.target.value)}
              placeholder="Sample holder name"
              aria-label="Sample holder name"
              className="ii-input w-56 rounded-lg px-3 py-1.5 text-xs"
            />
          </div>

          <div className="ii-border overflow-hidden rounded-xl border bg-[#020C32]">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="block aspect-video w-full"
              role="img"
              aria-label="Certificate layout preview"
            >
              {selectedAssetUrl ? (
                <image
                  href={selectedAssetUrl}
                  x="0"
                  y="0"
                  width={w}
                  height={h}
                  preserveAspectRatio="xMidYMid slice"
                />
              ) : (
                <>
                  <rect width={w} height={h} fill="#020C32" />
                  <rect
                    x="44"
                    y="44"
                    width={w - 88}
                    height={h - 88}
                    fill="none"
                    stroke="#CEDAFF"
                    strokeWidth="4"
                    opacity="0.45"
                  />
                  <text
                    x={w / 2}
                    y={h * 0.24}
                    textAnchor="middle"
                    fill="#CEDAFF"
                    fontSize="34"
                    fontFamily="sans-serif"
                    letterSpacing="8"
                  >
                    IDEATE &amp; INNOVATE · ORGANISED BY AURELITH
                  </text>
                  <text
                    x={w / 2}
                    y={h * 0.34}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="68"
                    fontWeight="700"
                    fontFamily="sans-serif"
                  >
                    CERTIFICATE OF COMPLETION
                  </text>
                </>
              )}

              <text
                x={(config.holderName.xPercent / 100) * w}
                y={(config.holderName.yPercent / 100) * h}
                textAnchor={mapAnchor(config.holderName.align)}
                fill={
                  !selectedAssetUrl && config.holderName.color === "#0f172a"
                    ? "#FFFFFF"
                    : config.holderName.color
                }
                fontSize={Math.round(config.holderName.fontSizeRatio * w)}
                fontWeight={config.holderName.fontWeight || "700"}
                fontFamily={config.holderName.fontFamily || "sans-serif"}
              >
                {sampleName || "Participant Full Name"}
              </text>

              {config.cohortTitle && (
                <text
                  x={(config.cohortTitle.xPercent / 100) * w}
                  y={(config.cohortTitle.yPercent / 100) * h}
                  textAnchor={mapAnchor(config.cohortTitle.align)}
                  fill={
                    !selectedAssetUrl && config.cohortTitle.color === "#334155"
                      ? "#CEDAFF"
                      : config.cohortTitle.color
                  }
                  fontSize={Math.round(config.cohortTitle.fontSizeRatio * w)}
                  fontWeight={config.cohortTitle.fontWeight || "600"}
                >
                  {selectedCohort?.cohort.title || "Ideate & Innovate Cohort"}
                </text>
              )}

              {config.issueDate && (
                <text
                  x={(config.issueDate.xPercent / 100) * w}
                  y={(config.issueDate.yPercent / 100) * h}
                  textAnchor={mapAnchor(config.issueDate.align)}
                  fill={
                    !selectedAssetUrl && config.issueDate.color === "#64748b"
                      ? "#94a3b8"
                      : config.issueDate.color
                  }
                  fontSize={Math.round(config.issueDate.fontSizeRatio * w)}
                  fontFamily="monospace"
                >
                  Issued: {new Date().toISOString().slice(0, 10)}
                </text>
              )}

              <text
                x={(config.certificateId.xPercent / 100) * w}
                y={(config.certificateId.yPercent / 100) * h}
                textAnchor={mapAnchor(config.certificateId.align)}
                fill={
                  !selectedAssetUrl && config.certificateId.color === "#64748b"
                    ? "#94a3b8"
                    : config.certificateId.color
                }
                fontSize={Math.round(config.certificateId.fontSizeRatio * w)}
                fontFamily="monospace"
              >
                ID: II-1.0-4A9B2C1D0E
              </text>
            </svg>
          </div>
          <p className="ii-text-subtle text-xs leading-5">
            Note: Using the built-in dark navy canvas preview renders light text automatically in the preview; for custom uploaded light-background artwork, set Holder Name color (e.g. <span className="font-mono">#0f172a</span>) explicitly.
          </p>
        </div>
      </div>
    </div>
  );
}
