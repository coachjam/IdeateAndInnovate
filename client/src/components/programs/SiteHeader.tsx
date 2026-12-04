import Link from "next/link";
import { FloatingLogoBackground } from "@/components/FloatingLogoBackground";
import { SelectionBar } from "./SelectionBar";
import { SelectionPaddingShell, SiteHeaderNav } from "./SiteHeaderClient";

export function PageShell({ children, hideSelectionBar }: { children: React.ReactNode; hideSelectionBar?: boolean }) {
  return (
    <main className="ii-page-shell grid-lines relative min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.45),transparent_42%),radial-gradient(circle_at_86%_78%,rgba(175,196,255,0.28),transparent_46%)] dark:bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.14),transparent_40%),radial-gradient(circle_at_86%_78%,rgba(7,59,187,0.26),transparent_44%)]"
      />
      <FloatingLogoBackground />
      <SelectionPaddingShell hideSelectionBar={hideSelectionBar}>
        <SiteHeaderNav />
        {children}
        <footer className="ii-border ii-text-subtle mt-16 flex flex-col gap-3 border-t pt-6 text-xs sm:flex-row sm:justify-between">
          <span>THE NEXT MIND · JAM TO THE WORLD · Coach Jam Digital Solutions</span>
          <span className="flex gap-4">
            <Link href="/programs" className="transition hover:text-[var(--ii-ink)]">Programs</Link>
            <Link href="/partner" className="transition hover:text-[var(--ii-ink)]">Partner with us</Link>
            <Link href="/contact" className="transition hover:text-[var(--ii-ink)]">Contact</Link>
          </span>
        </footer>
      </SelectionPaddingShell>
      {!hideSelectionBar && <SelectionBar />}
    </main>
  );
}
