"use client";

import { Check, ExternalLink, Share2 } from "lucide-react";
import { useState } from "react";
import { Link } from "@/lib/router";
import { shareSite } from "@/lib/share";

export type RegistrationResult = {
  registered: { title: string; slug: string }[];
  skipped: { title: string; reason: string }[];
  emailSent: boolean;
  community: { whatsapp: string[]; telegram: string[] };
};

/** Confirmation screen: lists exactly which programs the person is now registered for. */
export function RegistrationSuccess({ result }: { result: RegistrationResult }) {
  const [shared, setShared] = useState("");
  const { registered, skipped, emailSent, community } = result;
  return (
    <div className="glass rounded-3xl p-6 sm:p-8" role="status">
      <div className="ii-btn-primary flex h-12 w-12 items-center justify-center rounded-2xl"><Check className="h-6 w-6" /></div>
      <h2 className="ii-heading font-display mt-5 text-2xl font-semibold">You're registered!</h2>
      <ul className="mt-4 space-y-2">
        {registered.map(p => (
          <li key={p.slug} className="ii-text flex items-start gap-3">
            <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <Link href={`/programs/${p.slug}`} className="hover:underline">{p.title}</Link>
          </li>
        ))}
      </ul>
      {skipped.length > 0 && (
        <div className="ii-pill-badge mt-5 rounded-xl p-4 text-sm">
          <div className="font-semibold">Not registered</div>
          <ul className="ii-text-muted mt-2 space-y-1">{skipped.map((s, i) => <li key={i}>{s.title} — {s.reason}</li>)}</ul>
        </div>
      )}
      <p className="ii-text-muted mt-5 leading-7">{emailSent ? "A confirmation email with the details is on its way — check your spam folder if you don't see it." : "We couldn't send the confirmation email just now. Join the communities below for updates."}</p>
      {(community.whatsapp.length > 0 || community.telegram.length > 0) && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {community.whatsapp.map(u => <a key={u} href={u} target="_blank" rel="noreferrer" className="ii-btn-secondary flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold">WhatsApp Community <ExternalLink className="h-4 w-4" /></a>)}
          {community.telegram.map(u => <a key={u} href={u} target="_blank" rel="noreferrer" className="ii-btn-secondary flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold">Telegram Community <ExternalLink className="h-4 w-4" /></a>)}
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={async () => { const r = await shareSite(); setShared(r === "copied" ? "Message copied" : ""); }} className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />{shared || "Share THE NEXT MIND"}</button>
        <Link href="/programs" className="ii-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold">Browse more programs</Link>
      </div>
    </div>
  );
}
