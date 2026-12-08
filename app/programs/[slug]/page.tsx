import type { Metadata } from "next";
import { CalendarDays, CheckCircle2, Clock, ExternalLink, MapPin, Radio } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SelectProgramButton } from "@/components/programs/SelectProgramButton";
import { PageShell } from "@/components/programs/SiteHeader";
import { formatDuration, formatWhen, lines, STATUS_LABEL, STATUS_STYLE, TYPE_LABEL } from "@/components/programs/format";
import { ENV } from "@server/_core/env";
import { getPublicProgramDetailData } from "@server/data/public";
import { DEFAULT_DESCRIPTION, programMeta, SITE_NAME } from "@server/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicProgramDetailData(slug);
  if (!data) {
    return {
      title: `Cohort not found — ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }

  const m = programMeta(ENV.publicAppUrl, data.rawProgram);
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: `/programs/${data.program.slug}` },
    openGraph: {
      type: "website",
      title: m.title,
      description: m.description,
      url: m.url,
      siteName: SITE_NAME,
      images: m.image ? [{ url: m.image }] : undefined,
    },
    twitter: {
      card: m.image ? "summary_large_image" : "summary",
      title: m.title,
      description: m.description,
      images: m.image ? [m.image] : undefined,
    },
  };
}

export default async function ProgramDetailPage({ params }: Props) {
  const { slug } = await params;
  const data = await getPublicProgramDetailData(slug);
  if (!data) {
    notFound();
  }

  const { program: p, rawProgram, webinar, speakers, community } = data;
  const learn = lines(p.whatParticipantsWillLearn);
  const resources = lines(p.additionalResources);
  const highlights = lines(webinar?.highlights);
  const seoInfo = programMeta(ENV.publicAppUrl, rawProgram);

  return (
    <PageShell>
      {seoInfo.jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(seoInfo.jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <article className="py-8 sm:py-12">
        <Link href="/programs" className="ii-text-subtle text-sm transition hover:text-[var(--ii-ink)]">
          ← All cohorts
        </Link>
        {p.coverImageUrl && (
          <img src={p.coverImageUrl} alt="" className="mt-5 max-h-80 w-full rounded-3xl object-cover" />
        )}
        <div className="mt-6 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em]">
          <span className={`rounded-md border px-2.5 py-1 ${STATUS_STYLE[p.status]}`}>
            {STATUS_LABEL[p.status]}
          </span>
          <span className="ii-text-subtle">{TYPE_LABEL[p.type] ?? p.type}</span>
        </div>
        <h1 className="ii-heading font-display mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          {p.title}
        </h1>
        {webinar?.subtitle && <p className="ii-text-muted mt-3 text-lg">{webinar.subtitle}</p>}
        <ul className="ii-text-muted mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li className="flex items-center gap-2">
            <CalendarDays className="ii-text-accent h-4 w-4" />
            {formatWhen(p.startAt)}
          </li>
          {formatDuration(p.durationMinutes) && (
            <li className="flex items-center gap-2">
              <Clock className="ii-text-accent h-4 w-4" />
              {formatDuration(p.durationMinutes)}
            </li>
          )}
          {p.locationOrPlatform && (
            <li className="flex items-center gap-2">
              <MapPin className="ii-text-accent h-4 w-4" />
              {p.locationOrPlatform}
            </li>
          )}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          {p.registrationOpen && (
            <SelectProgramButton program={{ id: p.id, slug: p.slug, title: p.title }} />
          )}
          {webinar?.joinLink && (
            <a
              href={webinar.joinLink}
              target="_blank"
              rel="noreferrer"
              className="ii-btn-primary flex items-center gap-2 rounded-xl px-5 py-3 font-semibold"
            >
              <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
              Join live <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {webinar?.recordingUrl && (
            <a
              href={webinar.recordingUrl}
              target="_blank"
              rel="noreferrer"
              className="ii-btn-secondary flex items-center gap-2 rounded-xl px-5 py-3 font-semibold"
            >
              Watch recording <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>

        {p.fullDescription && (
          <div className="ii-text-muted mt-10 max-w-2xl space-y-4 leading-7">
            {lines(p.fullDescription).map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        )}

        {speakers.length > 0 && (
          <section className="mt-12">
            <h2 className="ii-heading font-display text-2xl font-semibold">Speakers</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {speakers.map(s => (
                <div key={s.id} className="glass rounded-2xl p-5">
                  {s.photoUrl && (
                    <img
                      src={s.photoUrl}
                      alt={s.name}
                      loading="lazy"
                      className="mb-4 h-20 w-20 rounded-full object-cover"
                    />
                  )}
                  <div className="ii-text font-semibold">{s.name}</div>
                  {s.role && (
                    <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.14em]">
                      {s.role}
                    </div>
                  )}
                  {s.topic && <div className="ii-text-muted mt-2 text-sm">{s.topic}</div>}
                  {s.bio && <p className="ii-text-subtle mt-2 text-sm leading-6">{s.bio}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {(learn.length > 0 || p.whoItsFor) && (
          <section className="mt-12 grid gap-8 sm:grid-cols-2">
            {learn.length > 0 && (
              <div>
                <h2 className="ii-heading font-display text-2xl font-semibold">
                  What you&apos;ll learn
                </h2>
                <ul className="ii-text-muted mt-4 space-y-2">
                  {learn.map((l, i) => (
                    <li key={i} className="flex gap-3">
                      <CheckCircle2 className="ii-text-accent mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{l}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {p.whoItsFor && (
              <div>
                <h2 className="ii-heading font-display text-2xl font-semibold">Who it&apos;s for</h2>
                <p className="ii-text-muted mt-4 leading-7">{p.whoItsFor}</p>
              </div>
            )}
          </section>
        )}

        {p.status === "COMPLETED" && highlights.length > 0 && (
          <section className="mt-12">
            <h2 className="ii-heading font-display text-2xl font-semibold">Highlights</h2>
            <ul className="ii-text-muted mt-4 space-y-2">
              {highlights.map((l, i) => (
                <li key={i}>• {l}</li>
              ))}
            </ul>
          </section>
        )}

        {(p.takeawayCourseTitle || resources.length > 0) && (
          <section className="mt-12 grid gap-4 sm:grid-cols-2">
            {p.takeawayCourseTitle && (
              <div className="glass rounded-2xl p-5">
                <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.14em]">
                  Follow-up course
                </div>
                <div className="ii-text mt-2 font-semibold">{p.takeawayCourseTitle}</div>
                {p.takeawayCourseUrl && (
                  <a
                    href={p.takeawayCourseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ii-text-accent mt-3 inline-flex items-center gap-2 text-sm font-medium hover:underline"
                  >
                    Learn more <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}
            {resources.length > 0 && (
              <div className="glass rounded-2xl p-5">
                <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.14em]">
                  Resources
                </div>
                <ul className="ii-text-muted mt-2 space-y-1 text-sm">
                  {resources.map((l, i) => (
                    <li key={i}>
                      {/^https?:\/\//.test(l) ? (
                        <a
                          href={l}
                          target="_blank"
                          rel="noreferrer"
                          className="ii-text-accent break-all hover:underline"
                        >
                          {l}
                        </a>
                      ) : (
                        l
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <section id="register" className="mt-14 max-w-2xl scroll-mt-6">
          {p.registrationOpen ? (
            <div className="glass rounded-3xl p-6">
              <h3 className="ii-heading font-display text-xl font-semibold">Ready to join?</h3>
              <p className="ii-text-muted mt-2 text-sm">
                Select this cohort, add any others you like, then press Register.
              </p>
              <div className="mt-4">
                <SelectProgramButton program={{ id: p.id, slug: p.slug, title: p.title }} />
              </div>
            </div>
          ) : (
            <div className="glass ii-text-muted rounded-3xl p-6">
              {p.registrationClosedMessage}
              {(community.whatsapp || community.telegram) && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {community.whatsapp && (
                    <a
                      className="ii-btn-secondary rounded-xl px-4 py-2 text-sm font-semibold"
                      href={community.whatsapp}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp Community
                    </a>
                  )}
                  {community.telegram && (
                    <a
                      className="ii-btn-secondary rounded-xl px-4 py-2 text-sm font-semibold"
                      href={community.telegram}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Telegram Community
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </article>
    </PageShell>
  );
}
