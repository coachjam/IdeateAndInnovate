# Ideate & Innovate — Design System

This document defines the unified visual system for **IDEATE & INNOVATE** (organised by **Aurelith**), covering brand gradients, neutral treatments, Dark and Light mode mappings, typography, reusable CSS utilities, asset rules, and scoped sub-systems.

---

## 1. Brand Colour System (Strictly 3 Treatments)

All brand expression across the public site, registration flow, authentication screens, and admin console revolves strictly around three approved colour treatments:

1. **Primary Brand Gradient (`--ii-logo-gradient`)** — Deep Navy Blue Gradient
   ```css
   linear-gradient(
     90deg,
     #020C32 0%,
     #04154F 30%,
     #051E6A 55%,
     #062D9A 78%,
     #073BBB 100%
   )
   ```
   - Horizontal gradient (`90deg`) moving from `#020C32` on the left to `#073BBB` on the right.
   - Always rendered as an actual CSS gradient on brand surfaces, primary Light Mode CTAs, Light Mode headings, and Dark Mode foundations — never replaced with a flat substitute.

2. **Secondary Brand Gradient (`--ii-ice-blue-gradient`)** — Icy Blue Gradient
   ```css
   --ii-ice-blue-light: #F2F5FF;
   --ii-ice-blue: #CEDAFF;
   --ii-ice-blue-dark: #AFC4FF;

   --ii-ice-blue-gradient: linear-gradient(
     135deg,
     var(--ii-ice-blue-light) 0%,
     var(--ii-ice-blue) 55%,
     var(--ii-ice-blue-dark) 100%
   );
   ```
   - Diagonal gradient (`135deg`) anchored on `#CEDAFF`.
   - Always rendered as an actual CSS gradient for Dark Mode primary CTAs, Light Mode feature cards/surfaces/sidebars, and primary highlight accents.

3. **Tertiary Neutral** — Pure White (`#FFFFFF`)
   - The **only flat brand colour** in the three-part brand system.
   - Used for Dark Mode typography/icons/borders, Light Mode primary page backgrounds, Light Mode input surfaces, and button labels on deep-navy gradient CTAs.

---

## 2. Mode Assignments (`html.dark` & `html.light`)

Theme state is managed by `client/src/contexts/ThemeContext.tsx` (persisted under `localStorage["ii-theme"]` with a non-breaking read fallback for legacy `localStorage["next-mind-theme"]`, defaulting to `"dark"`), synced with Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));` in `app/globals.css` and Sonner `Toaster` in `app/providers.tsx`. A visible `<ThemeToggle />` is present in both the public header (`SiteHeaderClient.tsx`) and the admin console sticky header (`Admin.tsx`).

### Dark Mode (Default — `html.dark`)
| Role | Token / Treatment | Details |
| :--- | :--- | :--- |
| Page Foundation | `--ii-page-bg` (`var(--ii-logo-gradient)`) | Full horizontal deep-navy gradient |
| Cards & Glass Surfaces | `--ii-surface-bg` (`.glass`) | Translucent deep-navy glass with icy-blue border (`rgba(206, 218, 255, 0.24)`) |
| Sidebar Surface | `--ii-shell-sidebar-bg` | Deep-navy vertical gradient with frosted backdrop |
| Primary CTAs & Active Tabs | `--ii-cta-bg` (`.ii-btn-primary`) | `--ii-ice-blue-gradient` background + `#020C32` text (`10.7:1+` contrast) |
| Primary Headings & Copy | `--ii-ink` | `#FFFFFF` (`9.6:1–18.6:1` contrast on deep-navy gradient) |
| Hero Highlight Text | `.text-gradient` | `--ii-ice-blue-gradient` clipped to text |
| Eyebrows & Accent Links | `--ii-accent-ink` | `#CEDAFF` (`11.1:1+` contrast), hovering to `#FFFFFF` |
| Inputs & Selects | `--ii-input-bg` (`.ii-input`) | Translucent `#020C32` (`0.76` opacity) with `#FFFFFF` text |
| Secondary Buttons | `.ii-btn-secondary` | Transparent with `rgba(206, 218, 255, 0.24)` border & `#FFFFFF` text |
| Brand Logo | `<BrandLogo />` | Renders transparent ice-blue gradient `/logo.png` |

