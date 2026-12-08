"use client";

import {
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarDays,
  ExternalLink,
  HelpCircle,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  parsePageSections,
  parseParticipantServices,
} from "@modules/cohorts/actions";
import type {
  CohortAdminDetail,
} from "@modules/cohorts/service";
import type {
  CohortPageSectionItem,
  CohortParticipantServicesConfig,
  CohortStatus,
} from "@src/shared/db/schema/ii";
import {
  COMMON_TIMEZONES,
  formatInCohortTimezone,
  utcToLocalDateTimeInput,
} from "@src/shared/validation/timezone";
import { Area, Btn, Loading, Pick, Section, slugify, Text, Toggle } from "./ui";
import { CohortFormBuilder } from "@/components/admin/CohortFormBuilder";

const STATUS_OPTIONS: [CohortStatus, string][] = [
  ["draft", "Draft (hidden)"],
  ["upcoming", "Upcoming"],
  ["active", "Active"],
  ["completed", "Completed"],
  ["archived", "Archived"],
];

const REG_MODE_OPTIONS: [string, string][] = [
  ["automatic", "Automatic"],
  ["manual", "Manual approval"],
];

const SECTION_LABELS: Record<string, string> = {
  overview: "About / Overview",
  objectives: "Cohort Objectives",
  audience: "Who It Is For",
  eligibility: "Eligibility Criteria",
  delivery: "Delivery Format",
  schedule: "Schedule & Timeline",
  registration: "Registration Callout",
  announcements: "Announcements",
  services: "Participant Services",
  gallery: "Cohort Gallery",
  partners: "Partners, Sponsors & Affiliates",
  people: "Faces of Cohort",
  faqs: "Cohort FAQs",
};

