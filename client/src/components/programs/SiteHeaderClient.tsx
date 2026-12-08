"use client";

import {
  Compass,
  Handshake,
  HelpCircle,
  Home,
  Info,
  Mail,
  Menu,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useProgramSelection } from "@/contexts/ProgramSelection";

const DESKTOP_NAV_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/cohorts", label: "Cohorts", icon: Compass },
  { href: "/about", label: "About", icon: Info },
  { href: "/partner", label: "Partner", icon: Handshake },
  { href: "/faqs", label: "FAQs", icon: HelpCircle },
  { href: "/contact", label: "Contact", icon: Mail },
] as const;

const MOBILE_NAV_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/cohorts", label: "Cohorts", icon: Compass },
  { href: "/about", label: "About I&I", icon: Info },
  { href: "/aurelith", label: "Aurelith", icon: Sparkles },
  { href: "/community", label: "Community", icon: Users },
  { href: "/faqs", label: "FAQs", icon: HelpCircle },
  { href: "/partner", label: "Partner with us", icon: Handshake },
  { href: "/contact", label: "Contact", icon: Mail },
] as const;

export function SelectionPaddingShell({
  children,
  hideSelectionBar,
}: {
  children: React.ReactNode;
  hideSelectionBar?: boolean;
}) {
  const { picked } = useProgramSelection();
  const barVisible = !hideSelectionBar && picked.length > 0;
  return (
    <div
      className={`relative z-10 mx-auto max-w-5xl px-4 py-5 sm:px-8 sm:py-8 ${barVisible ? "pb-32 sm:pb-32" : ""}`}
    >
      {children}
    </div>
  );
}

export function SiteHeaderNav() {
  const pathname = usePathname() || "/";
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

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/cohorts") {
      return (
        pathname.startsWith("/cohorts") ||
        pathname.startsWith("/programs") ||
        pathname === "/1.0"
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div ref={headerRef} className="relative">
      <header className="flex items-center justify-between gap-3 sm:gap-4">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 sm:gap-3"
          onClick={() => setMenuOpen(false)}
        >
          <BrandLogo className="h-10 w-10 shrink-0" alt="IDEATE & INNOVATE logo" />
          <span className="ii-heading ii-brand-text font-display truncate text-[11px] font-semibold tracking-[.1em] sm:text-sm sm:tracking-[.18em]">
            IDEATE &amp; INNOVATE
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <nav
            className="hidden items-center gap-3 text-xs font-medium lg:gap-4 sm:flex md:text-sm"
            aria-label="Main navigation"
          >
            {DESKTOP_NAV_LINKS.map(item => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 transition ${
                    active
                      ? "bg-[var(--ii-surface-subtle)] text-[var(--ii-ink)] font-semibold"
                      : "ii-text-muted hover:text-[var(--ii-ink)]"
                  }`}
                >
                  <Icon className="ii-text-accent h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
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
            {menuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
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
            {MOBILE_NAV_LINKS.map(item => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                      active
                        ? "ii-btn-primary"
                        : "ii-text-muted hover:bg-[var(--ii-surface-subtle)] hover:text-[var(--ii-ink)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
