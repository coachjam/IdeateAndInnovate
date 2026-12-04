"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import type { InviteValidationState } from "@/pages/Auth";

const INVALID_MESSAGE: Record<Exclude<InviteValidationState, { valid: true }>["reason"], string> = {
  invalid: "This invitation link is invalid.",
  used: "This invitation link has already been used.",
  revoked: "This invitation link has been revoked.",
  expired: "This invitation link has expired.",
};

export function AdminInviteClient({
  token,
  hasUser,
  isAlreadyAdmin,
  inviteValidation,
}: {
  token: string;
  hasUser: boolean;
  isAlreadyAdmin: boolean;
  inviteValidation: InviteValidationState;
}) {
  const router = useRouter();
  const consumeInvite = trpc.admin.consumeInvite.useMutation({
    onSuccess: () => {
      router.push("/admin");
      router.refresh();
    },
  });

  return (
    <div className="ii-page-shell grid-lines relative grid min-h-screen place-items-center px-5 py-12">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <div className="ii-border mx-auto h-16 w-16 overflow-hidden rounded-2xl border">
          <BrandLogo className="h-full w-full" alt="IDEATE & INNOVATE" />
        </div>
        <h1 className="ii-heading font-display mt-6 text-2xl font-semibold">Admin invitation</h1>
        {!inviteValidation.valid ? (
          <p className="ii-status-danger mt-4 rounded-xl border p-3 text-sm">
            {INVALID_MESSAGE[inviteValidation.reason]}
          </p>
        ) : isAlreadyAdmin ? (
          <>
            <p className="ii-text-muted mt-3 text-sm leading-6">
              Your account already has administrator access.
            </p>
            <Link href="/admin" className="ii-btn-primary mt-7 block w-full rounded-xl px-4 py-3.5 font-semibold">
              Go to admin console
            </Link>
          </>
        ) : !hasUser ? (
          <>
            <p className="ii-text-muted mt-3 text-sm leading-6">
              Sign in first, then activate this secure one-time invitation to join the admin panel.
            </p>
            <div className="mt-7 grid gap-3">
              <button
                type="button"
                onClick={() => startLogin(`/admin/invite/${token}`)}
                className="ii-btn-primary w-full rounded-xl px-4 py-3.5 font-semibold"
              >
                Create or sign-in
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="ii-text-muted mt-3 text-sm leading-6">
              Activate this secure one-time invitation to grant administrator access to your signed-in account.
            </p>
            {consumeInvite.error && (
              <p className="ii-status-danger mt-4 rounded-xl border p-3 text-sm">
                {consumeInvite.error.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => consumeInvite.mutate({ token })}
              disabled={consumeInvite.isPending}
              className="ii-btn-primary mt-7 w-full rounded-xl px-4 py-3.5 font-semibold disabled:opacity-50"
            >
              {consumeInvite.isPending ? "Activating…" : "Activate admin access"}
            </button>
          </>
        )}
        <Link href="/" className="ii-text-subtle mt-4 block text-sm transition hover:text-[var(--ii-ink)]">
          Return to registration
        </Link>
      </div>
    </div>
  );
}
