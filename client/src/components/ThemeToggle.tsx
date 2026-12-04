"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="ii-btn-secondary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[var(--ii-ice-blue)]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#04154F]" aria-hidden="true" />
      )}
    </button>
  );
}
