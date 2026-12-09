"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { CohortAdminDetail } from "@modules/cohorts/service";
import type { IiSiteFaq, IiSiteSettings } from "@src/shared/db/schema/ii";
import { Area, Btn, Loading, Pick, Section, Text, Toggle } from "./ui";

export default function SiteContentV2Admin() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cohorts, setCohorts] = useState<CohortAdminDetail[]>([]);
  const [faqs, setFaqs] = useState<IiSiteFaq[]>([]);

  const [featuredCohortId, setFeaturedCohortId] = useState("");
  const [heroHeadline, setHeroHeadline] = useState("");
  const [heroSubheadline, setHeroSubheadline] = useState("");
  const [aboutShortText, setAboutShortText] = useState("");
  const [aurelithWebsiteUrl, setAurelithWebsiteUrl] = useState("");
  const [aurelianCommunityUrl, setAurelianCommunityUrl] = useState("");
  const [aurelithSocialLinks, setAurelithSocialLinks] = useState<Array<{ label: string; url: string }>>([]);
  const [newSocialLabel, setNewSocialLabel] = useState("");
  const [newSocialUrl, setNewSocialUrl] = useState("");

  // FAQ form
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqCategory, setFaqCategory] = useState("General");
  const [faqPublished, setFaqPublished] = useState(true);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const [contentRes, cohortsRes] = await Promise.all([
        fetch("/api/admin/content", { credentials: "include" }),
        fetch("/api/admin/cohorts", { credentials: "include" }),
      ]);
      const data = await contentRes.json();
      if (!contentRes.ok || !data.ok) {
        throw new Error(data.error || "Failed to load site content.");
      }
      const s = data.settings as IiSiteSettings;
      setFeaturedCohortId(s.featuredCohortId ?? "");
      setHeroHeadline(s.heroHeadline ?? "");
      setHeroSubheadline(s.heroSubheadline ?? "");
      setAboutShortText(s.aboutShortText ?? "");
      setAurelithWebsiteUrl(s.aurelithWebsiteUrl ?? "");
      setAurelianCommunityUrl(s.aurelianCommunityUrl ?? "");
      setAurelithSocialLinks(Array.isArray(s.aurelithSocialLinks) ? s.aurelithSocialLinks : []);
      setFaqs(data.faqs || []);

      if (cohortsRes.ok) {
        const cData = await cohortsRes.json();
        setCohorts(cData.cohorts || []);
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to load site content.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const saveContent = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          featuredCohortId: featuredCohortId || null,
          heroHeadline: heroHeadline.trim(),
          heroSubheadline: heroSubheadline.trim(),
          aboutShortText: aboutShortText.trim(),
          aurelithWebsiteUrl: aurelithWebsiteUrl.trim(),
          aurelianCommunityUrl: aurelianCommunityUrl.trim(),
          aurelithSocialLinks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Site content saved.");
      await loadContent();
    } catch (e: any) {
      toast.error(e?.message || "Could not save site content.");
    } finally {
      setBusy(false);
    }
  };

  const addFaq = async () => {
    if (!faqQuestion.trim() || !faqAnswer.trim()) {
      return toast.error("Question and answer are required.");
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          question: faqQuestion.trim(),
          answer: faqAnswer.trim(),
          category: faqCategory.trim() || "General",
          displayOrder: faqs.length,
          isPublished: faqPublished,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("FAQ saved.");
      setFaqQuestion("");
      setFaqAnswer("");
      await loadContent();
    } catch (e: any) {
      toast.error(e?.message || "Could not add FAQ.");
    } finally {
      setBusy(false);
    }
  };

  const deleteFaq = async (faqId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ faqId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("FAQ removed.");
      await loadContent();
    } catch (e: any) {
      toast.error(e?.message || "Could not remove FAQ.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Site Content
          </div>
          <h2 className="ii-heading font-display mt-2 text-2xl font-semibold sm:text-3xl">
            Homepage, Ecosystem Links &amp; FAQs
          </h2>
          <p className="ii-text-muted mt-1 text-sm">
            Control hero messaging, featured cohort spotlight, official Aurelith &amp; Aurelian Community URLs, and platform FAQs.
          </p>
        </div>
        <Btn busy={busy} onClick={saveContent}>
          <Save className="h-4 w-4" /> Save Site Content
        </Btn>
      </div>

      <Section title="Homepage & Featured Cohort">
        <div className="sm:col-span-2">
          <Pick
            label="Featured Cohort"
            value={featuredCohortId}
            onChange={setFeaturedCohortId}
            options={[
              ["", "Auto (first published cohort)"],
              ...cohorts.map(c => [c.cohort.id, c.cohort.title] as [string, string]),
            ]}
          />
        </div>
        <div className="sm:col-span-2">
          <Text label="Hero Headline" value={heroHeadline} onChange={setHeroHeadline} />
        </div>
        <div className="sm:col-span-2">
          <Area label="Hero Subheadline" rows={2} value={heroSubheadline} onChange={setHeroSubheadline} />
        </div>
        <div className="sm:col-span-2">
          <Area label="About Short Text" rows={3} value={aboutShortText} onChange={setAboutShortText} />
        </div>
      </Section>

      <Section title="Verified Ecosystem Links">
        <Text
          label="Official Aurelith Website URL"
          value={aurelithWebsiteUrl}
          onChange={setAurelithWebsiteUrl}
          placeholder="https://aurelith.com"
          hint="Always opens externally. Domains without https:// are automatically normalized to https://."
        />
        <Text
          label="Official Aurelian Community URL"
          value={aurelianCommunityUrl}
          onChange={setAurelianCommunityUrl}
          placeholder="https://community.aurelith.com"
          hint="Always opens externally. Domains without https:// are automatically normalized to https://."
        />
        <div className="sm:col-span-2 space-y-3 pt-2">
          <div className="ii-text-muted text-xs font-medium">Official Aurelith Social Links</div>
          {aurelithSocialLinks.length > 0 && (
            <div className="space-y-2">
              {aurelithSocialLinks.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="ii-border flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="ii-heading font-semibold">{item.label}:</span>{" "}
                    <span className="ii-text-muted">{item.url}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAurelithSocialLinks(prev => prev.filter((_, i) => i !== idx))
                    }
                    className="ii-status-danger rounded-lg border px-2 py-1 text-[11px] font-semibold"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
            <Text
              label="Platform Label"
              value={newSocialLabel}
              onChange={setNewSocialLabel}
              placeholder="e.g. LinkedIn or X"
            />
            <Text
              label="Social Profile URL"
              value={newSocialUrl}
              onChange={setNewSocialUrl}
              placeholder="https://linkedin.com/company/aurelith"
            />
            <button
              type="button"
              onClick={() => {
                if (!newSocialLabel.trim() || !newSocialUrl.trim()) {
                  return toast.error("Enter both platform label and URL.");
                }
                setAurelithSocialLinks(prev => [
                  ...prev,
                  { label: newSocialLabel.trim(), url: newSocialUrl.trim() },
                ]);
                setNewSocialLabel("");
                setNewSocialUrl("");
              }}
              className="ii-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Add Social
            </button>
          </div>
        </div>
      </Section>

      <section className="glass rounded-2xl p-5 sm:p-6">
        <h3 className="ii-heading font-display font-semibold">Global Platform FAQs</h3>
        <div className="mt-4 space-y-2">
          {faqs.map(faq => (
            <div
              key={faq.id}
              className="ii-border flex items-start justify-between gap-3 rounded-xl border p-3.5"
            >
              <div>
                <div className="ii-text-subtle text-[11px] font-semibold uppercase tracking-wider">
                  {faq.category} · {faq.isPublished ? "Published" : "Draft"}
                </div>
                <div className="ii-text mt-1 text-sm font-semibold">{faq.question}</div>
                <p className="ii-text-muted mt-1 text-xs leading-5">{faq.answer}</p>
              </div>
              <button
                type="button"
                onClick={() => deleteFaq(faq.id)}
                className="ii-status-danger rounded-lg border p-1.5"
                aria-label="Delete FAQ"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Text label="Question" value={faqQuestion} onChange={setFaqQuestion} />
          <Text label="Category" value={faqCategory} onChange={setFaqCategory} />
          <div className="sm:col-span-2">
            <Area label="Answer" rows={3} value={faqAnswer} onChange={setFaqAnswer} />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
            <Toggle
              label="Publish immediately"
              checked={faqPublished}
              onChange={setFaqPublished}
            />
            <Btn busy={busy} onClick={addFaq}>
              <Plus className="h-4 w-4" /> Add FAQ
            </Btn>
          </div>
        </div>
      </section>
    </div>
  );
}
