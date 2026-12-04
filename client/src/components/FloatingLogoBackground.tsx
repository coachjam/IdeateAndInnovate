"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

type DepthLayer = "bg" | "mid" | "fg";

interface LogoInstanceConfig {
  id: string;
  layer: DepthLayer;
  leftPercent: number;
  startYRatio: number;
  size: number;
  opacity: number;
  rotation: number;
  rotationDrift: number;
  swayX: number;
  swayDuration: number;
  duration: number;
  delay: number;
  recycleDelay: number;
  mobile: boolean;
}

/**
 * 16 asymmetric logo instances spanning 3 depth layers:
 * - Background (6 desktop / 3 mobile): smaller, subtle opacity, slower upward drift
 * - Middle (6 desktop / 3 mobile): medium size, balanced opacity, moderate drift
 * - Foreground (4 desktop / 2 mobile): larger, strongest visibility, slightly faster drift
 */
const LOGO_INSTANCES: LogoInstanceConfig[] = [
  // Background layer (slower, smaller, softer)
  { id: "bg-1", layer: "bg", leftPercent: 9, startYRatio: 0.14, size: 42, opacity: 0.16, rotation: -10, rotationDrift: 5, swayX: 10, swayDuration: 11, duration: 42, delay: 0.1, recycleDelay: 0.6, mobile: true },
  { id: "bg-2", layer: "bg", leftPercent: 28, startYRatio: 0.62, size: 48, opacity: 0.19, rotation: 0, rotationDrift: 0, swayX: -12, swayDuration: 12, duration: 38, delay: 0.9, recycleDelay: 1.4, mobile: false },
  { id: "bg-3", layer: "bg", leftPercent: 47, startYRatio: 0.28, size: 38, opacity: 0.15, rotation: 12, rotationDrift: -6, swayX: 9, swayDuration: 10.5, duration: 45, delay: 1.5, recycleDelay: 0.8, mobile: true },
  { id: "bg-4", layer: "bg", leftPercent: 64, startYRatio: 0.78, size: 52, opacity: 0.2, rotation: -6, rotationDrift: 4, swayX: -11, swayDuration: 13, duration: 39, delay: 0.4, recycleDelay: 1.8, mobile: false },
  { id: "bg-5", layer: "bg", leftPercent: 81, startYRatio: 0.19, size: 44, opacity: 0.17, rotation: 8, rotationDrift: -5, swayX: 12, swayDuration: 11.5, duration: 41, delay: 1.2, recycleDelay: 1.1, mobile: true },
  { id: "bg-6", layer: "bg", leftPercent: 93, startYRatio: 0.51, size: 40, opacity: 0.16, rotation: 0, rotationDrift: 0, swayX: -9, swayDuration: 12.5, duration: 44, delay: 1.9, recycleDelay: 0.5, mobile: false },

  // Middle layer (moderate speed & visibility)
  { id: "mid-1", layer: "mid", leftPercent: 6, startYRatio: 0.72, size: 78, opacity: 0.27, rotation: 7, rotationDrift: -5, swayX: 14, swayDuration: 9.5, duration: 28, delay: 0.3, recycleDelay: 0.9, mobile: true },
  { id: "mid-2", layer: "mid", leftPercent: 21, startYRatio: 0.34, size: 92, opacity: 0.31, rotation: -12, rotationDrift: 6, swayX: -16, swayDuration: 10, duration: 25, delay: 1.1, recycleDelay: 1.6, mobile: false },
  { id: "mid-3", layer: "mid", leftPercent: 39, startYRatio: 0.86, size: 74, opacity: 0.25, rotation: 0, rotationDrift: 0, swayX: 13, swayDuration: 8.8, duration: 30, delay: 0.7, recycleDelay: 0.4, mobile: false },
  { id: "mid-4", layer: "mid", leftPercent: 57, startYRatio: 0.11, size: 98, opacity: 0.32, rotation: 11, rotationDrift: -7, swayX: -15, swayDuration: 10.4, duration: 26, delay: 1.6, recycleDelay: 1.3, mobile: true },
  { id: "mid-5", layer: "mid", leftPercent: 74, startYRatio: 0.55, size: 84, opacity: 0.28, rotation: -8, rotationDrift: 5, swayX: 15, swayDuration: 9.2, duration: 29, delay: 0.5, recycleDelay: 1.9, mobile: false },
  { id: "mid-6", layer: "mid", leftPercent: 87, startYRatio: 0.89, size: 88, opacity: 0.3, rotation: 0, rotationDrift: 0, swayX: -14, swayDuration: 9.8, duration: 27, delay: 1.4, recycleDelay: 0.7, mobile: true },

  // Foreground layer (largest, strongest visibility, slightly faster)
  { id: "fg-1", layer: "fg", leftPercent: 12, startYRatio: 0.44, size: 138, opacity: 0.38, rotation: -9, rotationDrift: 6, swayX: 18, swayDuration: 8.2, duration: 19, delay: 0.2, recycleDelay: 1.2, mobile: true },
  { id: "fg-2", layer: "fg", leftPercent: 33, startYRatio: 0.08, size: 124, opacity: 0.34, rotation: 0, rotationDrift: 0, swayX: -16, swayDuration: 8.8, duration: 21, delay: 1.3, recycleDelay: 2.1, mobile: false },
  { id: "fg-3", layer: "fg", leftPercent: 69, startYRatio: 0.37, size: 156, opacity: 0.41, rotation: 13, rotationDrift: -6, swayX: -20, swayDuration: 7.8, duration: 18, delay: 0.8, recycleDelay: 1.5, mobile: true },
  { id: "fg-4", layer: "fg", leftPercent: 84, startYRatio: 0.67, size: 132, opacity: 0.36, rotation: -5, rotationDrift: 4, swayX: 16, swayDuration: 8.6, duration: 20, delay: 1.7, recycleDelay: 0.9, mobile: false },
];

