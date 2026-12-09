"use client";

import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type {
  PublicAttendanceCandidate,
  PublicCohortAttendanceState,
} from "@modules/attendance/service";
import { THANK_YOU_ATTENDANCE_MESSAGE } from "@modules/attendance/eligibility";

type ChallengeState = {
  challengeId: string;
  maskedEmail: string;
  expiresAt: string;
};

type CompletedAttendance = {
  recordId: string;
  attendanceStatus: "present" | "late" | "excused";
  sessionName: string;
  markedAt: string;
  message: string;
};

export function CohortAttendanceView({
  initialState,
  backHref,
  backLabel = "Back to cohort",
}: {
  initialState: PublicCohortAttendanceState;
  backHref: string;
  backLabel?: string;
}) {
  const [state, setState] = useState<PublicCohortAttendanceState>(initialState);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialState.openSessions[0]?.id ?? "",
  );

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<PublicAttendanceCandidate[]>(
    initialState.candidates ?? [],
  );
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedCandidate, setSelectedCandidate] =
    useState<PublicAttendanceCandidate | null>(null);
  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const [requestingCode, setRequestingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedAttendance | null>(null);

  const activeSession = useMemo(
    () =>
      state.openSessions.find(s => s.id === selectedSessionId) ??
      state.openSessions[0] ??
      null,
    [state.openSessions, selectedSessionId],
  );

  // Resend cooldown countdown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = setTimeout(() => {
      setCooldownSeconds(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(id);
  }, [cooldownSeconds]);

  // Debounced candidate search (only when a session is open and >= 2 chars)
  useEffect(() => {
    if (!state.attendanceAvailable || !activeSession) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setCandidates([]);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const params = new URLSearchParams({
          sessionId: activeSession.id,
          q: trimmed,
        });
        const res = await fetch(
          `/api/public/attendance/${encodeURIComponent(state.cohort.slug)}?${params.toString()}`,
        );
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Could not search participants.");
        }
        if (!cancelled) {
          setState(prev => ({
            ...prev,
            attendanceAvailable: json.attendanceAvailable,
            unavailableReason: json.unavailableReason,
            openSessions: json.openSessions,
          }));
          setCandidates(json.candidates ?? []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setSearchError(err?.message || "Search failed. Please try again.");
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, activeSession, state.attendanceAvailable, state.cohort.slug]);

  const handleRequestCode = async (candidate: PublicAttendanceCandidate) => {
    if (!activeSession) return;
    setActionError(null);
    setRequestingCode(true);
    try {
      const res = await fetch(
        `/api/public/attendance/${encodeURIComponent(state.cohort.slug)}/request-code`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: activeSession.id,
            registrationId: candidate.registrationId,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not send verification code.");
      }
      setChallenge({
        challengeId: json.challengeId,
        maskedEmail: json.maskedEmail,
        expiresAt: json.expiresAt,
      });
      setCooldownSeconds(Number(json.resendCooldownSeconds ?? 30));
      setOtpCode("");
    } catch (err: any) {
      setActionError(err?.message || "Failed to send verification code.");
    } finally {
      setRequestingCode(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !selectedCandidate) return;
    setActionError(null);
    setVerifyingCode(true);
    try {
      const res = await fetch(
        `/api/public/attendance/${encodeURIComponent(state.cohort.slug)}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: activeSession.id,
            registrationId: selectedCandidate.registrationId,
            code: otpCode.trim(),
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Verification failed.");
      }
      setCompleted(json.record);
    } catch (err: any) {
      setActionError(err?.message || "Verification failed.");
    } finally {
      setVerifyingCode(false);
    }
  };

  const whatsappHref = state.support.whatsapp
    ? state.support.whatsapp.startsWith("http")
      ? state.support.whatsapp
      : `https://wa.me/${state.support.whatsapp.replace(/[^\d]/g, "")}`
    : null;

  return (
    <section className="mx-auto max-w-3xl py-6 sm:py-12">
      <Link
        href={backHref}
        className="ii-text-subtle inline-flex items-center gap-2 text-xs transition hover:text-[var(--ii-ink)] sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <div className="mt-5 sm:mt-6">
        <div className="ii-text-accent text-[11px] font-semibold uppercase tracking-[.18em] sm:text-xs">
          Self-Service Attendance · {state.cohort.editionLabel || state.cohort.slug}
        </div>
        <h1 className="ii-heading font-display mt-2 text-2xl font-semibold tracking-tight sm:text-4xl">
          {state.cohort.title}
        </h1>
        <p className="ii-text-muted mt-2 text-xs leading-6 sm:text-sm">
          Check in to your live cohort session using your accepted registration and a one-time email verification code.
        </p>
      </div>

      {/* Closed / Unavailable Sheet */}
      {(!state.attendanceAvailable || !activeSession) && !completed && (
        <div className="glass mt-6 rounded-3xl p-4 sm:mt-8 sm:p-8">
          <div className="flex items-start gap-3.5">
            <Clock className="ii-text-accent mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="space-y-3">
              <h2 className="ii-heading font-display text-xl font-semibold">
                Attendance sheet is currently closed
              </h2>
              <p className="ii-text-muted text-sm leading-6">
                {state.unavailableReason ||
                  "There is no open attendance window right now. Attendance opens only during scheduled session windows."}
              </p>

              <div className="ii-surface-subtle ii-border rounded-2xl border p-4 text-xs leading-6">
                <div className="ii-heading font-semibold">
                  Need help or missed a session window?
                </div>
                <p className="ii-text-muted mt-1">
                  Contact cohort support with your full name and registration reference. Note that certificate eligibility requires strictly above 60% attendance (&gt; 60%) across applicable sessions.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {state.support.email && (
                    <a
                      href={`mailto:${state.support.email}`}
                      className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{state.support.email}</span>
                    </a>
                  )}
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp Support ({state.support.whatsapp})</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Completed Check-in State */}
      {completed && (
        <div className="glass mt-8 rounded-3xl p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <CheckCircle2
              className="ii-text-accent mt-0.5 h-7 w-7 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-3">
              <div className="ii-status-success inline-flex items-center rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                Attendance recorded ({completed.attendanceStatus})
              </div>
              <h2 className="ii-heading font-display text-2xl font-semibold leading-snug">
                {completed.message || THANK_YOU_ATTENDANCE_MESSAGE}
              </h2>
              <p className="ii-text-muted text-sm">
                Session: <strong className="ii-heading">{completed.sessionName}</strong>
              </p>
              <div className="pt-2">
                <Link
                  href={backHref}
                  className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{backLabel}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Self-Service Attendance Flow */}
      {state.attendanceAvailable && activeSession && !completed && (
        <div className="mt-8 space-y-6">
          {/* Open Session Banner */}
          <div className="glass rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarCheck className="ii-text-accent h-5 w-5" aria-hidden="true" />
                <div>
                  <div className="ii-heading font-display text-base font-semibold">
                    {activeSession.name}
                  </div>
                  <div className="ii-text-muted text-xs">
                    Window: {activeSession.displayWindow}
                  </div>
                </div>
              </div>
              <span className="ii-status-success rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                Sheet Open
              </span>
            </div>

            {state.openSessions.length > 1 && (
              <div className="mt-4">
                <label
                  htmlFor="attendance-session-select"
                  className="ii-text-subtle mb-1 block text-xs font-medium"
                >
                  Select active session
                </label>
                <select
                  id="attendance-session-select"
                  value={activeSession.id}
                  onChange={e => {
                    setSelectedSessionId(e.target.value);
                    setSelectedCandidate(null);
                    setChallenge(null);
                    setActionError(null);
                  }}
                  className="ii-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {state.openSessions.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.sessionDate})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step 1: Search Accepted Participant */}
          {!selectedCandidate && (
            <div className="glass rounded-3xl p-4 sm:p-8">
              <h2 className="ii-heading font-display text-lg font-semibold sm:text-xl">
                Step 1 — Find your registration
              </h2>
              <p className="ii-text-muted mt-1 text-xs sm:text-sm">
                Enter your full name or registration reference to locate your profile.
              </p>

              <div className="relative mt-4 min-w-0">
                <Search
                  className="ii-text-subtle pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Name or reference (2+ chars)…"
                  className="ii-input w-full min-w-0 max-w-full rounded-xl py-2.5 pl-10 pr-4 text-xs sm:py-3 sm:text-sm"
                  aria-label="Search participant name or registration reference"
                />
              </div>

              {searching && (
                <div className="ii-text-subtle mt-4 flex items-center gap-2 text-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Searching cohort roster…</span>
                </div>
              )}

              {searchError && (
                <div className="ii-status-danger mt-4 rounded-xl border px-4 py-3 text-xs">
                  {searchError}
                </div>
              )}

              {!searching && query.trim().length >= 2 && candidates.length === 0 && !searchError && (
                <div className="ii-surface-subtle ii-border mt-4 rounded-2xl border p-4 text-xs leading-6">
                  <div className="ii-heading font-semibold">
                    No matching accepted participant found
                  </div>
                  <p className="ii-text-muted mt-1">
                    Make sure you registered and received acceptance confirmation. Need help?{" "}
                    {state.support.email && (
                      <a href={`mailto:${state.support.email}`} className="ii-text-accent underline">
                        Email {state.support.email}
                      </a>
                    )}
                    {state.support.email && whatsappHref ? " or " : ""}
                    {whatsappHref && (
                      <a href={whatsappHref} target="_blank" rel="noreferrer" className="ii-text-accent underline">
                        message WhatsApp support
                      </a>
                    )}
                    .
                  </p>
                </div>
              )}

              {candidates.length > 0 && (
                <div className="mt-4 space-y-2.5">
                  {candidates.map(candidate => (
                    <div
                      key={candidate.registrationId}
                      className="ii-surface-subtle ii-border flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                    >
                      <div>
                        <div className="ii-heading text-sm font-semibold">
                          {candidate.displayName}
                        </div>
                        <div className="ii-text-subtle mt-0.5 text-xs">
                          Email: {candidate.maskedEmail} · Ref •••{candidate.referenceSuffix}
                        </div>
                      </div>
                      {candidate.alreadyMarked ? (
                        <span className="ii-status-success rounded-md border px-2.5 py-1 text-[11px] font-semibold">
                          Already checked in
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCandidate(candidate);
                            setChallenge(null);
                            setActionError(null);
                            setOtpCode("");
                          }}
                          className="ii-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
                        >
                          Select &amp; verify
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Request & Verify 6-digit Email OTP */}
          {selectedCandidate && (
            <div className="glass rounded-3xl p-4 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="ii-heading font-display text-lg font-semibold sm:text-xl">
                    Step 2 — Verify via email code
                  </h2>
                  <p className="ii-text-muted mt-1 text-sm">
                    Participant: <strong className="ii-heading">{selectedCandidate.displayName}</strong> ({selectedCandidate.maskedEmail})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCandidate(null);
                    setChallenge(null);
                    setActionError(null);
                  }}
                  className="ii-text-subtle text-xs font-medium hover:underline"
                >
                  Change participant
                </button>
              </div>

              {actionError && (
                <div className="ii-status-danger mt-4 rounded-xl border px-4 py-3 text-xs">
                  {actionError}
                </div>
              )}

              {!challenge ? (
                <div className="mt-5">
                  <p className="ii-text-muted text-xs leading-6">
                    We will send a single-use 6-digit verification code to{" "}
                    <strong className="ii-heading">{selectedCandidate.maskedEmail}</strong>. The code remains valid for 10 minutes.
                  </p>
                  <button
                    type="button"
                    disabled={requestingCode}
                    onClick={() => handleRequestCode(selectedCandidate)}
                    className="ii-btn-primary mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-60"
                  >
                    {requestingCode ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {requestingCode ? "Sending code…" : "Send verification code"}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
                  <div className="ii-surface-subtle ii-border rounded-2xl border p-4 text-xs leading-6">
                    <div className="ii-heading flex items-center gap-2 font-semibold">
                      <ShieldCheck className="ii-text-accent h-4 w-4" aria-hidden="true" />
                      <span>Verification code sent to {challenge.maskedEmail}</span>
                    </div>
                    <p className="ii-text-muted mt-1">
                      Check your inbox (and spam/promotions folder) for the 6-digit code.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="attendance-otp-input"
                      className="ii-heading mb-1.5 block text-xs font-semibold"
                    >
                      Enter 6-digit verification code
                    </label>
                    <input
                      id="attendance-otp-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                      className="ii-input w-full rounded-xl px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.35em]"
                      required
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={verifyingCode || otpCode.trim().length !== 6}
                      className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold disabled:opacity-60"
                    >
                      {verifyingCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{verifyingCode ? "Verifying…" : "Verify & mark attendance"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={cooldownSeconds > 0 || requestingCode}
                      onClick={() => handleRequestCode(selectedCandidate)}
                      className="ii-btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
                    >
                      {cooldownSeconds > 0
                        ? `Resend code in ${cooldownSeconds}s`
                        : requestingCode
                          ? "Sending…"
                          : "Resend code"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