export default function CohortsV2Admin({
  canCreate = true,
  canPublish = true,
}: {
  canCreate?: boolean;
  canPublish?: boolean;
}) {
  const [cohorts, setCohorts] = useState<CohortAdminDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);

  const loadCohorts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/cohorts", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not load cohorts.");
      }
      setCohorts(data.cohorts || []);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load cohorts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCohorts();
  }, [loadCohorts]);

  if (selectedId !== null) {
    const target =
      selectedId === "new"
        ? null
        : cohorts.find(item => item.cohort.id === selectedId) ?? null;

    return (
      <CohortV2Editor
        detail={target}
        canPublish={canPublish}
        onBack={() => setSelectedId(null)}
        onSaved={async createdId => {
          await loadCohorts();
          if (createdId) setSelectedId(createdId);
        }}
      />
    );
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Cohorts Engine
          </div>
          <h2 className="ii-heading font-display mt-2 text-2xl font-semibold sm:text-3xl">
            Cohorts &amp; Configurations
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Manage cohort editions, IANA timezones, section visibility &amp; ordering, participant service gates, announcements, and FAQs.
          </p>
        </div>
        {canCreate && (
          <Btn onClick={() => setSelectedId("new")}>
            <Plus className="h-4 w-4" /> New Cohort
          </Btn>
        )}
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <Loading />
        ) : cohorts.length === 0 ? (
          <div className="ii-border ii-text-subtle rounded-2xl border p-10 text-center text-sm">
            No cohorts found yet.
          </div>
        ) : (
          cohorts.map(item => {
            const { cohort } = item;
            const publicUrl =
              cohort.slug === "1.0" ? "/1.0" : `/cohorts/${cohort.slug}`;
            return (
              <div
                key={cohort.id}
                className="glass flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
                    <span
                      className={`rounded-md border px-2.5 py-0.5 ${
                        cohort.status === "active"
                          ? "ii-status-success"
                          : cohort.status === "upcoming"
                            ? "ii-status-info"
                            : "ii-status-neutral"
                      }`}
                    >
                      {cohort.status}
                    </span>
                    <span className="ii-text-subtle">
                      {cohort.editionLabel || "Cohort"} · {cohort.timezone}
                    </span>
                  </div>
                  <div className="ii-text mt-2 truncate font-semibold">
                    {cohort.title}
                  </div>
                  <div className="ii-text-subtle mt-1 truncate text-xs">
                    {publicUrl} · {formatInCohortTimezone(cohort.startsAt, cohort.timezone)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="ghost" onClick={() => setSelectedId(cohort.id)}>
                    Configure
                  </Btn>
                  {cohort.status !== "draft" && (
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ii-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm"
                    >
                      <span>View</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function CohortV2Editor({
  detail,
  canPublish,
  onBack,
  onSaved,
}: {
  detail: CohortAdminDetail | null;
  canPublish: boolean;
  onBack: () => void;
  onSaved: (createdId?: string) => Promise<void>;
}) {
  const isNew = detail === null;
  const c = detail?.cohort;
  const cfg = detail?.config;
  const tzInitial = c?.timezone || "Africa/Lagos";

  const [title, setTitle] = useState(c?.title ?? "");
  const [slug, setSlug] = useState(c?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [editionLabel, setEditionLabel] = useState(c?.editionLabel ?? "");
  const [theme, setTheme] = useState(c?.theme ?? "");
  const [summary, setSummary] = useState(c?.summary ?? "");
  const [description, setDescription] = useState(c?.description ?? "");
  const [objectivesText, setObjectivesText] = useState(
    (c?.objectives ?? []).join("\n"),
  );
  const [audienceText, setAudienceText] = useState((c?.audience ?? []).join("\n"));
  const [eligibilityText, setEligibilityText] = useState(
    (c?.eligibility ?? []).join("\n"),
  );
  const [deliveryMode, setDeliveryMode] = useState(c?.deliveryMode ?? "Online");
  const [timezone, setTimezone] = useState(tzInitial);
  const [status, setStatus] = useState<CohortStatus>(c?.status ?? "draft");
  const [startsAtLocal, setStartsAtLocal] = useState(
    utcToLocalDateTimeInput(c?.startsAt, tzInitial),
  );
  const [endsAtLocal, setEndsAtLocal] = useState(
    utcToLocalDateTimeInput(c?.endsAt, tzInitial),
  );
  const [registrationOpensAtLocal, setRegistrationOpensAtLocal] = useState(
    utcToLocalDateTimeInput(c?.registrationOpensAt, tzInitial),
  );
  const [registrationClosesAtLocal, setRegistrationClosesAtLocal] = useState(
    utcToLocalDateTimeInput(c?.registrationClosesAt, tzInitial),
  );
  const [coverImageUrl, setCoverImageUrl] = useState(c?.coverImageUrl ?? "");
  const [seoTitle, setSeoTitle] = useState(c?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(c?.seoDescription ?? "");

  const [registrationMode, setRegistrationMode] = useState<"automatic" | "manual">(
    cfg?.registrationMode ?? "automatic",
  );
  const [attendanceEnabled, setAttendanceEnabled] = useState(
    cfg?.attendanceEnabled ?? false,
  );
  const [dpEnabled, setDpEnabled] = useState(cfg?.dpEnabled ?? false);
  const [galleryEnabled, setGalleryEnabled] = useState(cfg?.galleryEnabled ?? false);
  const [partnershipEnabled, setPartnershipEnabled] = useState(
    cfg?.partnershipEnabled ?? true,
  );
  const [certificateReleaseAtLocal, setCertificateReleaseAtLocal] = useState(
    utcToLocalDateTimeInput(cfg?.certificateReleaseAt, tzInitial),
  );
  const [officialGroupLink, setOfficialGroupLink] = useState(
    cfg?.officialGroupLink ?? "",
  );
  const [officialChannelLink, setOfficialChannelLink] = useState(
    cfg?.officialChannelLink ?? "",
  );
  const [services, setServices] = useState<CohortParticipantServicesConfig>(() =>
    parseParticipantServices(cfg?.participantServices),
  );
  const [pageSections, setPageSections] = useState<CohortPageSectionItem[]>(() =>
    parsePageSections(cfg?.pageSections),
  );

  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  const splitLines = (raw: string) =>
    raw
      .split("\n")
      .map(s => s.trim())
      .filter(Boolean);

  const moveSection = (index: number, delta: -1 | 1) => {
    setPageSections(prev => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((item, idx) => ({ ...item, order: idx + 1 }));
    });
  };

  const handleSave = async () => {
    if (!title.trim() || !slug.trim()) {
      toast.error("Title and slug are required.");
      return;
    }
    setBusy(true);
    try {
      const cohortPayload = {
        slug: slug.trim().toLowerCase(),
        title: title.trim(),
        editionLabel: editionLabel.trim(),
        theme: theme.trim(),
        summary: summary.trim(),
        description: description.trim(),
        objectives: splitLines(objectivesText),
        audience: splitLines(audienceText),
        eligibility: splitLines(eligibilityText),
        deliveryMode: deliveryMode.trim(),
        timezone: timezone.trim() || "Africa/Lagos",
        ...(canPublish || isNew ? { status } : {}),
        startsAtLocal: startsAtLocal || null,
        endsAtLocal: endsAtLocal || null,
        registrationOpensAtLocal: registrationOpensAtLocal || null,
        registrationClosesAtLocal: registrationClosesAtLocal || null,
        coverImageUrl: coverImageUrl.trim() || null,
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
      };

      const configPayload = {
        registrationMode,
        attendanceEnabled,
        dpEnabled,
        galleryEnabled,
        partnershipEnabled,
        certificateReleaseAtLocal: certificateReleaseAtLocal || null,
        officialGroupLink: officialGroupLink.trim() || null,
        officialChannelLink: officialChannelLink.trim() || null,
        participantServices: services,
        pageSections,
      };

      if (!c) {
        const res = await fetch("/api/admin/cohorts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "create_cohort",
            payload: cohortPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Failed to create cohort.");
        }
        const createdId = data.cohort.cohort.id as string;
        await fetch("/api/admin/cohorts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            cohortId: createdId,
            configPatch: configPayload,
          }),
        });
        toast.success("Cohort created.");
        await onSaved(createdId);
      } else {
        const res = await fetch("/api/admin/cohorts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            cohortId: c.id,
            cohortPatch: cohortPayload,
            configPatch: configPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Failed to update cohort.");
        }
        toast.success("Cohort saved.");
        await onSaved();
      }
    } catch (e: any) {
      toast.error(e?.message || "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  const addAnnouncement = async () => {
    if (!c || !announcementTitle.trim() || !announcementBody.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "add_announcement",
          cohortId: c.id,
          payload: {
            title: announcementTitle.trim(),
            body: announcementBody.trim(),
            isPublished: true,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      setAnnouncementTitle("");
      setAnnouncementBody("");
      toast.success("Announcement added.");
      await onSaved();
    } catch (e: any) {
      toast.error(e?.message || "Failed to add announcement.");
    } finally {
      setBusy(false);
    }
  };

  const removeAnnouncement = async (announcementId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "delete_announcement",
          announcementId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Announcement removed.");
      await onSaved();
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove announcement.");
    } finally {
      setBusy(false);
    }
  };

  const addFaq = async () => {
    if (!c || !faqQuestion.trim() || !faqAnswer.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "add_faq",
          cohortId: c.id,
          payload: {
            question: faqQuestion.trim(),
            answer: faqAnswer.trim(),
            isPublished: true,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      setFaqQuestion("");
      setFaqAnswer("");
      toast.success("Cohort FAQ added.");
      await onSaved();
    } catch (e: any) {
      toast.error(e?.message || "Failed to add FAQ.");
    } finally {
      setBusy(false);
    }
  };

  const removeFaq = async (faqId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "delete_faq", faqId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("FAQ removed.");
      await onSaved();
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove FAQ.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="ii-text-subtle text-sm transition hover:text-[var(--ii-ink)]"
        >
          ← Back to cohorts
        </button>
        <Btn busy={busy} onClick={handleSave}>
          <Save className="h-4 w-4" /> {isNew ? "Create cohort" : "Save changes"}
        </Btn>
      </div>

      <h2 className="ii-heading font-display text-3xl font-semibold">
        {!c ? "Create New Cohort" : c.title}
      </h2>

      <Section title="Core Details & Content">
        <Text
          label="Title"
          required
          value={title}
          onChange={v => {
            setTitle(v);
            if (!slugTouched) setSlug(slugify(v));
          }}
        />
        <Text
          label="URL Slug"
          required
          value={slug}
          onChange={v => {
            setSlugTouched(true);
            setSlug(v);
          }}
          hint={slug === "1.0" ? "Canonical route: /1.0" : `Route: /cohorts/${slug || "..."}`}
        />
        <Text label="Edition Label" value={editionLabel} onChange={setEditionLabel} placeholder="Edition 1.0" />
        <Text label="Theme" value={theme} onChange={setTheme} placeholder="Learn. Build. Innovate." />
        <Text label="Delivery Mode" value={deliveryMode} onChange={setDeliveryMode} placeholder="Online (Live + Project Labs)" />
        <Text label="Cover Image URL" value={coverImageUrl} onChange={setCoverImageUrl} placeholder="/preview.png or https://..." />
        <div className="sm:col-span-2">
          <Area label="Summary" rows={2} value={summary} onChange={setSummary} />
        </div>
        <div className="sm:col-span-2">
          <Area label="Full Description" rows={5} value={description} onChange={setDescription} />
        </div>
        <Area label="Objectives (one per line)" rows={4} value={objectivesText} onChange={setObjectivesText} />
        <Area label="Target Audience (one per line)" rows={4} value={audienceText} onChange={setAudienceText} />
        <div className="sm:col-span-2">
          <Area label="Eligibility Criteria (one per line)" rows={3} value={eligibilityText} onChange={setEligibilityText} />
        </div>
      </Section>

      <Section title="Lifecycle, Timezone & Schedule">
        <Pick
          label="Lifecycle Status"
          value={status}
          onChange={v => setStatus(v as CohortStatus)}
          options={STATUS_OPTIONS}
        />
        <label className="ii-text-muted block text-sm font-medium">
          IANA Timezone
          <select
            value={COMMON_TIMEZONES.includes(timezone as any) ? timezone : "CUSTOM"}
            onChange={e => {
              if (e.target.value !== "CUSTOM") setTimezone(e.target.value);
            }}
            className="ii-input mt-2 w-full rounded-xl px-4 py-3 text-sm"
          >
            {COMMON_TIMEZONES.map(tz => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
            <option value="CUSTOM">Custom IANA identifier</option>
          </select>
          <input
            type="text"
            value={timezone}
            onChange={e => setTimezone(e.target.value)}
            placeholder="Africa/Lagos"
            className="ii-input mt-2 w-full rounded-xl px-4 py-2 text-xs"
          />
          <span className="ii-text-subtle mt-1 block text-xs font-normal">
            All schedule inputs below are interpreted in {timezone} and stored in UTC.
          </span>
        </label>

        <Text
          label={`Starts at (${timezone})`}
          type="datetime-local"
          value={startsAtLocal}
          onChange={setStartsAtLocal}
          hint="Attendance button stays hidden until this instant is reached."
        />
        <Text
          label={`Ends at (${timezone})`}
          type="datetime-local"
          value={endsAtLocal}
          onChange={setEndsAtLocal}
        />
        <Text
          label={`Registration opens (${timezone})`}
          type="datetime-local"
          value={registrationOpensAtLocal}
          onChange={setRegistrationOpensAtLocal}
        />
        <Text
          label={`Registration closes (${timezone})`}
          type="datetime-local"
          value={registrationClosesAtLocal}
          onChange={setRegistrationClosesAtLocal}
        />
      </Section>

      <Section title="Service Gates & External Links">
        <Pick
          label="Registration Review Mode"
          value={registrationMode}
          onChange={v => setRegistrationMode(v as "automatic" | "manual")}
          options={REG_MODE_OPTIONS}
        />
        <Text
          label={`Certificate release time (${timezone})`}
          type="datetime-local"
          value={certificateReleaseAtLocal}
          onChange={setCertificateReleaseAtLocal}
          hint="Get Certificate button stays hidden before this date/time."
        />
        <Text
          label="Registration CTA Label"
          value={services.registrationLabel}
          onChange={v => setServices(s => ({ ...s, registrationLabel: v }))}
        />
        <div className="space-y-3 pt-2">
          <Toggle
            label="Registration Open"
            checked={services.registrationEnabled}
            onChange={v => setServices(s => ({ ...s, registrationEnabled: v }))}
          />
          <Toggle
            label="Attendance Feature Enabled"
            checked={attendanceEnabled}
            onChange={v => {
              setAttendanceEnabled(v);
              setServices(s => ({ ...s, attendanceVisible: v }));
            }}
          />
          <Toggle
            label="DP Studio Enabled"
            checked={dpEnabled}
            onChange={v => {
              setDpEnabled(v);
              setServices(s => ({ ...s, dpVisible: v }));
            }}
          />
          <Toggle
            label="Certificate Action Visible (after release)"
            checked={services.certificateVisible}
            onChange={v => setServices(s => ({ ...s, certificateVisible: v }))}
          />
          <Toggle
            label="Gallery Enabled"
            checked={galleryEnabled}
            onChange={v => {
              setGalleryEnabled(v);
              setServices(s => ({ ...s, galleryVisible: v }));
            }}
          />
          <Toggle
            label="Partnership Callout Enabled"
            checked={partnershipEnabled}
            onChange={setPartnershipEnabled}
          />
        </div>
        <Text
          label="Official Group Link"
          type="url"
          value={officialGroupLink}
          onChange={setOfficialGroupLink}
        />
        <Text
          label="Official Channel Link"
          type="url"
          value={officialChannelLink}
          onChange={setOfficialChannelLink}
        />
      </Section>

      <section className="glass rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <CalendarDays className="ii-text-accent h-5 w-5" />
          <h3 className="ii-heading font-display font-semibold">
            Cohort Page Section Visibility &amp; Ordering
          </h3>
        </div>
        <p className="ii-text-muted mt-1 text-xs">
          Empty sections are automatically hidden on public pages even if toggled on.
        </p>
        <div className="mt-4 space-y-2">
          {pageSections.map((sec, idx) => {
            const label = SECTION_LABELS[sec.key] ?? sec.key;
            return (
              <div
                key={sec.key}
                className="ii-border flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5"
              >
                <label className="ii-text flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={sec.visible}
                    onChange={e =>
                      setPageSections(prev =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, visible: e.target.checked } : item,
                        ),
                      )
                    }
                    className="h-4 w-4 accent-[#051E6A] dark:accent-[#CEDAFF]"
                  />
                  <span>{label}</span>
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${label} up`}
                    onClick={() => moveSection(idx, -1)}
                    className="ii-text-muted rounded-lg p-1.5 hover:bg-[var(--ii-surface-subtle)]"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${label} down`}
                    onClick={() => moveSection(idx, 1)}
                    className="ii-text-muted rounded-lg p-1.5 hover:bg-[var(--ii-surface-subtle)]"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <Section title="SEO Overrides">
        <div className="sm:col-span-2">
          <Text label="SEO Title" value={seoTitle} onChange={setSeoTitle} />
        </div>
        <div className="sm:col-span-2">
          <Area label="SEO Description" rows={2} value={seoDescription} onChange={setSeoDescription} />
        </div>
      </Section>

      {!isNew && c && (
        <CohortFormBuilder
          cohortId={c.id}
          registrationMode={registrationMode}
          onRegistrationModeChange={setRegistrationMode}
        />
      )}

      {!isNew && detail && (
        <>
          <section className="glass rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Bell className="ii-text-accent h-5 w-5" />
              <h3 className="ii-heading font-display font-semibold">
                Cohort Announcements
              </h3>
            </div>
            <div className="mt-4 space-y-2">
              {detail.announcements.map(a => (
                <div
                  key={a.id}
                  className="ii-border flex items-start justify-between gap-3 rounded-xl border p-3"
                >
                  <div>
                    <div className="ii-text text-sm font-semibold">{a.title}</div>
                    <p className="ii-text-muted mt-1 text-xs">{a.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAnnouncement(a.id)}
                    className="ii-status-danger rounded-lg border p-1.5"
                    aria-label="Delete announcement"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Text
                label="Announcement Title"
                value={announcementTitle}
                onChange={setAnnouncementTitle}
              />
              <div className="sm:col-span-2">
                <Area
                  label="Announcement Body"
                  rows={2}
                  value={announcementBody}
                  onChange={setAnnouncementBody}
                />
              </div>
              <div>
                <Btn busy={busy} onClick={addAnnouncement}>
                  <Plus className="h-4 w-4" /> Add Announcement
                </Btn>
              </div>
            </div>
          </section>

          <section className="glass rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <HelpCircle className="ii-text-accent h-5 w-5" />
              <h3 className="ii-heading font-display font-semibold">
                Cohort-Specific FAQs
              </h3>
            </div>
            <div className="mt-4 space-y-2">
              {detail.faqs.map(f => (
                <div
                  key={f.id}
                  className="ii-border flex items-start justify-between gap-3 rounded-xl border p-3"
                >
                  <div>
                    <div className="ii-text text-sm font-semibold">{f.question}</div>
                    <p className="ii-text-muted mt-1 text-xs">{f.answer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFaq(f.id)}
                    className="ii-status-danger rounded-lg border p-1.5"
                    aria-label="Delete FAQ"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-3">
              <Text label="Question" value={faqQuestion} onChange={setFaqQuestion} />
              <Area label="Answer" rows={2} value={faqAnswer} onChange={setFaqAnswer} />
              <div>
                <Btn busy={busy} onClick={addFaq}>
                  <Plus className="h-4 w-4" /> Add Cohort FAQ
                </Btn>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
