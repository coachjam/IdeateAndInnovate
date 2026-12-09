import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  ExternalLink,
  Globe,
  Handshake,
  Images,
  Layers,
  Target,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { CohortPublicDetail } from "@modules/cohorts/service";
import type { CohortSectionKey } from "@src/shared/db/schema/ii";
import { formatInCohortTimezone } from "@src/shared/validation/timezone";
import { normalizeExternalUrl } from "@src/shared/validation/url";
import { COHORT_STATUS_CLASS, COHORT_STATUS_LABEL } from "@/components/public/CohortCard";
import { FaqAccordion } from "@/components/public/FaqAccordion";

const PERSON_CATEGORY_LABELS: Record<string, string> = {
  speaker: "Speaker",
  host: "Host",
  contributor: "Contributor",
  special_guest: "Special Guest",
  iconic_face: "Iconic Face",
};

const ORG_CATEGORY_LABELS: Record<string, string> = {
  partner: "Partner",
  sponsor: "Sponsor",
  affiliate: "Affiliate",
};

export function CohortDetailView({
  detail,
  backHref = "/cohorts",
  backLabel = "All cohorts",
}: {
  detail: CohortPublicDetail;
  backHref?: string;
  backLabel?: string;
}) {
  const { cohort, config, actions, announcements, faqs, people, organisations, visibleSections } =
    detail;
  const statusLabel = COHORT_STATUS_LABEL[cohort.status] ?? cohort.status;
  const statusClass = COHORT_STATUS_CLASS[cohort.status] ?? "ii-status-neutral";

  const renderSection = (key: CohortSectionKey) => {
    switch (key) {
      case "overview":
        return (
          <section key="overview" className="mt-10">
            <h2 className="ii-heading font-display text-2xl font-semibold">
              About this cohort
            </h2>
            {cohort.summary && (
              <p className="ii-text mt-3 max-w-3xl text-base leading-7">
                {cohort.summary}
              </p>
            )}
            {cohort.description && (
              <div className="ii-text-muted mt-4 max-w-3xl space-y-4 text-sm leading-7">
                {cohort.description
                  .split(/\n+/)
                  .map(line => line.trim())
                  .filter(Boolean)
                  .map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
              </div>
            )}
          </section>
        );

      case "objectives":
        return (
          <section key="objectives" className="mt-10">
            <div className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-2.5">
                <Target className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <h2 className="ii-heading font-display text-2xl font-semibold">
                  Cohort objectives
                </h2>
              </div>
              <ul className="ii-text-muted mt-5 grid gap-3 sm:grid-cols-2">
                {cohort.objectives.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-6">
                    <CheckCircle2
                      className="ii-text-accent mt-1 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );

      case "audience":
        return (
          <section key="audience" className="mt-10">
            <div className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-2.5">
                <Users className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <h2 className="ii-heading font-display text-2xl font-semibold">
                  Who it is for
                </h2>
              </div>
              <ul className="ii-text-muted mt-4 space-y-2.5 text-sm leading-6">
                {cohort.audience.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <CheckCircle2
                      className="ii-text-accent mt-1 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );

      case "eligibility":
        return (
          <section key="eligibility" className="mt-10">
            <div className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <h2 className="ii-heading font-display text-2xl font-semibold">
                  Eligibility criteria
                </h2>
              </div>
              <ul className="ii-text-muted mt-4 space-y-2.5 text-sm leading-6">
                {cohort.eligibility.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <CheckCircle2
                      className="ii-text-accent mt-1 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );

      case "delivery":
        return (
          <section key="delivery" className="mt-10">
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center gap-2.5">
                <Globe className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <h2 className="ii-heading font-display text-xl font-semibold">
                  Delivery format
                </h2>
              </div>
              <p className="ii-text-muted mt-3 text-sm leading-7">
                {cohort.deliveryMode} · Official timezone: {cohort.timezone}
              </p>
            </div>
          </section>
        );

      case "schedule":
        return (
          <section key="schedule" className="mt-10">
            <div className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <h2 className="ii-heading font-display text-2xl font-semibold">
                  Schedule &amp; timeline
                </h2>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {cohort.startsAt && (
                  <div className="ii-surface-subtle ii-border rounded-2xl border p-4">
                    <div className="ii-text-subtle text-xs uppercase tracking-wider">
                      Cohort starts
                    </div>
                    <div className="ii-text mt-1 text-sm font-medium">
                      {formatInCohortTimezone(cohort.startsAt, cohort.timezone)}
                    </div>
                  </div>
                )}
                {cohort.endsAt && (
                  <div className="ii-surface-subtle ii-border rounded-2xl border p-4">
                    <div className="ii-text-subtle text-xs uppercase tracking-wider">
                      Cohort concludes
                    </div>
                    <div className="ii-text mt-1 text-sm font-medium">
                      {formatInCohortTimezone(cohort.endsAt, cohort.timezone)}
                    </div>
                  </div>
                )}
                {cohort.registrationOpensAt && (
                  <div className="ii-surface-subtle ii-border rounded-2xl border p-4">
                    <div className="ii-text-subtle text-xs uppercase tracking-wider">
                      Registration opens
                    </div>
                    <div className="ii-text mt-1 text-sm font-medium">
                      {formatInCohortTimezone(cohort.registrationOpensAt, cohort.timezone)}
                    </div>
                  </div>
                )}
                {cohort.registrationClosesAt && (
                  <div className="ii-surface-subtle ii-border rounded-2xl border p-4">
                    <div className="ii-text-subtle text-xs uppercase tracking-wider">
                      Registration closes
                    </div>
                    <div className="ii-text mt-1 text-sm font-medium">
                      {formatInCohortTimezone(cohort.registrationClosesAt, cohort.timezone)}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case "registration":
        return (
          <section key="registration" id="register" className="mt-10 scroll-mt-6">
            <div className="glass rounded-3xl p-6 sm:p-8">
              <h2 className="ii-heading font-display text-2xl font-semibold">
                {actions.canRegister ? "Register for this cohort" : "Registration status"}
              </h2>
              {actions.canRegister ? (
                <>
                  <p className="ii-text-muted mt-2 max-w-2xl text-sm leading-6">
                    Complete your cohort registration to receive onboarding details and official cohort updates.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link
                      href={
                        cohort.slug === "1.0"
                          ? "/1.0/register"
                          : `/cohorts/${encodeURIComponent(cohort.slug)}/register`
                      }
                      className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>{actions.registrationLabel}</span>
                    </Link>
                    {config?.partnershipEnabled && (
                      <Link
                        href="/partner"
                        className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
                      >
                        <Handshake className="h-4 w-4" aria-hidden="true" />
                        <span>Partner with this cohort</span>
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-3 space-y-4">
                  <p className="ii-text-muted text-sm leading-6">
                    {actions.registrationClosedReason ||
                      "Registration is not currently open for this cohort."}
                  </p>
                  {(() => {
                    const groupHref = normalizeExternalUrl(config?.officialGroupLink);
                    const channelHref = normalizeExternalUrl(config?.officialChannelLink);
                    if (!groupHref && !channelHref) return null;
                    return (
                      <div className="flex flex-wrap gap-3">
                        {groupHref && (
                          <a
                            href={groupHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                          >
                            <span>Official Cohort Group</span>
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                        {channelHref && (
                          <a
                            href={channelHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                          >
                            <span>Official Cohort Channel</span>
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </section>
        );

      case "announcements":
        return (
          <section key="announcements" className="mt-10">
            <div className="flex items-center gap-2.5">
              <Bell className="ii-text-accent h-5 w-5" aria-hidden="true" />
              <h2 className="ii-heading font-display text-2xl font-semibold">
                Cohort announcements
              </h2>
            </div>
            <div className="mt-5 space-y-3">
              {announcements.map(announcement => (
                <div key={announcement.id} className="glass rounded-2xl p-5">
                  <div className="ii-heading font-display text-base font-semibold">
                    {announcement.title}
                  </div>
                  <p className="ii-text-muted mt-2 text-sm leading-6">
                    {announcement.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );

      case "services":
        return (
          <section key="services" className="mt-10">
            <div className="flex items-center gap-2.5">
              <Layers className="ii-text-accent h-5 w-5" aria-hidden="true" />
              <h2 className="ii-heading font-display text-2xl font-semibold">
                Participant services
              </h2>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {actions.showAttendance && (
                <Link
                  href={
                    cohort.slug === "1.0"
                      ? "/1.0/attendance"
                      : `/cohorts/${encodeURIComponent(cohort.slug)}/attendance`
                  }
                  className="glass group block rounded-2xl p-5 transition hover:border-[var(--ii-accent)]"
                >
                  <ClipboardCheck className="ii-text-accent h-5 w-5" aria-hidden="true" />
                  <h3 className="ii-heading font-display mt-3 text-base font-semibold">
                    Attendance
                  </h3>
                  <p className="ii-text-muted mt-1 text-xs leading-6">
                    Session attendance check-in is active for this cohort.
                  </p>
                  <span className="ii-text-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold group-hover:underline">
                    <span>Open check-in sheet</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              )}
              {actions.showDp && (
                <Link
                  href={
                    cohort.slug === "1.0"
                      ? "/1.0/dp"
                      : `/cohorts/${encodeURIComponent(cohort.slug)}/dp`
                  }
                  className="glass group block rounded-2xl p-5 transition hover:border-[var(--ii-accent)]"
                >
                  <Camera className="ii-text-accent h-5 w-5" aria-hidden="true" />
                  <h3 className="ii-heading font-display mt-3 text-base font-semibold">
                    Cohort DP
                  </h3>
                  <p className="ii-text-muted mt-1 text-xs leading-6">
                    Create and download your official cohort display picture.
                  </p>
                  <span className="ii-text-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold group-hover:underline">
                    <span>Open DP Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              )}
              {actions.showCertificate && (
                <Link
                  href={
                    cohort.slug === "1.0"
                      ? "/1.0/certificate"
                      : `/cohorts/${encodeURIComponent(cohort.slug)}/certificate`
                  }
                  className="glass group block rounded-2xl p-5 transition hover:border-[var(--ii-accent)]"
                >
                  <Award className="ii-text-accent h-5 w-5" aria-hidden="true" />
                  <h3 className="ii-heading font-display mt-3 text-base font-semibold">
                    Get Certificate
                  </h3>
                  <p className="ii-text-muted mt-1 text-xs leading-6">
                    Retrieve and download your official completion certificate.
                  </p>
                  <span className="ii-text-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold group-hover:underline">
                    <span>Retrieve certificate</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              )}
            </div>
          </section>
        );

      case "gallery":
        return (
          <section key="gallery" className="mt-10">
            <div className="flex items-center gap-2.5">
              <Images className="ii-text-accent h-5 w-5" aria-hidden="true" />
              <h2 className="ii-heading font-display text-2xl font-semibold">
                Cohort highlights
              </h2>
            </div>
          </section>
        );

      case "partners":
        return (
          <section key="partners" className="mt-10">
            <div className="flex items-center gap-2.5">
              <Building2 className="ii-text-accent h-5 w-5" aria-hidden="true" />
              <h2 className="ii-heading font-display text-2xl font-semibold">
                Partners, sponsors &amp; affiliates
              </h2>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {organisations.map(entry => (
                <div key={entry.organisation.id} className="glass rounded-2xl p-5">
                  {entry.organisation.logoAssetUrl && (
                    <img
                      src={entry.organisation.logoAssetUrl}
                      alt={entry.organisation.officialName}
                      loading="lazy"
                      className="mb-3 h-12 w-auto max-w-full rounded-lg object-contain"
                    />
                  )}
                  <div className="ii-heading font-display text-base font-semibold">
                    {entry.organisation.officialName}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {entry.roles.map(role => (
                      <span
                        key={role.assignmentId}
                        className="ii-surface-subtle ii-border ii-text-accent rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider"
                      >
                        {role.roleTitle || ORG_CATEGORY_LABELS[role.category] || role.category}
                      </span>
                    ))}
                  </div>
                  {entry.organisation.approvedDescription && (
                    <p className="ii-text-muted mt-3 text-xs leading-6">
                      {entry.organisation.approvedDescription}
                    </p>
                  )}
                  {(() => {
                    const orgHref = normalizeExternalUrl(entry.organisation.websiteUrl);
                    if (!orgHref) return null;
                    return (
                      <a
                        href={orgHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ii-text-accent mt-3 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                      >
                        <span>Visit website</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    );
                  })()}
                </div>
              ))}
            </div>
          </section>
        );

      case "people":
        return (
          <section key="people" className="mt-10">
            <div className="flex items-center gap-2.5">
              <Users className="ii-text-accent h-5 w-5" aria-hidden="true" />
              <h2 className="ii-heading font-display text-2xl font-semibold">
                Faces of this cohort
              </h2>
            </div>
            <p className="ii-text-muted mt-2 text-sm">
              Speakers, hosts, special guests, contributors, and mentors participating in this edition.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {people.map(entry => {
                const topics = entry.roles
                  .map(r => r.sessionTopic.trim())
                  .filter(Boolean);
                return (
                  <div key={entry.person.id} className="glass rounded-2xl p-5">
                    <div className="flex items-start gap-3.5">
                      {entry.person.portraitAssetUrl ? (
                        <img
                          src={entry.person.portraitAssetUrl}
                          alt={entry.person.fullName}
                          loading="lazy"
                          className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                        />
                      ) : (
                        <div className="ii-surface-subtle ii-border ii-heading font-display grid h-16 w-16 shrink-0 place-items-center rounded-2xl border text-lg font-semibold">
                          {entry.person.fullName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="ii-heading font-display text-base font-semibold leading-snug">
                          {entry.person.fullName}
                        </div>
                        {entry.person.roleDesignation && (
                          <div className="ii-text-subtle mt-0.5 text-xs">
                            {entry.person.roleDesignation}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {entry.roles.map(role => (
                        <span
                          key={role.assignmentId}
                          className="ii-surface-subtle ii-border ii-text-accent rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider"
                        >
                          {role.roleTitle ||
                            PERSON_CATEGORY_LABELS[role.category] ||
                            role.category}
                        </span>
                      ))}
                    </div>

                    {topics.length > 0 && (
                      <div className="ii-text mt-3 text-xs font-medium">
                        Session: {topics.join(" · ")}
                      </div>
                    )}

                    {entry.person.bio && (
                      <p className="ii-text-muted mt-2 text-xs leading-6">
                        {entry.person.bio}
                      </p>
                    )}

                    {(() => {
                      const personWebsite = normalizeExternalUrl(entry.person.websiteUrl);
                      const validSocials = entry.person.socialLinks
                        .map(link => ({
                          label: link.label,
                          url: normalizeExternalUrl(link.url),
                        }))
                        .filter((link): link is { label: string; url: string } => Boolean(link.url));
                      if (!personWebsite && validSocials.length === 0) return null;
                      return (
                        <div className="mt-3 flex flex-wrap gap-3 text-xs">
                          {personWebsite && (
                            <a
                              href={personWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ii-text-accent inline-flex items-center gap-1 hover:underline"
                            >
                              <span>Website</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          {validSocials.map((link, idx) => (
                            <a
                              key={idx}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ii-text-accent inline-flex items-center gap-1 hover:underline"
                            >
                              <span>{link.label}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </section>
        );

      case "faqs":
        return (
          <section key="faqs" className="mt-10">
            <h2 className="ii-heading font-display mb-5 text-2xl font-semibold">
              Cohort FAQs
            </h2>
            <FaqAccordion items={faqs} />
          </section>
        );
    }
  };

  return (
    <article className="py-6 sm:py-12">
      <Link
        href={backHref}
        className="ii-text-subtle inline-flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)] sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      {cohort.coverImageUrl && (
        <img
          src={cohort.coverImageUrl}
          alt={cohort.title}
          className="mt-5 max-h-80 w-full rounded-3xl object-cover"
        />
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] sm:mt-6 sm:gap-2.5">
        <span className={`rounded-md border px-2.5 py-1 ${statusClass}`}>
          {statusLabel}
        </span>
        {cohort.editionLabel && (
          <span className="ii-text-subtle">{cohort.editionLabel}</span>
        )}
        {cohort.deliveryMode && (
          <span className="ii-text-subtle">· {cohort.deliveryMode}</span>
        )}
      </div>

      <h1 className="ii-heading font-display mt-3 text-2xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
        {cohort.title}
      </h1>

      {cohort.theme && (
        <p className="ii-text-accent mt-2 text-sm font-medium sm:text-base">{cohort.theme}</p>
      )}

      <div className="ii-text-muted mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs sm:mt-5 sm:gap-x-6 sm:text-sm">
        <div className="flex items-center gap-2">
          <CalendarDays className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatInCohortTimezone(cohort.startsAt, cohort.timezone)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Compass className="ii-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Timezone: {cohort.timezone}</span>
        </div>
      </div>

      {visibleSections.map(key => renderSection(key))}
    </article>
  );
}
