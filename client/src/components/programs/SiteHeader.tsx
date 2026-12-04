"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@/lib/router";
import { BrandLogo } from "@/components/BrandLogo";
import { FloatingLogoBackground } from "@/components/FloatingLogoBackground";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useProgramSelection } from "@/contexts/ProgramSelection";
import { SelectionBar } from "./SelectionBar";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/programs", label: "Programs" },
  { href: "/partner", label: "Partner" },
  { href: "/contact", label: "Contact" },
] as const;

export function PageShell({ children, hideSelectionBar }: { children: React.ReactNode; hideSelectionBar?: boolean }) {
  const { picked } = useProgramSelection();
  const barVisible = !hideSelectionBar && picked.length > 0;
  const [pathname] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [menuOpen]);

  return (
    <main className="ii-page-shell grid-lines relative min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.45),transparent_42%),radial-gradient(circle_at_86%_78%,rgba(175,196,255,0.28),transparent_46%)] dark:bg-[radial-gradient(circle_at_14%_0%,rgba(206,218,255,0.14),transparent_40%),radial-gradient(circle_at_86%_78%,rgba(7,59,187,0.26),transparent_44%)]"
      />
      <FloatingLogoBackground />
      <div className={`relative z-10 mx-auto max-w-5xl px-4 py-5 sm:px-8 sm:py-8 ${barVisible ? "pb-32 sm:pb-32" : ""}`}>
        <div ref={headerRef} className="relative">
          <header className="flex items-center justify-between gap-3 sm:gap-4">
            <Link href="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3" onClick={() => setMenuOpen(false)}>
              <BrandLogo className="h-10 w-10 shrink-0" alt="THE NEXT MIND logo" />
              <span className="ii-heading font-display whitespace-nowrap text-xs font-semibold tracking-[.16em] sm:text-sm sm:tracking-[.22em]">THE NEXT MIND</span>
            </Link>
            <div className="flex shrink-0 items-center gap-2 sm:gap-5">
              <nav className="hidden items-center gap-5 text-sm font-medium ii-text-muted sm:flex" aria-label="Main navigation">
                {NAV_LINKS.map(item => (
                  <Link key={item.href} href={item.href} className="transition hover:text-[var(--ii-ink)]">
                    {item.label}
                  </Link>
                ))}
              </nav>
              <ThemeToggle />
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setMenuOpen(open => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav-menu"
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                title={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                className="ii-btn-secondary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition sm:hidden"
              >
                {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </header>

          {menuOpen && (
            <nav
              id="mobile-nav-menu"
              aria-label="Mobile navigation"
              className="glass animate-float-in mt-3 rounded-2xl p-2 sm:hidden"
            >
              <ul className="flex flex-col gap-1">
                {NAV_LINKS.map(item => {
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`block rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                          active
                            ? "ii-btn-primary"
                            : "ii-text-muted hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </div>
        {children}
        <footer className="ii-border ii-text-subtle mt-16 flex flex-col gap-3 border-t pt-6 text-xs sm:flex-row sm:justify-between">
          <span>THE NEXT MIND · JAM TO THE WORLD · Coach Jam Digital Solutions</span>
          <span className="flex gap-4">
            <Link href="/programs" className="transition hover:text-[var(--ii-ink)]">Programs</Link>
            <Link href="/partner" className="transition hover:text-[var(--ii-ink)]">Partner with us</Link>
            <Link href="/contact" className="transition hover:text-[var(--ii-ink)]">Contact</Link>
          </span>
        </footer>
      </div>
      {!hideSelectionBar && <SelectionBar />}
    </main>
  );
}
