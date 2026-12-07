"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { startLogin } from "@/const";

export function AdminAccessGate({
  signedInNonAdmin,
  suspended,
}: {
  signedInNonAdmin?: boolean;
  suspended?: boolean;
}) {
  return (
    <div className="ii-page-shell grid-lines relative grid min-h-screen place-items-center px-5 py-12">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <div className="ii-border mx-auto h-16 w-16 overflow-hidden rounded-2xl border">
          <BrandLogo className="h-full w-full" alt="IDEATE & INNOVATE" />
        </div>
        <h1 className="ii-heading font-display mt-6 text-2xl font-semibold">
          {suspended ? "Administrator access suspended" : "Admin access"}
        </h1>
        <p className="ii-text-muted mt-3 text-sm leading-6">
          {suspended
            ? "Your administrator profile is currently suspended or inactive. Contact a Super Administrator to restore access."
            : signedInNonAdmin
              ? "Your account does not have administrator privileges. Sign in with an administrator account or redeem an admin invitation link."
              : "Sign in to manage IDEATE & INNOVATE operations."}
        </p>
        {!suspended && (
          <div className="mt-7 grid gap-3">
            <button
              type="button"
              onClick={() => startLogin("/admin")}
              className="ii-btn-primary w-full rounded-xl px-4 py-3.5 font-semibold"
            >
              Create or sign-in
            </button>
          </div>
        )}
        <Link
          href="/"
          className="ii-text-subtle mt-4 block text-sm transition hover:text-[var(--ii-ink)]"
        >
          Return to platform home
        </Link>
      </div>
    </div>
  );
}