const LAYER_Z_CLASS: Record<DepthLayer, string> = {
  bg: "z-[1]",
  mid: "z-[2]",
  fg: "z-[3]",
};

export function FloatingLogoBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const outerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const innerRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mm = gsap.matchMedia();

    const setupAnimated = (includeAll: boolean) => {
      let active = true;
      const activeTweens = new Set<gsap.core.Tween>();
      const vh = window.innerHeight || 900;

      const track = (tween: gsap.core.Tween) => {
        activeTweens.add(tween);
        return tween;
      };

      const launchRecycleLoop = (outer: HTMLDivElement, cfg: LogoInstanceConfig, cycle: number) => {
        if (!active) return;
        const curVh = window.innerHeight || vh;
        const topExit = -(cfg.size + 48);
        const bottomEntry = curVh + cfg.size + 48;
        const jitterX = (((cycle % 3) - 1) * cfg.swayX) * 0.45;

        gsap.set(outer, { y: bottomEntry, x: jitterX });

        const leg = gsap.to(outer, {
          y: topExit,
          duration: cfg.duration,
          delay: cfg.recycleDelay,
          ease: "none",
          force3D: true,
          onComplete: () => {
            activeTweens.delete(leg);
            launchRecycleLoop(outer, cfg, cycle + 1);
          },
        });
        track(leg);
      };

      LOGO_INSTANCES.forEach((cfg, idx) => {
        if (!includeAll && !cfg.mobile) return;
        const outer = outerRefs.current[idx];
        const inner = innerRefs.current[idx];
        if (!outer || !inner) return;

        const topExit = -(cfg.size + 48);
        const fullDistance = vh + cfg.size * 2 + 96;
        const startY = vh * cfg.startYRatio;
        const firstDistance = Math.max(120, startY - topExit);
        const firstDuration = Math.max(2, cfg.duration * (firstDistance / fullDistance));

        gsap.set(outer, { y: startY, x: 0, opacity: 0, force3D: true });
        gsap.set(inner, { x: 0, rotation: cfg.rotation, force3D: true });

        // Smooth fade-in on entry
        track(
          gsap.to(outer, {
            opacity: cfg.opacity,
            duration: 1.15,
            delay: cfg.delay * 0.4,
            ease: "power2.out",
          }),
        );

        // Initial upward leg from staggered viewport position
        const firstLeg = gsap.to(outer, {
          y: topExit,
          duration: firstDuration,
          delay: cfg.delay * 0.25,
          ease: "none",
          force3D: true,
          onComplete: () => {
            activeTweens.delete(firstLeg);
            launchRecycleLoop(outer, cfg, 1);
          },
        });
        track(firstLeg);

        // Gentle organic sway + subtle rotational drift on inner wrapper
        track(
          gsap.to(inner, {
            x: cfg.swayX,
            rotation: cfg.rotation + cfg.rotationDrift,
            duration: cfg.swayDuration,
            delay: cfg.delay,
            ease: "sine.inOut",
            repeat: -1,
            yoyo: true,
            force3D: true,
          }),
        );
      });

      return () => {
        active = false;
        activeTweens.forEach(tween => tween.kill());
        activeTweens.clear();
      };
    };

    // Reduced-motion static fallback (desktop & mobile)
    mm.add("(prefers-reduced-motion: reduce)", () => {
      const vh = window.innerHeight || 900;
      const isDesktop = window.matchMedia("(min-width: 768px)").matches;
      LOGO_INSTANCES.forEach((cfg, idx) => {
        if (!isDesktop && !cfg.mobile) return;
        const outer = outerRefs.current[idx];
        const inner = innerRefs.current[idx];
        if (!outer || !inner) return;
        gsap.set(outer, { y: vh * cfg.startYRatio, x: 0, opacity: cfg.opacity * 0.9 });
        gsap.set(inner, { x: 0, rotation: cfg.rotation });
      });
    });

    // Desktop animated (all 16 instances across 3 depth layers)
    mm.add("(prefers-reduced-motion: no-preference) and (min-width: 768px)", () => setupAnimated(true));

    // Mobile animated (8 optimized instances across 3 depth layers)
    mm.add("(prefers-reduced-motion: no-preference) and (max-width: 767px)", () => setupAnimated(false));

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 select-none overflow-hidden"
    >
      {LOGO_INSTANCES.map((cfg, idx) => (
        <div
          key={cfg.id}
          ref={el => {
            outerRefs.current[idx] = el;
          }}
          style={{
            left: `${cfg.leftPercent}%`,
            top: 0,
            width: `${cfg.size}px`,
            height: `${cfg.size}px`,
            marginLeft: `${-(cfg.size / 2)}px`,
            opacity: 0,
            willChange: "transform, opacity",
          }}
          className={`absolute ${LAYER_Z_CLASS[cfg.layer]} ${cfg.mobile ? "" : "hidden md:block"}`}
        >
          <div
            ref={el => {
              innerRefs.current[idx] = el;
            }}
            style={{ willChange: "transform" }}
            className="ii-floating-logo-tone h-full w-full"
          >
            {/* Dark Mode: official transparent ice-blue gradient /logo.png asset */}
            <img
              src="/logo.png"
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              className="ii-floating-logo-dark h-full w-full object-contain drop-shadow-[0_0_24px_rgba(206,218,255,0.22)]"
            />
            {/* Light Mode: official /logo.png silhouette masked with deep-navy gradient */}
            <span className="ii-floating-logo-light ii-logo-masked block h-full w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
