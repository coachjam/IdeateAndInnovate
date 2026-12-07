"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Input } from "@/components/ui/input";
import { safeAdminReturnTo } from "@shared/const";

export type InviteValidationState =
  | { valid: true }
  | { valid: false; reason: "invalid" | "used" | "revoked" | "expired" };

const INVALID_INVITE_MESSAGE: Record<Exclude<InviteValidationState, { valid: true }>["reason"], string> = {
  invalid: "This invitation link is invalid.",
  used: "This invitation link has already been used.",
  revoked: "This invitation link has been revoked.",
  expired: "This invitation link has expired.",
};

export default function AuthForm({
  bootstrapAvailable,
  bootstrapTokenRequired = false,
  inviteToken,
  inviteValidation,
}: {
  bootstrapAvailable: boolean;
  bootstrapTokenRequired?: boolean;
  inviteToken?: string;
  inviteValidation?: InviteValidationState;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSignup = Boolean(inviteToken);
  const isBootstrap = !isSignup && bootstrapAvailable;
  const inviteInvalid = isSignup && inviteValidation && !inviteValidation.valid;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const path = isSignup
        ? "/api/auth/local/signup"
        : isBootstrap
          ? "/api/auth/local/bootstrap"
          : "/api/auth/local/signin";
      const body = isSignup
        ? { name, email, password, inviteToken }
        : isBootstrap
          ? { name, email, password, setupToken: setupToken || undefined }
          : { email, password };
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Authentication failed");
      const target = safeAdminReturnTo(searchParams.get("returnTo") || result.returnTo || "/admin");
      router.push(target);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
      setBusy(false);
    }
  }

  const title = isSignup ? "Create your account" : isBootstrap ? "Create the first administrator" : "Sign in";
  const description = isSignup
    ? "This invitation creates a password-protected account."
    : isBootstrap
      ? "No administrator exists yet. Create the first administrator account now."
      : "Use your email address and password to continue.";

  return (
    <main className="ii-page-shell grid-lines min-h-screen px-5 py-12">
      <div className="mx-auto mb-6 flex max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="ii-border h-9 w-9 overflow-hidden rounded-xl border">
            <BrandLogo className="h-full w-full" alt="IDEATE & INNOVATE" />
          </span>
          <span className="ii-heading ii-brand-text font-display text-xs font-semibold tracking-[.16em]">IDEATE &amp; INNOVATE</span>
        </div>
        <ThemeToggle />
      </div>
      <div className="glass mx-auto max-w-md rounded-3xl p-8">
        <p className="ii-text-accent text-xs font-semibold uppercase tracking-[.2em]">IDEATE &amp; INNOVATE · Admin</p>
        <h1 className="ii-heading font-display mt-3 text-3xl font-semibold">{title}</h1>
        <p className="ii-text-muted mt-2 text-sm leading-6">{description}</p>
        {inviteInvalid ? (
          <div className="mt-8 space-y-4">
            <p className="ii-status-danger rounded-lg border p-3 text-sm">
              {INVALID_INVITE_MESSAGE[inviteValidation.reason]}
            </p>
            <Link href="/" className="ii-text-subtle block text-center text-sm transition hover:text-[var(--ii-ink)]">
              Back to home
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 grid gap-4">
            {(isSignup || isBootstrap) && (
              <label className="ii-text-muted text-sm font-medium">
                Full name
                <Input value={name} onChange={e => setName(e.target.value)} required className="ii-input mt-2" />
              </label>
            )}
            <label className="ii-text-muted text-sm font-medium">
              Email
              <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="ii-input mt-2" />
            </label>
            <label className="ii-text-muted text-sm font-medium">
              Password
              <Input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required className="ii-input mt-2" />
            </label>
            {isBootstrap && (
              <label className="ii-text-muted text-sm font-medium">
                Bootstrap setup token{" "}
                <span className="ii-text-subtle font-normal">
                  {bootstrapTokenRequired ? "(required)" : "(optional — if configured)"}
                </span>
                <Input
                  type="password"
                  autoComplete="off"
                  value={setupToken}
                  onChange={e => setSetupToken(e.target.value)}
                  required={bootstrapTokenRequired}
                  className="ii-input mt-2"
                />
              </label>
            )}
            {error && <p className="ii-status-danger rounded-lg border p-3 text-sm">{error}</p>}
            <button type="submit" disabled={busy} className="ii-btn-primary mt-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60">
              {busy ? "Please wait…" : isSignup ? "Create account" : isBootstrap ? "Create first administrator" : "Sign in"}
            </button>
            {!isSignup && (
              <Link href="/" className="ii-text-subtle text-center text-sm transition hover:text-[var(--ii-ink)]">
                Back to home
              </Link>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
