"use client";

import { useEffect, useState } from "react";
import { useLocation, useRoute } from "@/lib/router";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Input } from "@/components/ui/input";

export default function Auth() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/auth/signup/:token");
  const isSignup = Boolean(params?.token);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSignup) {
      fetch("/api/auth/local/bootstrap-status")
        .then(r => r.json())
        .then(result => setBootstrapAvailable(Boolean(result.available)))
        .catch(() => undefined);
    }
  }, [isSignup]);

  const isBootstrap = !isSignup && bootstrapAvailable;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const path = isSignup ? "/api/auth/local/signup" : isBootstrap ? "/api/auth/local/bootstrap" : "/api/auth/local/signin";
      const body = isSignup ? { name, email, password, inviteToken: params?.token } : isBootstrap ? { name, email, password, setupToken: setupToken || undefined } : { email, password };
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Authentication failed");
      window.location.href = "/admin";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
      setBusy(false);
    }
  }

  const title = isSignup ? "Create your account" : isBootstrap ? "Create the first administrator" : "Sign in";
  const description = isSignup ? "This invitation creates a password-protected account." : isBootstrap ? "No administrator exists yet. Create the first administrator account now." : "Use your email address and password to continue.";

  return (
    <main className="ii-page-shell grid-lines min-h-screen px-5 py-12">
      <div className="mx-auto mb-6 flex max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="ii-border h-9 w-9 overflow-hidden rounded-xl border">
            <BrandLogo className="h-full w-full" alt="THE NEXT MIND" />
          </span>
          <span className="ii-heading font-display text-xs font-semibold tracking-[.2em]">THE NEXT MIND</span>
        </div>
        <ThemeToggle />
      </div>
      <div className="glass mx-auto max-w-md rounded-3xl p-8">
        <p className="ii-text-accent text-xs font-semibold uppercase tracking-[.2em]">THE NEXT MIND · Admin</p>
        <h1 className="ii-heading font-display mt-3 text-3xl font-semibold">{title}</h1>
        <p className="ii-text-muted mt-2 text-sm leading-6">{description}</p>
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
              Bootstrap setup token <span className="ii-text-subtle font-normal">(only if configured)</span>
              <Input value={setupToken} onChange={e => setSetupToken(e.target.value)} className="ii-input mt-2" />
            </label>
          )}
          {error && <p className="ii-status-danger rounded-lg border p-3 text-sm">{error}</p>}
          <button type="submit" disabled={busy} className="ii-btn-primary mt-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60">
            {busy ? "Please wait…" : isSignup ? "Create account" : isBootstrap ? "Create first administrator" : "Sign in"}
          </button>
          {!isSignup && (
            <button type="button" onClick={() => setLocation("/")} className="ii-text-subtle text-sm transition hover:text-[var(--ii-ink)]">
              Back to home
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
