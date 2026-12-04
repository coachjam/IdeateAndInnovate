"use client";

import { useTheme } from "@/contexts/ThemeContext";

/**
 * Renders the approved /logo.png artwork with mode-appropriate brand treatment:
 * - Dark mode: ice-blue gradient PNG (/logo.png) over deep-navy background
 * - Light mode: deep-navy horizontal gradient (--ii-logo-gradient) masked to the exact /logo.png silhouette over white
 */
export function BrandLogo({ className = "h-10 w-10", alt = "IDEATE & INNOVATE logo" }: { className?: string; alt?: string }) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  if (isLight) {
    return (
      <span
        role="img"
        aria-label={alt}
        className={`ii-logo-masked block shrink-0 ${className}`}
      />
    );
  }

  return (
    <img
      src="/logo.png"
      alt={alt}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
