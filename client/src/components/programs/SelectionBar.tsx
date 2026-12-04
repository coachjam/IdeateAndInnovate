"use client";

import { X } from "lucide-react";
import { Link } from "@/lib/router";
import { useProgramSelection } from "@/contexts/ProgramSelection";

/** Appears the moment at least one program is selected. */
export function SelectionBar() {
  const { picked, clear } = useProgramSelection();
  if (!picked.length) return null;
  return (
    <div className="animate-float-in fixed inset-x-0 bottom-0 z-40 px-3" style={{ paddingBottom: "max(.75rem, env(safe-area-inset-bottom))" }}>
      <div className="ii-floating-bar mx-auto flex max-w-xl items-center gap-3 rounded-2xl p-3 backdrop-blur-md">
        <div className="min-w-0 flex-1 pl-1">
          <div className="ii-text text-sm font-semibold">{picked.length} program{picked.length === 1 ? "" : "s"} selected</div>
          <div className="ii-text-subtle truncate text-xs">{picked.map(p => p.title).join(", ")}</div>
        </div>
        <button type="button" onClick={clear} aria-label="Clear selection" className="ii-text-subtle rounded-lg p-2 transition hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"><X className="h-4 w-4" /></button>
        <Link href="/register" className="ii-btn-primary rounded-xl px-5 py-3 text-sm font-semibold">Register</Link>
      </div>
    </div>
  );
}
