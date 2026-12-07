# IDEATE & INNOVATE — Design System & UX Architecture

**Product:** IDEATE & INNOVATE (**I&I**)  
**Organiser:** Aurelith  
**Tagline:** *Learn. Build. Innovate.*  
**Scope:** Unified visual system, icon-first navigation rules, component tokens, responsive behaviour, and page/admin UX patterns aligned with `product brief.md` (v1.0) and the Next.js 15 implementation (`app/globals.css`, `app/layout.tsx`, `client/src/components/*`).

---

## 1. Design Philosophy & Non-Negotiable UX Rules

IDEATE & INNOVATE is a permanent learning and innovation initiative—not a one-off event landing page and explicitly **not** a Learning Management System (LMS). The interface must communicate clarity, technical confidence, and welcoming accessibility across students, aspiring builders, speakers, and partner organisations.

### Core UX Principles
1. **Icon-First Navigation & Toggles (Mandatory):**
   - **Toggles are icon-only controls:** Utility controls—such as the Dark/Light `<ThemeToggle />` (`Sun` / `Moon`), mobile navigation menu button (`Menu` / `X`), sidebar collapse toggle (`PanelLeft`), and inline copy/dismiss controls—render strictly as crisp `lucide-react` icon buttons with descriptive `aria-label` and `title` attributes (never text-only switchers like `"Dark mode"`/`"Light mode"`).
   - **Navigation leads with icons:** Desktop header navigation links, mobile navigation items, cohort action triggers, and the admin sidebar lead visually with `lucide-react` icons. In compact or collapsed views (such as the collapsed `w-16` admin icon rail), navigation reduces cleanly to icon-first triggers with accessible labels and hover tooltips.
   - **Zero custom SVGs:** All UI iconography MUST come from `lucide-react`. Brand imagery uses the official `/logo.png` artwork via `<BrandLogo />`.
2. **Zero Generic Capsule / Pill Badges:**
   - Do **not** place decorative `rounded-full` capsule/pill badges (e.g., `"Learn. Create. Build."` eyebrow pills, marketing tags, or floating slogan capsules) on hero sections, headings, or marketing blocks.
   - Where cohort status or notice information is operationally required (e.g., `Upcoming`, `Active`, `Completed`, registration closed notices, or verification state), favour clean architectural metadata tags (`rounded-md` or `rounded-lg` subtle bordered labels, or a small `h-2 w-2` status indicator dot beside plain uppercase label text) rather than decorative pill capsules.
3. **Depth Without Clutter:**
   - Atmospheric depth is achieved through the deep-navy and icy-blue gradient system, subtle architectural `.grid-lines`, translucent glass panels (`.glass`), and the continuous GSAP `<FloatingLogoBackground />` layer—never competing decorative colour palettes or noisy card borders.
4. **Mobile-First Participant Flows:**
   - Every core participant journey—discovering cohorts, cohort registration, attendance search & verification, DP generation, certificate retrieval/verification, and multi-step partnership application—must operate comfortably on a `360px–430px` mobile viewport without horizontal scroll or shrunken brand marks.
5. **Non-LMS Clarity:**
   - Never introduce LMS chrome (course progress bars, lesson trees, student login prompts, or internal resource portals) on public or cohort views.

---

## 2. Brand Colour System (Strictly 3 Brand Treatments)

All brand expression across public pages, forms, modals, and the admin console revolves strictly around **three approved brand treatments** defined in `app/globals.css`. Legacy yellow/gold palettes and detached decorative accents are prohibited.

1. **Primary Brand Gradient (`--ii-logo-gradient`) — Deep Navy Blue Gradient**
   ```css
   --ii-logo-gradient: linear-gradient(
     90deg,
     #020C32 0%,
     #04154F 30%,
     #051E6A 55%,
     #062D9A 78%,
     #073BBB 100%
   );
   ```
   - Horizontal (`90deg`) sweep from midnight navy `#020C32` to electric royal `#073BBB`.
   - **Rule:** Always rendered as an actual CSS gradient (`background: var(--ii-logo-gradient)` or clipped to text)—never replaced with a flat colour substitute.

2. **Secondary Brand Gradient (`--ii-ice-blue-gradient`) — Icy Blue / Metallic Silver-Blue Gradient**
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
   - Diagonal (`135deg`) icy-blue/silver shimmer anchored on `#CEDAFF`.
   - **Rule:** Always rendered as an actual CSS gradient for Dark Mode primary CTAs, Light Mode feature panels/sidebars/cards, and hero highlight accents.

