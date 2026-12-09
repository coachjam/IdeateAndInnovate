"use client";

import { Archive, CheckCircle2, Clock, Layers, Radio } from "lucide-react";
import { useMemo, useState } from "react";
import type { CohortPublicCard } from "@modules/cohorts/service";
import { CohortCard } from "@/components/public/CohortCard";

const DIRECTORY_TABS = [
  { key: "ALL", label: "All cohorts", icon: Layers },
  { key: "upcoming", label: "Upcoming", icon: Clock },
  { key: "active", label: "Active", icon: Radio },
  { key: "completed", label: "Completed", icon: CheckCircle2 },
  { key: "archived", label: "Archived", icon: Archive },
] as const;

export default function CohortsDirectory({
  cohorts,
}: {
  cohorts: CohortPublicCard[];
}) {
  const [statusFilter, setStatusFilter] =
    useState<(typeof DIRECTORY_TABS)[number]["key"]>("ALL");

  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: cohorts.length };
    for (const item of cohorts) {
      map[item.cohort.status] = (map[item.cohort.status] ?? 0) + 1;
    }
    return map;
  }, [cohorts]);

  const visible = useMemo(() => {
    if (statusFilter === "ALL") return cohorts;
    return cohorts.filter(item => item.cohort.status === statusFilter);
  }, [cohorts, statusFilter]);

  return (
    <section className="py-6 sm:py-14">
      <div className="max-w-2xl">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          Programmes &amp; Editions
        </div>
        <h1 className="ii-heading font-display mt-2.5 text-2xl font-semibold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">
          Ideate &amp; Innovate Cohorts
        </h1>
        <p className="ii-text-muted mt-3 text-sm leading-7 sm:mt-4 sm:text-base">
          Explore active, upcoming, and completed cohort editions — each designed to help secondary-school students and young creatives understand technology, build real projects, and grow through mentorship.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 sm:mt-8" role="tablist" aria-label="Filter cohorts by status">
        {DIRECTORY_TABS.map(tab => {
          const Icon = tab.icon;
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition sm:gap-2 sm:px-4 sm:text-sm ${
                active ? "ii-btn-primary" : "ii-btn-secondary"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span className="opacity-70">{counts[tab.key] ?? 0}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        {visible.length === 0 ? (
          <div className="glass rounded-3xl p-10 text-center">
            <p className="ii-text-muted text-sm">
              No cohorts match this status yet. Explore another status tab or check back soon.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {visible.map(item => (
              <CohortCard key={item.cohort.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
