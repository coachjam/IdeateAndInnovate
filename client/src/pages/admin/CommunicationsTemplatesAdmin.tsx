"use client";

import {
  Code,
  Eye,
  FileCode,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { CommunicationTemplateDTO } from "@src/shared/db/schema/iiPhase8";

export default function CommunicationsTemplatesAdmin() {
  const [templates, setTemplates] = useState<CommunicationTemplateDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CommunicationTemplateDTO | null>(null);
  const [editing, setEditing] = useState(false);
  const [previewVars, setPreviewVars] = useState<Record<string, string>>({
    name: "Alex Johnson",
    cohortTitle: "Summer 2026 Innovation Cohort",
    reference: "II-REG-9872",
    announcementTitle: "Workshop Schedule Released",
    message: "The guest speaker lineup for next Tuesday has been finalized.",
  });

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/communications/templates", { credentials: "include" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTemplates(data.templates || []);
        if (!selected && data.templates?.[0]) {
          setSelected(data.templates[0]);
        }
      }
    } catch {
      toast.error("Failed to load templates.");
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      const res = await fetch("/api/admin/communications/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          templateKey: selected.templateKey,
          name: selected.name,
          subjectTemplate: selected.subjectTemplate,
          textTemplate: selected.textTemplate,
          htmlTemplate: selected.htmlTemplate,
          allowedVariables: selected.allowedVariables,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Template saved successfully.");
      setEditing(false);
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save template.");
    }
  };

  const renderPreview = (content: string) => {
    return content.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, k) => previewVars[k] || `[${k}]`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      {/* Templates List */}
      <div className="glass rounded-2xl p-4 border space-y-2 h-fit">
        <div className="flex items-center justify-between pb-2 border-b">
          <span className="ii-text-subtle text-xs font-semibold uppercase tracking-wider">Templates</span>
          <button onClick={loadTemplates} className="ii-text-subtle hover:ii-text">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs ii-text-subtle">Loading…</div>
        ) : (
          <div className="space-y-1">
            {templates.map(t => (
              <button
                key={t.id}
                onClick={() => {
                  setSelected(t);
                  setEditing(false);
                }}
                className={`w-full text-left rounded-xl p-2.5 transition text-xs ${
                  selected?.id === t.id
                    ? "ii-btn-primary"
                    : "hover:bg-[var(--ii-surface-subtle)] ii-text"
                }`}
              >
                <div className="font-semibold truncate">{t.name}</div>
                <div className="text-[10px] font-mono opacity-70 truncate mt-0.5">{t.templateKey} · v{t.version}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Editor & Preview Pane */}
      {selected ? (
        <div className="space-y-6">
          <div className="glass rounded-2xl p-6 border space-y-4">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <span className="font-mono text-xs ii-text-accent font-semibold">{selected.templateKey} (v{selected.version})</span>
                <h3 className="ii-heading font-display text-lg font-bold">{selected.name}</h3>
              </div>
              <button
                onClick={() => setEditing(!editing)}
                className="ii-btn-secondary rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                {editing ? "Cancel Editing" : "Edit Template"}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div>
                  <label className="font-semibold block mb-1">Template Name</label>
                  <input
                    type="text"
                    value={selected.name}
                    onChange={e => setSelected({ ...selected, name: e.target.value })}
                    className="ii-input w-full rounded-xl border p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Subject Template</label>
                  <input
                    type="text"
                    value={selected.subjectTemplate}
                    onChange={e => setSelected({ ...selected, subjectTemplate: e.target.value })}
                    className="ii-input w-full rounded-xl border p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Plain Text Body</label>
                  <textarea
                    rows={4}
                    value={selected.textTemplate}
                    onChange={e => setSelected({ ...selected, textTemplate: e.target.value })}
                    className="ii-input w-full rounded-xl border p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">HTML Template (Optional)</label>
                  <textarea
                    rows={5}
                    value={selected.htmlTemplate || ""}
                    onChange={e => setSelected({ ...selected, htmlTemplate: e.target.value })}
                    className="ii-input w-full rounded-xl border p-2 font-mono"
                  />
                </div>
                <button type="submit" className="ii-btn-primary rounded-xl px-4 py-2 font-semibold flex items-center gap-2">
                  <Save className="h-3.5 w-3.5" /> Save Changes
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <span className="ii-text-subtle block font-semibold">Subject Template</span>
                  <div className="ii-surface-subtle p-2.5 rounded-xl border mt-1 font-mono">{selected.subjectTemplate}</div>
                </div>

                <div>
                  <span className="ii-text-subtle block font-semibold">Allowed Variables</span>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {selected.allowedVariables.map(v => (
                      <span key={v} className="bg-sky-500/10 text-sky-600 border border-sky-500/20 px-2 py-0.5 rounded-md font-mono text-[11px]">
                        {"{{" + v + "}}"}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="border-t pt-4">
                  <div className="flex items-center gap-2 font-semibold ii-heading mb-3">
                    <Sparkles className="h-4 w-4 ii-text-accent" /> Live Merge Preview
                  </div>
                  <div className="ii-surface-subtle rounded-xl p-4 border space-y-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-sky-600 block">Rendered Subject:</span>
                      <div className="font-semibold ii-heading text-sm mt-0.5">{renderPreview(selected.subjectTemplate)}</div>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-sky-600 block">Rendered Content:</span>
                      {selected.htmlTemplate ? (
                        <div
                          className="mt-1 p-3 bg-white text-black rounded-lg border text-xs"
                          dangerouslySetInnerHTML={{ __html: renderPreview(selected.htmlTemplate) }}
                        />
                      ) : (
                        <pre className="mt-1 font-sans whitespace-pre-wrap ii-text leading-relaxed">
                          {renderPreview(selected.textTemplate)}
                        </pre>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="glass rounded-2xl p-12 text-center text-xs ii-text-subtle border">
          Select a template to inspect or edit.
        </div>
      )}
    </div>
  );
}