3. **Tertiary Neutral — Pure White (`#FFFFFF`)**
   - The **only flat brand colour** in the system (`--ii-white: #FFFFFF`).
   - Used for Dark Mode primary typography/icons/borders, Light Mode primary page background, Light Mode form inputs, secondary Light Mode buttons, and button labels on Light Mode deep-navy CTAs.

---

## 3. Dual-Theme System (`html.dark` Default & `html.light`)

Theme state is managed by `client/src/contexts/ThemeContext.tsx`, persisted under `localStorage["ii-theme"]` (with read fallback for legacy `next-mind-theme`), synced with Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));` and Sonner `<Toaster />` in `app/providers.tsx`. Both public (`SiteHeaderClient.tsx`) and admin (`Admin.tsx`) expose `<ThemeToggle />`.

### Dark Mode (Default — `html.dark`)
| UI Role | CSS Variable / Utility | Visual Treatment | Contrast / Behaviour |
| :--- | :--- | :--- | :--- |
| Page Foundation | `--ii-page-bg` (`.ii-page-shell`) | `var(--ii-logo-gradient)` (`background-attachment: fixed`) | Deep-navy horizontal gradient foundation |
| Elevated Cards / Modals | `--ii-surface-bg` (`.glass`) | Translucent navy glass + `backdrop-filter: blur(18px)` | `1px solid rgba(206, 218, 255, 0.24)` + deep shadow |
| Sidebar & Header | `--ii-shell-sidebar-bg`, `--ii-shell-header-bg` | Deep-navy vertical frosted backdrop | Sticky/fixed chrome separated by subtle border |
| Primary CTAs & Active Nav | `--ii-cta-bg` (`.ii-btn-primary`) | `var(--ii-ice-blue-gradient)` + `#020C32` text | `10.7:1+` contrast; `Sora` font |
| Headings & Body Ink | `.ii-heading`, `--ii-ink` | `#FFFFFF` (`--ii-ink-muted` `0.82`, `--ii-ink-subtle` `0.62`) | `9.6:1–18.6:1` contrast over deep navy |
| Display Highlights | `.text-gradient` | `var(--ii-ice-blue-gradient)` clipped to text | Crisp ice-blue hero emphasis |
| Accent Links & Icons | `--ii-accent-ink` (`.ii-text-accent`) | `#CEDAFF` hovering to `#FFFFFF` | `11.1:1+` contrast |
| Form Inputs & Selects | `--ii-input-bg` (`.ii-input`) | `rgba(2, 12, 50, 0.76)` with `#FFFFFF` text | `color-scheme: dark` native controls |
| Secondary Buttons | `.ii-btn-secondary` | Transparent fill, icy-blue `0.24` border, `#FFFFFF` text | Hover shifts to `--ii-surface-subtle` |
| Brand Logo | `<BrandLogo />` | Native transparent `/logo.png` ice-blue PNG | Unframed, directly on canvas |

### Light Mode (`html.light`)
| UI Role | CSS Variable / Utility | Visual Treatment | Contrast / Behaviour |
| :--- | :--- | :--- | :--- |
| Page Foundation | `--ii-page-bg` (`.ii-page-shell`) | `#FFFFFF` (Pure White) | Clean, high-clarity daytime foundation |
| Elevated Feature Cards | `--ii-surface-bg` (`.glass`) | `var(--ii-ice-blue-gradient)` | Soft navy border `rgba(5, 30, 106, 0.18)` |
| Sidebar & Floating Bar | `--ii-shell-sidebar-bg`, `--ii-floating-bg` | `var(--ii-ice-blue-gradient)` | Cohesive icy-blue feature surfaces |
| Primary CTAs & Active Nav | `--ii-cta-bg` (`.ii-btn-primary`) | `var(--ii-logo-gradient)` + `#FFFFFF` text | `9.6:1–18.6:1` contrast; `Sora` font |
| Headings & Titles | `.ii-heading`, `.ii-gradient-text` | `var(--ii-logo-gradient)` clipped to text | Signature deep-navy gradient typography |
| Body & Card Ink | `--ii-ink`, `--ii-ink-muted` | `#020C32` / `rgba(2, 12, 50, 0.80)` | High legibility over `#FFFFFF` and ice-blue |
| Accent Links & Icons | `--ii-accent-ink` (`.ii-text-accent`) | `#062D9A` hovering to `#020C32` | Accessible deep royal link colour |
| Form Inputs & Selects | `--ii-input-bg` (`.ii-input`) | `#FFFFFF` fill with `#020C32` text | `color-scheme: light` native controls |
| Secondary Buttons | `.ii-btn-secondary` | `#FFFFFF` fill with navy border & `#020C32` text | Subtle elevation on icy-blue surfaces |
| Brand Logo | `<BrandLogo />` | `.ii-logo-masked` (`--ii-logo-gradient` masked to `/logo.png`) | Crisp navy gradient mark on white |