### Light Mode (`html.light`)
| Role | Token / Treatment | Details |
| :--- | :--- | :--- |
| Page Foundation | `--ii-page-bg` | Pure White (`#FFFFFF`) |
| Feature Cards & Surfaces | `--ii-surface-bg` (`.glass`) | `--ii-ice-blue-gradient` with soft navy border (`rgba(5, 30, 106, 0.18)`) |
| Sidebar & Selection Bar | `--ii-shell-sidebar-bg`, `--ii-floating-bg` | `--ii-ice-blue-gradient` |
| Primary CTAs & Active Tabs | `--ii-cta-bg` (`.ii-btn-primary`) | `--ii-logo-gradient` background + `#FFFFFF` text (`9.6:1–18.6:1` contrast) |
| Headings & Section Titles | `.ii-heading`, `.ii-gradient-text` | `--ii-logo-gradient` clipped to text |
| Body & Card Copy | `--ii-ink`, `--ii-ink-muted` | Deep navy (`#020C32`, `rgba(2, 12, 50, 0.80)`) |
| Inputs & Selects | `--ii-input-bg` (`.ii-input`) | Pure `#FFFFFF` background with `#020C32` text |
| Secondary Buttons | `.ii-btn-secondary` | `#FFFFFF` background with navy border & `#020C32` text |
| Brand Logo | `<BrandLogo />` | CSS-masked `var(--ii-logo-gradient)` using `/logo.png` silhouette |

---

## 3. Typography

- **Brand Identity / Display / Headings**: `Space Grotesk` (`--font-space-grotesk`, `.font-display`, weights `500`, `600`, `700`)
- **Body / Supporting Copy / Form Inputs**: `JetBrains Mono` (`--font-jetbrains-mono`, `.font-sans`, `.font-mono`, weights `400`, `500`, `600`, `700`)
- **CTAs / Buttons**: `Sora` (`--font-sora`, `.font-cta`, weights `500`, `600`, `700`)
- Loaded via `next/font/google` in `app/layout.tsx` and mapped to CSS custom properties and Tailwind `@theme inline` tokens in `app/globals.css`.

---

## 4. Reusable CSS Utility Classes (`app/globals.css`)

- `.ii-logo-gradient` — Applies `--ii-logo-gradient` as background.
- `.ii-gradient-text` — Applies `--ii-logo-gradient` clipped to text.
- `.ii-gradient-surface` — Applies `--ii-ice-blue-gradient` as background.
- `.ii-gradient-border` — Renders a `1px` `--ii-logo-gradient` border mask.
- `.ii-page-shell` — Theme-adaptive page background and base ink.
- `.glass` — Mode-adaptive elevated card/panel surface.
- `.ii-btn-primary` / `.ii-btn-secondary` — Primary gradient CTA and neutral secondary button treatments.
- `.ii-input` — Theme-adaptive form control styling (`color-scheme: dark | light` aligned).
- `.ii-heading`, `.ii-text`, `.ii-text-muted`, `.ii-text-subtle`, `.ii-text-accent` — Contrast-verified typography hierarchy.

---

## 5. Semantic Status Colours (Preserved & Mode-Adaptive)

Functional status indicators remain distinct from brand colours while adapting contrast for both white/icy-blue and deep-navy surfaces:

- **Success / Live / Published / Accepted / Sent** (`.ii-status-success`): Emerald border, soft fill, high-contrast emerald ink (`#a7f3d0` dark / `#065f46` light).
- **Danger / Error / Rejected / Failed / Delete** (`.ii-status-danger`): Rose/red border, soft fill, high-contrast rose ink (`#fecdd3` dark / `#9f1239` light).
- **Info / Reminder / In Review** (`.ii-status-info`): Sky border, soft fill, high-contrast sky ink (`#bae6fd` dark / `#075985` light).
- **Follow-up Tag** (`.ii-status-violet`): Violet border, soft fill, high-contrast violet ink (`#ddd6fe` dark / `#5b21b6` light).

---

## 6. Brand Assets (Unmodified)

- `public/logo.png` — Primary ice-blue gradient transparent logo (`480×480`). Used directly in Dark Mode and as an alpha mask source in Light Mode via `<BrandLogo />`.
- `public/logo-master.png` — Preserved original deep-blue gradient master logo (`480×480`).
- `public/favicon.png` — Site icon derived from `logo.png` (`192×192`).
- `public/preview.png` — Open Graph & Twitter social card (`1200×630`).

---

## 7. Scoped Sub-Systems & Outbound Email Exceptions

- **Mail Composer (`client/src/components/mail-composer/styles.css`)**: All editor rules and custom variables (`--ink`, `--teal`, `--accent`, `--mint`, `--warm`) are strictly scoped inside `.mail-composer-scope`, preventing global `:root` or `body` background overrides.
- **Outbound HTML Emails (`server/email.ts`, `client/src/components/mail-composer/email.ts`, `InboxAdmin.tsx` `replyContent`)**: Outbound transactional email templates retain email-client-safe inline styles and hex values for cross-client compatibility.
