import { ArrowRight, CalendarDays, Globe, UserPlus } from "lucide-react";
import Link from "next/link";
import type { CohortPublicCard } from "@modules/cohorts/service";
import { formatInCohortTimezone } from "@src/shared/validation/timezone";

export const COHORT_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  active: "Active",
  completed: "Completed",
  archived: "Archived",
};

export const COHORT_STATUS_CLASS: Record<string, string> = {
  draft: "ii-status-neutral",
  upcoming: "ii-status-info",
  active: "ii-status-success",
  completed: "ii-status-neutral",
  archived: "ii-status-neutral",
};

export function CohortCard({ item }: { item: CohortPublicCard }) {
  const { cohort, actions } = item;
  const href = cohort.slug === "1.0" ? "/1.0" : `/cohorts/${cohort.slug}`;
  const statusLabel = COHORT_STATUS_LABEL[cohort.status] ?? cohort.status;
  const statusClass = COHORT_STATUS_CLASS[cohort.status] ?? "ii-status-neutral";

  return (
    <article className="glass group flex flex-col overflow-hidden rounded-3xl transition hover:border-[var(--ii-accent-ink)]">
      <Link href={href} className="flex flex-1 flex-col">
        {cohort.coverImageUrl && (
          <img
            src={cohort.coverImageUrl}
            alt={cohort.title}
            loading="lazy"
            className="h-44 w-full object-cover"
          />
        )}
        <div className="flex flex-1 flex-col p-6 pb-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em]">
            <span className={`rounded-md border px-2.5 py-1 ${statusClass}`}>
              {statusLabel}
            </span>
            {cohort.editionLabel && (
              <span className="ii-text-subtle">{cohort.editionLabel}</span>
            )}
          </div>

          <h3 className="ii-heading font-display mt-3 text-xl font-semibold leading-snug">
            {cohort.title}
          </h3>

          {cohort.theme && (
            <p className="ii-text-accent mt-1 text-xs font-medium">{cohort.theme}</p>
          )}

          {cohort.summary && (
            <p className="ii-text-muted mt-3 line-clamp-3 text-sm leading-6">
              {cohort.summary}
            </p>
          )}

          <div className="ii-text-muted mt-auto space-y-1.5 pt-5 text-xs">
            <div className="flex items-center gap-2">
              <CalendarDays className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formatInCohortTimezone(cohort.startsAt, cohort.timezone)}</span>
            </div>
            {cohort.deliveryMode && (
              <div className="flex items-center gap-2">
                <Globe className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{cohort.deliveryMode}</span>
              </div>
            )}
          </div>
        </div>
      </Link>

      <div className="flex flex-wrap gap-2 px-6 pb-6 pt-1">
        <Link
          href={href}
          className="ii-btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
        >
          <span>View cohort</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {actions.canRegister && (
          <Link
            href={
              cohort.slug === "1.0"
                ? "/1.0/register"
                : `/cohorts/${encodeURIComponent(cohort.slug)}/register`
            }
            className="ii-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Register</span>
          </Link>
        )}
      </div>
    </article>
  );
}