### Functional Semantic Status Colours (Mode-Adaptive)
Reserved exclusively for operational states (cohort status, registration decisions, delivery results, verification results, destructive actions):
- **Success / Active / Accepted / Valid / Sent (`.ii-status-success`):** Emerald fill + border (`#a7f3d0` dark / `#065f46` light).
- **Danger / Error / Rejected / Revoked / Failed (`.ii-status-danger`):** Rose fill + border (`#fecdd3` dark / `#9f1239` light).
- **Info / Reminder / Pending Review / Processing (`.ii-status-info`):** Sky fill + border (`#bae6fd` dark / `#075985` light).
- **Follow-up / Clarification (`.ii-status-violet`):** Violet fill + border (`#ddd6fe` dark / `#5b21b6` light).
- **Neutral / Archived / Completed (`.ii-status-neutral`):** `--ii-surface-subtle` + `--ii-surface-border` + `--ii-ink-muted`.

---

## 4. Typography System

All fonts are loaded via `next/font/google` in `app/layout.tsx` and mapped into Tailwind v4 `@theme inline` in `app/globals.css`:

| Family | Variable & Class | Weights | Assigned Roles |
| :--- | :--- | :--- | :--- |
| **Space Grotesk** | `--font-space-grotesk` (`.font-display`, `.ii-heading`, `.ii-brand-text`) | `500`, `600`, `700` | Wordmark (`IDEATE & INNOVATE`), `h1`–`h6`, card titles, metric figures, modal headings |
| **JetBrains Mono** | `--font-jetbrains-mono` (`.font-sans`, `.font-mono`) | `400`, `500`, `600`, `700` | Global `body` copy, descriptions, form inputs, labels, tables, certificate IDs, timestamps |
| **Sora** | `--font-sora` (`.font-cta`, all `button`, `.ii-btn-primary`, `.ii-btn-secondary`) | `500`, `600`, `700` | All interactive buttons, primary/secondary CTAs, nav action triggers, form submit controls |

### Monospace & Layout Guardrails
- Because `JetBrains Mono` has wider glyph advances than proportional sans fonts, use `min-w-0` on flex/grid text wrappers, `truncate` only on constrained single-line headers, `text-sm` (`14px`) with `leading-6` (`1.5rem`) for comfortable paragraph density, and generous horizontal padding (`px-4 sm:px-8`) so mobile viewports (`360px`) never overflow horizontally.
- Hero headline scale: `text-4xl sm:text-6xl` (`Space Grotesk`, `font-semibold`, `leading-[1.05]`, `tracking-tight`).

---

## 5. Brand Assets & Atmospheric Layer

### Static Brand Assets (`public/`)
- **`public/logo.png` (`480×480`):** Official transparent icy-blue gradient I&I mark. Rendered directly in Dark Mode and used as a CSS alpha mask source (`.ii-logo-masked`) in Light Mode via `client/src/components/BrandLogo.tsx`.
- **`public/logo-master.png` (`480×480`):** Original deep-blue gradient master asset preserved for reference and print/certificate artwork.
- **`public/favicon.png` (`192×192`):** Site & PWA notification icon.
- **`public/preview.png` (`1200×630`):** Open Graph & Twitter social sharing card.

### Logo Rendering Rules (`<BrandLogo />`)
- **Unframed on public header:** Never wrap the header logo in a circle, pill frame, or enclosing border. Render `<BrandLogo className="h-10 w-10 shrink-0" />` directly beside the wordmark so it never shrinks on small screens.
- **Stable aspect ratio:** Always preserve `shrink-0` and explicit width/height pairs.

