"use client";

import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_COHORT_FORM_FIELDS,
  FORM_FIELD_TYPE_LABELS,
  FORM_FIELD_TYPES,
  sanitizeFieldKey,
  type EditableFormField,
} from "@modules/registrations/schemas";
import type { CohortFormBuilderState } from "@modules/registrations/service";
import type { FormFieldType } from "@src/shared/db/schema/ii";
import { Btn, Loading } from "@/pages/admin/ui";

export function CohortFormBuilder({
  cohortId,
  registrationMode,
  onRegistrationModeChange,
}: {
  cohortId: string;
  registrationMode: "automatic" | "manual";
  onRegistrationModeChange?: (next: "automatic" | "manual") => void;
}) {
  const [state, setState] = useState<CohortFormBuilderState | null>(null);
  const [fields, setFields] = useState<EditableFormField[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const loadBuilder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/cohorts/${encodeURIComponent(cohortId)}/registration-form`,
        { credentials: "include" },
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not load cohort registration form.");
      }
      setState(data);
      const sourceFields =
        data.latestDraftVersion?.fields ??
        data.activePublishedVersion?.fields ??
        [];
      setFields(
        sourceFields.map((f: any, idx: number) => ({
          id: f.id,
          fieldKey: f.fieldKey,
          label: f.label,
          fieldType: f.fieldType,
          placeholder: f.placeholder ?? "",
          helpText: f.helpText ?? "",
          options: Array.isArray(f.options) ? f.options : [],
          isRequired: Boolean(f.isRequired),
          validationRules: f.validationRules ?? {},
          displayOrder: idx + 1,
        })),
      );
      if (data.registrationMode && onRegistrationModeChange) {
        onRegistrationModeChange(data.registrationMode);
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to load registration form builder.");
    } finally {
      setLoading(false);
    }
  }, [cohortId, onRegistrationModeChange]);

  useEffect(() => {
    loadBuilder();
  }, [loadBuilder]);

  const addField = () => {
    const nextIndex = fields.length + 1;
    let candidateKey = `custom_field_${nextIndex}`;
    const existingKeys = new Set(fields.map(f => f.fieldKey));
    let counter = nextIndex;
    while (existingKeys.has(candidateKey)) {
      counter += 1;
      candidateKey = `custom_field_${counter}`;
    }
    setFields(prev => [
      ...prev,
      {
        fieldKey: candidateKey,
        label: `Custom Question ${nextIndex}`,
        fieldType: "text",
        placeholder: "",
        helpText: "",
        options: [],
        isRequired: false,
        validationRules: {},
        displayOrder: nextIndex,
      },
    ]);
  };

  const updateField = (index: number, patch: Partial<EditableFormField>) => {
    setFields(prev =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const moveField = (index: number, delta: -1 | 1) => {
    setFields(prev => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
    });
  };

  const removeField = (index: number) => {
    const target = fields[index];
    if (!target) return;
    const remainingEmails = fields.filter(
      (f, idx) => idx !== index && (f.fieldKey === "email" || f.fieldType === "email"),
    );
    if (remainingEmails.length === 0) {
      toast.error("At least one Email field must remain on the form.");
      return;
    }
    setFields(prev =>
      prev
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, displayOrder: idx + 1 })),
    );
  };

  const handleSave = async (publish: boolean) => {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/cohorts/${encodeURIComponent(cohortId)}/registration-form`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            registrationMode,
            publish,
            fields: fields.map((f, idx) => ({
              fieldKey: sanitizeFieldKey(f.fieldKey),
              label: f.label.trim(),
              fieldType: f.fieldType,
              placeholder: f.placeholder,
              helpText: f.helpText,
              options: f.options,
              isRequired: f.isRequired,
              validationRules: f.validationRules,
              displayOrder: idx + 1,
            })),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not save form schema.");
      }
      setState(data);
      const sourceFields =
        data.latestDraftVersion?.fields ??
        data.activePublishedVersion?.fields ??
        [];
      setFields(
        sourceFields.map((f: any, idx: number) => ({
          id: f.id,
          fieldKey: f.fieldKey,
          label: f.label,
          fieldType: f.fieldType,
          placeholder: f.placeholder ?? "",
          helpText: f.helpText ?? "",
          options: Array.isArray(f.options) ? f.options : [],
          isRequired: Boolean(f.isRequired),
          validationRules: f.validationRules ?? {},
          displayOrder: idx + 1,
        })),
      );
      toast.success(
        publish
          ? `Published registration form v${data.activePublishedVersion?.version.versionNumber ?? ""}.`
          : "Draft registration form saved.",
      );
    } catch (e: any) {
      toast.error(e?.message || "Failed to save form builder changes.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="glass rounded-2xl p-6">
        <Loading />
      </section>
    );
  }

  const activePub = state?.activePublishedVersion;
  const activeDraft = state?.latestDraftVersion;
  const hasLockedPublishedSubmissions = (activePub?.submissionCount ?? 0) > 0;

  return (
    <section className="glass rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="ii-text-accent h-5 w-5" />
            <h3 className="ii-heading font-display font-semibold">
              Dynamic Registration Form Builder
            </h3>
          </div>
          <p className="ii-text-muted mt-1 text-xs leading-5">
            Customize participant questions, field types, options, and validation rules for this cohort. Public submissions always bind to an immutable published form version.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {activePub && (
            <span className="ii-status-success rounded-md border px-2.5 py-1 font-semibold">
              Published v{activePub.version.versionNumber} ({activePub.submissionCount} submission{activePub.submissionCount === 1 ? "" : "s"})
            </span>
          )}
          {activeDraft && (
            <span className="ii-status-info rounded-md border px-2.5 py-1 font-semibold">
              Editing Draft v{activeDraft.version.versionNumber}
            </span>
          )}
        </div>
      </div>

      {hasLockedPublishedSubmissions && (
        <div className="ii-status-info mt-4 rounded-xl border px-4 py-3 text-xs leading-5">
          Published version v{activePub?.version.versionNumber} already has{" "}
          <strong>{activePub?.submissionCount}</strong> submission(s) and is immutable. Publishing changes automatically creates{" "}
          <strong>v{(state?.versions[0]?.version.versionNumber ?? 1) + (activeDraft ? 0 : 1)}</strong> so existing answers remain intact.
        </div>
      )}

      <div className="mt-5 space-y-4">
        {fields.map((field, idx) => {
          const needsOptions =
            field.fieldType === "select" ||
            field.fieldType === "multiselect" ||
            field.fieldType === "country";

          return (
            <div
              key={`${field.fieldKey}-${idx}`}
              className="ii-border ii-surface-subtle rounded-2xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="ii-border ii-text rounded-md border px-2 py-0.5 font-mono">
                    #{idx + 1}
                  </span>
                  <span className="ii-text-accent font-mono">{field.fieldKey}</span>
                  <span className="ii-text-subtle">
                    · {FORM_FIELD_TYPE_LABELS[field.fieldType]}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Move field up"
                    onClick={() => moveField(idx, -1)}
                    className="ii-text-muted rounded-lg p-1.5 hover:bg-[var(--ii-surface-subtle)]"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move field down"
                    onClick={() => moveField(idx, 1)}
                    className="ii-text-muted rounded-lg p-1.5 hover:bg-[var(--ii-surface-subtle)]"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${field.label}`}
                    onClick={() => removeField(idx)}
                    className="ii-status-danger rounded-lg border p-1.5"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="ii-text-muted block text-xs font-medium">
                  Question Label
                  <input
                    type="text"
                    value={field.label}
                    onChange={e => updateField(idx, { label: e.target.value })}
                    className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>

                <label className="ii-text-muted block text-xs font-medium">
                  Field Key (database &amp; CSV column)
                  <input
                    type="text"
                    value={field.fieldKey}
                    onChange={e =>
                      updateField(idx, {
                        fieldKey: sanitizeFieldKey(e.target.value),
                      })
                    }
                    className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-xs"
                  />
                </label>

                <label className="ii-text-muted block text-xs font-medium">
                  Input Type
                  <select
                    value={field.fieldType}
                    onChange={e =>
                      updateField(idx, {
                        fieldType: e.target.value as FormFieldType,
                      })
                    }
                    className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  >
                    {FORM_FIELD_TYPES.map(t => (
                      <option key={t} value={t}>
                        {FORM_FIELD_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="ii-text-muted block text-xs font-medium">
                  Placeholder
                  <input
                    type="text"
                    value={field.placeholder}
                    onChange={e =>
                      updateField(idx, { placeholder: e.target.value })
                    }
                    className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>

                <label className="ii-text-muted block text-xs font-medium sm:col-span-2">
                  Helper Text
                  <input
                    type="text"
                    value={field.helpText}
                    onChange={e => updateField(idx, { helpText: e.target.value })}
                    className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                  />
                </label>

                {needsOptions && (
                  <label className="ii-text-muted block text-xs font-medium sm:col-span-3">
                    Choices (one option per line)
                    <textarea
                      rows={3}
                      value={field.options.join("\n")}
                      onChange={e =>
                        updateField(idx, {
                          options: e.target.value
                            .split("\n")
                            .map(s => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Option A&#10;Option B"
                      className="ii-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-1 sm:col-span-3">
                  <label className="ii-text flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={field.isRequired}
                      onChange={e =>
                        updateField(idx, { isRequired: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#051E6A] dark:accent-[#CEDAFF]"
                    />
                    <span>Required field</span>
                  </label>

                  {(field.fieldType === "text" ||
                    field.fieldType === "textarea" ||
                    field.fieldType === "phone") && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="ii-text-subtle">Min length:</span>
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        value={field.validationRules.minLength ?? ""}
                        onChange={e =>
                          updateField(idx, {
                            validationRules: {
                              ...field.validationRules,
                              minLength: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            },
                          })
                        }
                        className="ii-input w-20 rounded-lg px-2 py-1 text-xs"
                      />
                      <span className="ii-text-subtle">Max length:</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={field.validationRules.maxLength ?? ""}
                        onChange={e =>
                          updateField(idx, {
                            validationRules: {
                              ...field.validationRules,
                              maxLength: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            },
                          })
                        }
                        className="ii-input w-24 rounded-lg px-2 py-1 text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={addField}>
            <Plus className="h-4 w-4" /> Add Field
          </Btn>
          <Btn
            variant="ghost"
            onClick={() =>
              setFields(
                DEFAULT_COHORT_FORM_FIELDS.map((f, idx) => ({
                  ...f,
                  options: [...f.options],
                  validationRules: { ...f.validationRules },
                  displayOrder: idx + 1,
                })),
              )
            }
          >
            <RotateCcw className="h-4 w-4" /> Load Recommended Fields
          </Btn>
          {state && state.versions.length > 0 && (
            <Btn variant="ghost" onClick={() => setShowHistory(v => !v)}>
              <History className="h-4 w-4" /> Versions ({state.versions.length})
            </Btn>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn
            variant="ghost"
            busy={saving}
            onClick={() => handleSave(false)}
          >
            <Save className="h-4 w-4" /> Save Draft
          </Btn>
          <Btn busy={saving} onClick={() => handleSave(true)}>
            <CheckCircle2 className="h-4 w-4" /> Publish Form Version
          </Btn>
        </div>
      </div>

      {showHistory && state && (
        <div className="ii-border mt-5 space-y-2 border-t pt-4">
          <div className="ii-text-subtle text-xs font-semibold uppercase tracking-wider">
            Form Version History
          </div>
          {state.versions.map(v => (
            <div
              key={v.version.id}
              className="ii-border flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="ii-heading font-mono font-semibold">
                  v{v.version.versionNumber}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 uppercase ${
                    v.version.status === "published"
                      ? "ii-status-success"
                      : v.version.status === "draft"
                        ? "ii-status-info"
                        : "ii-status-neutral"
                  }`}
                >
                  {v.version.status}
                </span>
                <span className="ii-text-muted">
                  {v.fields.length} fields · {v.submissionCount} submission(s)
                </span>
              </div>
              <span className="ii-text-subtle">
                {new Date(v.version.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
