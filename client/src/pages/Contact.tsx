"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { FormError, formErrorText, Honeypot, PArea, PField, SubmitButton, Thanks } from "@/components/programs/forms";

export default function ContactForm() {
  const send = trpc.public.contact.useMutation();
  const [f, setF] = useState({ name: "", email: "", subject: "", message: "", hp: "" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF(s => ({ ...s, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await send.mutateAsync(f);
    } catch (err) {
      setError(formErrorText(err));
    }
  };

  return (
    <div className="mt-6 sm:mt-8">
      {send.isSuccess ? (
        <Thanks title="Message sent!">
          Thanks for reaching out — we'll reply by email.
        </Thanks>
      ) : (
        <form onSubmit={submit} className="glass relative space-y-4 overflow-hidden rounded-3xl p-4 sm:p-8">
          <Honeypot value={f.hp} onChange={v => setF(s => ({ ...s, hp: v }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <PField label="Name" required autoComplete="name" value={f.name} onChange={set("name")} />
            <PField label="Email" required type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set("email")} />
          </div>
          <PField label="Subject" required value={f.subject} onChange={set("subject")} />
          <PArea label="Message" required minLength={10} value={f.message} onChange={set("message")} />
          <FormError message={error} />
          <SubmitButton pending={send.isPending}>Send message</SubmitButton>
        </form>
      )}
    </div>
  );
}