### Atmospheric Floating Logo Background (`FloatingLogoBackground.tsx`)
- Powered by **GSAP** (`gsap.matchMedia()`) mounted inside `app/providers.tsx` across the application (`pointer-events-none fixed inset-0 z-0 select-none overflow-hidden`, `aria-hidden="true"`).
- Uses the official `/logo.png` in Dark Mode (`.ii-floating-logo-dark` with `drop-shadow-[0_0_24px_rgba(206,218,255,0.22)]`) and `.ii-logo-masked` in Light Mode (`.ii-floating-logo-light` at `0.78` group opacity) switched via pure CSS so theme toggles never reset GSAP tweens.
- **Three independent depth layers (16 desktop instances / 8 mobile instances):**
  - **Background (`z-[1]`):** `38–52px`, opacity `0.15–0.20`, slow upward transit (`38–45s`).
  - **Middle (`z-[2]`):** `74–98px`, opacity `0.25–0.32`, moderate transit (`25–30s`).
  - **Foreground (`z-[3]`):** `124–156px`, opacity `0.34–0.41`, brisk transit (`18–21s`).
- Each instance runs an independent upward leg (`ease: "none"`) with horizontal sine sway + subtle rotational drift (`ease: "sine.inOut"`), recycling cleanly below the viewport (`curVh + size + 48`) after exiting the top (`-(size + 48)`).
- Under `@media (prefers-reduced-motion: reduce)`, GSAP places static staggered instances without motion tweens and CSS transitions collapse to `0.001ms`.
- Overlaid subtly with `.grid-lines` (`48px × 48px` architectural grid at `4%–4.5%` opacity) inside `<PageShell>`.

---

## 6. Reusable Surfaces, Borders & Interactive Patterns

Defined in `app/globals.css`:
- **`.ii-page-shell`:** Primary full-viewport shell applying `--ii-page-bg` and `--ii-ink`.
- **`.glass`:** Signature elevated container (`rounded-2xl` / `rounded-3xl`, blurred translucent gradient surface, `--ii-surface-border`, `--ii-surface-shadow`).
- **`.ii-header-surface` / `.ii-sidebar-surface`:** Frosted structural navigation chrome.
- **`.ii-floating-bar`:** Fixed bottom cohort-selection / contextual action bar (`--ii-floating-bg`, elevated shadow).
- **`.ii-gradient-border`:** `1px` crisp `--ii-logo-gradient` border mask for high-priority structural frames.
- **`.ii-btn-primary` / `.ii-btn-secondary`:** Mode-adaptive primary gradient CTA (`brightness(1.06)` hover, `active:scale-[.98]`) and crisp secondary outline button.
- **`.ii-input`:** Standard `rounded-xl` form field with `2px solid var(--ii-focus-outline)` `focus-visible` ring (`outline-offset: 2px`).
- **Interactive Motion (`motion/react` & CSS):** Restraint-first transitions (`animate-float-in`, `.35s cubic-bezier(.23,1,.32,1)`, subtle arrow translations on card hover). Avoid heavy layout thrashing.

---

## 7. Icon-First Navigation & Header Specification

### Public Header (`SiteHeader.tsx` & `SiteHeaderClient.tsx`)
- **Left Anchor:** Unframed `<BrandLogo className="h-10 w-10 shrink-0" />` + `IDEATE & INNOVATE` wordmark (`Space Grotesk`, `truncate`, `tracking-[.1em] sm:tracking-[.2em]`).
- **Right Controls (`flex shrink-0 items-center gap-2 sm:gap-5`):**
  - **Desktop Navigation (`hidden sm:flex`):** Icon-first links (`<Icon className="h-4 w-4 shrink-0" aria-hidden="true" />` paired with concise label) for primary routes (`Home`, `Cohorts`, `Gallery`, `Partner`, `About`, `Contact` and quick service access as Phase 6 routes come online). Current active route uses `.ii-text` + subtle bottom/background accent; inactive uses `.ii-text-muted` hovering to `--ii-ink`.
  - **Theme Toggle (`<ThemeToggle />`):** Always visible on both desktop and mobile header, fixed `h-9 w-9` square icon-only button (`Sun` in dark mode, `Moon` in light mode) with dynamic `aria-label` and `title`.
  - **Mobile Menu Trigger (`sm:hidden`):** Fixed `h-9 w-9` square icon-only button (`Menu` / `X`) with `aria-expanded`, `aria-controls="mobile-nav-menu"`, `aria-label`, `title`, Escape-key return focus, outside-pointer dismissal, and auto-close on route selection. Inside `#mobile-nav-menu`, every link leads with its Lucide icon.

