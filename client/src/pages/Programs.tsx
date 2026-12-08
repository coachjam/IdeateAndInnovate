"use client";

import { CheckCircle2, Clock, Loader2, Radio } from "lucide-react";
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { ProgramCard, type ProgramSummary } from "@/components/programs/ProgramCard";
import { TYPE_LABEL } from "@/components/programs/format";

const TABS = [
  { key: "UPCOMING", label: "Upcoming", icon: Clock },
  { key: "ONGOING", label: "Ongoing", icon: Radio },
  { key: "COMPLETED", label: "Completed", icon: CheckCircle2 },
] as const;

export default function Programs({
  initialPrograms,
  initialFeatured,
}: {
  initialPrograms?: ProgramSummary[];
  initialFeatured?: ProgramSummary | null;
}) {
  const query = trpc.public.programs.useQuery(undefined, {
    initialData: initialPrograms as any,
  });
  const settingsQuery = trpc.public.siteSettings.useQuery(undefined, {
    initialData: initialFeatured !== undefined
      ? {
          heroHeadline: null,
          heroSubheadline: null,
          aboutShortText: null,
          featuredProgram: initialFeatured as any,
        }
      : undefined,
  });
  const featured = settingsQuery.data?.featuredProgram ?? initialFeatured ?? null;
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("UPCOMING");
  const [type, setType] = useState("ALL");

  const all = useMemo(() => query.data ?? initialPrograms ?? [], [query.data, initialPrograms]);
  const counts = useMemo(
    () => Object.fromEntries(TABS.map(t => [t.key, all.filter(p => p.status === t.key).length])),
    [all],
  );
  const types = useMemo(() => Array.from(new Set(all.map(p => p.type))), [all]);
  const visible = useMemo(() => {
    const rows = all.filter(p => p.status === tab && (type === "ALL" || p.type === type));
    const time = (d: Date | string | null) => (d ? new Date(d).getTime() : Number.MAX_SAFE_INTEGER);
    return [...rows].sort((a, b) =>
      tab === "COMPLETED" ? time(b.startAt) - time(a.startAt) : time(a.startAt) - time(b.startAt),
    );
  }, [all, tab, type]);

  return (
    <section className="py-10 sm:py-14">
      <h1 className="ii-heading font-display text-4xl font-semibold tracking-tight sm:text-5xl">Cohorts</h1>
      <p className="ii-text-muted mt-3 max-w-xl">
        Cohorts, webinars, workshops and challenges for students and young creatives. Select one or more cohorts to register.
      </p>
      {!query.isLoading && !query.error && all.every(p => !p.registrationOpen) && (
        <p role="status" className="ii-surface-subtle ii-border ii-text-muted mt-5 max-w-xl rounded-xl border px-4 py-3 text-sm">
          Registration is currently unavailable — no cohorts are open right now.
        </p>
      )}
      {featured && featured.status !== "COMPLETED" && (
        <div className="mt-8">
          <div className="ii-text-accent mb-3 text-xs font-semibold uppercase tracking-[.18em]">Featured</div>
          <ProgramCard program={featured} />
        </div>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-2" role="tablist">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${tab === t.key ? "ii-btn-primary" : "ii-btn-secondary"}`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.label}</span>
              <span className="opacity-70">{counts[t.key] ?? 0}</span>
            </button>
          );
        })}
        {types.length > 1 && (
          <select
            value={type}
            onChange={e => setType(e.target.value)}
            aria-label="Filter by type"
            className="ii-input ml-auto rounded-xl px-4 py-2 text-sm"
          >
            <option value="ALL">All types</option>
            {types.map(t => (
              <option key={t} value={t}>
                {TYPE_LABEL[t] ?? t}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="mt-8">
        {query.isLoading && !all.length ? (
          <div className="flex justify-center py-20">
            <Loader2 className="ii-text-accent h-6 w-6 animate-spin" />
          </div>
        ) : query.error ? (
          <p className="ii-text-subtle py-16 text-center">
            {/out of date/.test(query.error.message)
              ? query.error.message
              : "Couldn't load cohorts. Please refresh."}
          </p>
        ) : visible.length === 0 ? (
          <p className="ii-text-subtle py-16 text-center">Nothing here yet — check back soon.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {visible.map(p => (
              <ProgramCard key={p.id} program={p} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
