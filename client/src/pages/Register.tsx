"use client";

import { CalendarDays, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { ProgramSummary } from "@/components/programs/ProgramCard";
import {
  RegistrationForm,
  type CountryOption,
  type RegistrationValues,
} from "@/components/programs/RegistrationForm";
import { RegistrationSuccess } from "@/components/programs/RegistrationSuccess";
import { formatWhen, STATUS_LABEL, TYPE_LABEL } from "@/components/programs/format";
import { formErrorText } from "@/components/programs/forms";
import { useProgramSelection } from "@/contexts/ProgramSelection";

export default function Register({
  initialPrograms,
  initialCountries,
  initialDefaultLevels,
}: {
  initialPrograms?: ProgramSummary[];
  initialCountries?: CountryOption[];
  initialDefaultLevels?: string[];
}) {
  const searchParams = useSearchParams();
  const requestedSlug = searchParams.get("cohort")?.trim() || searchParams.get("program")?.trim() || "";
  const appliedQuerySlugRef = useRef<string | null>(null);

  const query = trpc.public.programs.useQuery(undefined, {
    initialData: initialPrograms as any,
  });
  const { picked, ensurePicked, remove, clear } = useProgramSelection();
  const register = trpc.public.register.useMutation();
  const [step, setStep] = useState<"confirm" | "details">("confirm");
  const [error, setError] = useState("");

  const programsData = query.data ?? initialPrograms;
  const open = useMemo(
    () => (programsData ?? []).filter(p => p.registrationOpen),
    [programsData],
  );

  // Support optional ?program=<slug> pre-selection when linked directly.
  useEffect(() => {
    if (!requestedSlug || appliedQuerySlugRef.current === requestedSlug || !open.length) return;
    const match = open.find(p => p.slug === requestedSlug);
    if (match) {
      ensurePicked({ id: match.id, slug: match.slug, title: match.title });
      appliedQuerySlugRef.current = requestedSlug;
    }
  }, [requestedSlug, open, ensurePicked]);

  // Drop picks that have closed or disappeared since they were selected.
  useEffect(() => {
    if (!programsData) return;
    const ids = new Set(open.map(p => p.id));
    picked.forEach(p => {
      if (!ids.has(p.id)) remove(p.id);
    });
  }, [programsData, open, picked, remove]);

  const chosen = picked
    .map(pk => open.find(p => p.id === pk.id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const submit = async (values: RegistrationValues) => {
    setError("");
    try {
      await register.mutateAsync({ programIds: chosen.map(p => p.id), ...values });
      clear();
    } catch (e) {
      setError(formErrorText(e));
    }
  };

  let body: React.ReactNode;
  if (register.data) body = <RegistrationSuccess result={register.data} />;
  else if (query.isLoading && !programsData) {
    body = (
      <div className="flex justify-center py-20">
        <Loader2 className="ii-text-accent h-6 w-6 animate-spin" />
      </div>
    );
  } else if (query.error && !programsData) {
    body = <p className="ii-text-subtle py-16 text-center">Couldn't load cohorts. Please refresh.</p>;
  } else if (open.length === 0) {
    body = (
      <div className="glass rounded-3xl p-6 sm:p-8">
        <h2 className="ii-heading font-display text-2xl font-semibold">Registration is currently unavailable</h2>
        <p className="ii-text-muted mt-3 leading-7">
          No cohorts are open for registration right now. New cohorts are announced regularly — check back soon.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/programs" className="ii-btn-primary rounded-xl px-5 py-3 text-sm font-semibold">
            Browse cohorts
          </Link>
          <Link href="/contact" className="ii-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold">
            Contact us
          </Link>
        </div>
      </div>
    );
  } else if (chosen.length === 0) {
    body = (
      <div className="glass rounded-3xl p-6 sm:p-8">
        <h2 className="ii-heading font-display text-2xl font-semibold">Select a cohort first</h2>
        <p className="ii-text-muted mt-3 leading-7">
          Registration starts from the cohorts list. Pick one or more cohorts, then press Register.
        </p>
        <Link href="/programs" className="ii-btn-primary mt-5 inline-block rounded-xl px-5 py-3 text-sm font-semibold">
          Choose cohorts
        </Link>
      </div>
    );
  } else if (step === "confirm") {
    body = (
      <div>
        <h2 className="ii-heading font-display text-2xl font-semibold">Confirm your cohorts</h2>
        <p className="ii-text-subtle mt-2 text-sm">
          You're registering for {chosen.length === 1 ? "this cohort" : `these ${chosen.length} cohorts`}.
        </p>
        <ul className="mt-5 space-y-3">
          {chosen.map(p => (
            <li key={p.id} className="glass flex items-start gap-3 rounded-2xl p-4">
              <div className="min-w-0 flex-1">
                <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.16em]">
                  {TYPE_LABEL[p.type] ?? p.type} · {STATUS_LABEL[p.status]}
                </div>
                <div className="ii-text mt-1 font-semibold">{p.title}</div>
                <div className="ii-text-subtle mt-1 flex items-center gap-2 text-sm">
                  <CalendarDays className="h-4 w-4" />
                  {formatWhen(p.startAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => remove(p.id)}
                aria-label={`Remove ${p.title}`}
                className="ii-text-subtle rounded-lg p-2 transition hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => setStep("details")}
            className="ii-btn-primary rounded-xl px-6 py-4 font-semibold sm:flex-1"
          >
            Confirm & continue
          </button>
          <Link href="/programs" className="ii-btn-secondary rounded-xl px-6 py-4 text-center font-semibold">
            Add more cohorts
          </Link>
        </div>
      </div>
    );
  } else {
    body = (
      <div>
        <button
          type="button"
          onClick={() => setStep("confirm")}
          className="ii-text-subtle text-sm transition hover:text-[var(--ii-ink)]"
        >
          ← Back to cohorts
        </button>
        <h2 className="ii-heading font-display mt-3 text-2xl font-semibold">Your details</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {chosen.map(p => (
            <span key={p.id} className="ii-surface-subtle ii-border ii-text rounded-md border px-3 py-1 text-xs font-medium">
              {p.title}
            </span>
          ))}
        </div>
        <div className="glass mt-6 overflow-hidden rounded-3xl p-4 sm:p-8">
          <RegistrationForm
            onSubmit={submit}
            pending={register.isPending}
            error={error}
            submitLabel={
              chosen.length === 1
                ? "Complete registration"
                : `Register for ${chosen.length} cohorts`
            }
            initialCountries={initialCountries}
            initialDefaultLevels={initialDefaultLevels}
          />
        </div>
      </div>
    );
  }

  return (
    <section className="max-w-2xl py-6 sm:py-14">
      <h1 className="ii-heading font-display text-2xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">Register</h1>
      <div className="mt-6 sm:mt-8">{body}</div>
    </section>
  );
}