### Recommended Lucide Icon Map (Consistent Across Public & Admin)
- Home: `Home`
- About I&I: `Compass` / `Info`
- Cohorts / Directory: `CalendarDays` / `Layers`
- Registration: `ClipboardCheck`
- Attendance: `UserCheck` / `CheckSquare`
- Get DP / DP Studio: `Image` / `Sparkles`
- Get Certificate / Certificates: `Award`
- Verify Certificate: `BadgeCheck` / `ShieldCheck`
- Gallery: `Images`
- Faces of I&I / People: `Mic` / `Users`
- Partner With Us: `Handshake`
- Aurelith / Aurelian Community: `Globe` / `ExternalLink`
- FAQs: `HelpCircle`
- Contact / Inbox: `Mail` / `Inbox`
- Admin Settings / Audit / RBAC: `Settings` / `FileClock` / `ShieldCheck`

---

## 8. Page & Feature UX Architecture (Aligned with Product Brief v1.0)

### 8.1 Public Website Experience
1. **Homepage (`/`):**
   - **Hero:** Uncluttered centered composition (`min-h-[70vh]`, **no decorative eyebrow capsule badge**), bold headline (*"Learn. Build. Innovate."* or CMS-configured headline), concise value statement referencing Aurelith, primary CTA (`Explore Cohorts` + `ArrowRight`), secondary CTA (`Discover I&I`), and icon-led utility share trigger.
   - **About I&I & Value Pillars:** Three clean `.glass` cards for **Imagine**, **Create**, **Innovate** (icon-led headers, generous negative space).
   - **Explore Cohorts:** Dynamically published cohorts displayed cleanly via `<ProgramCard />` grid (switching status indicators from `rounded-full` capsules to crisp `rounded-md` architectural tags).
   - **Who I&I Is For & Our Approach:** Audience matrix + visual step progression (`Discover → Participate → Experiment → Grow`).
   - **Community, Gallery Highlights, FAQs & Final CTA:** Curated media strip, accordion FAQs (Radix Accordion), Aurelian Community external link band (explicitly noting independent application/screening), partner invitation banner, and multi-column **Footer** (I&I links, Participant Services: *Get DP*, *Get Certificate*, *Verify Certificate*, official Aurelith link & verified social links, legal links).
2. **Cohort Directory (`/cohorts` & existing `/programs`):**
   - Filterable tabs/controls with leading icons for `All`, `Upcoming`, `Active`, `Completed`, `Archived`. Card metadata shows title, theme/edition tag, short description, dates (in cohort timezone), and state-aware primary action.
3. **Individual Cohort Pages (`/cohorts/[slug]` & `/programs/[slug]`):**
   - **Empty-section rule:** Administrators configure visible sections per cohort; sections without content never render.
   - **State-aware action bar:** Defaults dynamically by cohort state & admin release config (`Register`, `Get DP`, `Attendance` hidden until cohort starts, `Get Certificate` hidden until configured release timestamp, `Gallery`).
   - Showcases approved `Faces of I&I` (person & organisation cards grouped by role without duplicate profile cards when a person holds multiple roles) and published `Partners & Sponsors` (never exposing monetary contribution figures).
4. **Participant Services (Mobile-First):**
   - **Registration (`/register` / inline cohort modal/page):** Schema-driven cohort-specific fields, clear inline validation, duplicate feedback, consent checkbox, zero LMS signup walls.
   - **Attendance (`/cohorts/[slug]/attendance`):** Checks live server session window. If closed: displays clear closed-sheet notice, configured WhatsApp/Email support contacts, and `>60%` certificate eligibility reminder (architectural `.glass` notice block, not a pill). If open: search registered name → minimal non-PII match list → email OTP challenge → confirmation (*"Thank you for attending! We hope you achieve something meaningful today."*).
   - **Get DP (`/get-dp`):** Minimal 2-field mobile-friendly studio (`Upload portrait` + `Enter name`), live template preview, instant download button, and prewritten social share text with one-tap icon `Copy` button.
   - **Get Certificate (`/get-certificate`):** Two-field gate (`Full name` + `Unique certificate ID`), generic safe error copy on mismatch, instant authorized download on valid match.
   - **Verify Certificate (`/verify-certificate`):** Tabbed switcher between **Cohort + ID Suffix** and **Full Certificate ID**; displays clear visual card for **Valid**, **Revoked**, or **Not Found** without exposing private data or internal IDs.
