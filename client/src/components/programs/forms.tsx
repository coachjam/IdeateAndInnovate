"use client";

import { Check, Loader2 } from "lucide-react";

const cls = "ii-input mt-2 w-full min-w-0 max-w-full rounded-xl px-3.5 py-3 text-sm sm:px-4 sm:py-3.5 sm:text-base";
export const PField = ({ label, hint, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) => <label className="ii-text-muted block min-w-0 text-sm font-medium">{label}<input {...p} className={cls} />{hint && <span className="ii-text-subtle mt-1 block text-xs font-normal">{hint}</span>}</label>;
export const PArea = ({ label, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) => <label className="ii-text-muted block min-w-0 text-sm font-medium">{label}<textarea rows={5} {...p} className={cls} /></label>;
export const PSelect = ({ label, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) => <label className="ii-text-muted block min-w-0 text-sm font-medium">{label}<select {...p} className={cls}>{children}</select></label>;
/** Hidden honeypot — real users never see or fill it. */
export const Honeypot = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} /></label></div>;
export const SubmitButton = ({ pending, children }: { pending: boolean; children: React.ReactNode }) => <button type="submit" disabled={pending} className="ii-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold active:scale-[.98] disabled:opacity-60 sm:py-4 sm:text-base">{pending ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : children}</button>;
export const FormError = ({ message }: { message: string }) => message ? <p role="alert" className="ii-status-danger rounded-xl border px-4 py-3 text-sm">{message}</p> : null;
export const Thanks = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="glass rounded-3xl p-5 sm:p-8" role="status"><div className="ii-btn-primary flex h-12 w-12 items-center justify-center rounded-2xl"><Check className="h-6 w-6" /></div><h2 className="ii-heading font-display mt-5 text-xl font-semibold sm:text-2xl">{title}</h2><p className="ii-text-muted mt-3 text-sm leading-7 sm:text-base">{children}</p></div>;
export function formErrorText(e: any): string {
  const raw = e?.message ?? "Something went wrong. Please try again.";
  try { const arr = JSON.parse(raw); if (Array.isArray(arr)) return arr[0]?.message ?? raw; } catch {}
  return raw;
}