5. **Partner With Us (`/partner-with-us` & `/partner`):**
   - Headline: *"Let's Build Something Meaningful Together."*
   - Multi-step progressive form: Step 1 (Category: `Partner` / `Sponsor` / `Affiliate` + Target Cohort) → Step 2 (Organisation Details & Logo Upload) → Step 3 (Contribution Arrangement: `Free Collaboration`, `Monetary Contribution` with admin minimum validation & Paystack checkout handoff, or `Asset-Based / In-Kind Contribution`) → Confirmation / Payment Pending screen.
6. **Discovery, Support & Legal Pages:**
   - **About (`/about`), Aurelith (`/aurelith` — etymology *Aureus + Lith* & external Visit Aurelith CTA), Community (`/community` — Aurelian Community pathway & external CTA), Central Gallery (`/gallery`), FAQs (`/faqs`), Contact (`/contact`), Privacy & Terms (`/legal/privacy`, `/legal/terms`).**

### 8.2 Administrator Console (`/admin`)
- **Shell Pattern:** Fixed collapsible sidebar (`w-72` expanded / `w-16` icon-only collapsed rail with hover popover menu, state persisted in `localStorage["admin-sidebar-collapsed"]`) + sticky top bar (`h-16`) showing breadcrumb (`Operations / {Module}`) and icon-only `<ThemeToggle />`.
- **Modular Growth Path (Expanding current 11 tabs toward Product Brief v1.0's 15 Modules):**
  1. Dashboard (`LayoutDashboard`)
  2. Cohort Management (`CalendarDays` — lifecycle, configurable sections, timelines, actions, committee invite links)
  3. Registration Management (`Users` — auto/manual mode badge, search, paginated table, bulk review, CSV export)
  4. Attendance Management (`UserCheck` — session windows, timezone awareness, override with mandatory audit reason, `>60%` eligibility overview)
  5. DP Studio (`Image` — normalized coordinate template editor, dimensions/crop preview, publication toggle)
  6. Certificate Studio (`FileBadge` — artwork upload, text/ID coordinates, font/alignment live preview)
  7. Certificate Issuance (`Award` — auto/manual eligibility queue, batch/individual trigger, failed job retry)
  8. Certificate Records (`BadgeCheck` — search, issuance history, reissue/revocation controls)
  9. Gallery Management (`Images` — cohort uploads, captions, publish toggles, central gallery curation)
  10. Partnership Management (`Handshake` — independent application vs payment states, Paystack verification info, committee invite dispatch, public profile approval)
  11. Faces of I&I / Profiles (`Mic` — Person & Organisation directories + per-cohort role assignment)
  12. Communications (`Mail` — Brevo templates, cohort audience targeting, delivery status & webhook log, scheduled reminders)
  13. Site Content (`Globe` — homepage copy, Aurelith/Community verified links, FAQs, WhatsApp/support contacts)
  14. Settings (`Settings` — admin RBAC matrix, invite links, minimum partnership contribution, platform config)
  15. Audit Records (`FileClock` — append-only, filterable operational trail)
- **RBAC Restraint:** Only render sidebar modules and action buttons permitted for the authenticated admin's roles/permissions—while always enforcing authorization on the server.

---

## 9. Scoped Sub-Systems & Outbound Email Exception

- **Mail Composer (`client/src/components/mail-composer/styles.css`):** Rich editor styles and local CSS variables (`--ink`, `--teal`, `--accent`, `--mint`, `--warm`) are strictly wrapped inside `.mail-composer-scope` so they never leak into `:root`, `body`, or theme tokens.
- **Outbound Transactional Emails (`server/email.ts`, `client/src/components/mail-composer/email.ts`, `InboxAdmin.tsx`):** Email HTML templates retain inline styles and email-client-safe hex colours so Brevo transactional emails render reliably in Gmail, Outlook, and Apple Mail regardless of recipient client dark-mode quirks.
