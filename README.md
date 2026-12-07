# IDEATE & INNOVATE

**IDEATE & INNOVATE (I&I)** — organised by **Aurelith** — is a Next.js 15 App Router web platform for discovering cohorts, managing participant registrations, orchestrating communications, and supporting partnerships across initiatives.

> **Product & Architecture Documentation:**
> - Product requirements and v1.0 roadmap: [`product brief.md`](./product%20brief.md)
> - Technical architecture & Supabase domain specification: [`architecture-implementation.md`](./architecture-implementation.md)
> - Visual system, icon-first UX rules, and dual-theme specification: [`design.md`](./design.md)
> - Scheduled reminder & follow-up runner guide: [`SCHEDULING.md`](./SCHEDULING.md)

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, React Server Components, Route Handlers) & React 19
- **Styling & Animation:** Tailwind CSS v4, GSAP (`FloatingLogoBackground`), Motion (`motion/react`), Lucide React icons, Space Grotesk / JetBrains Mono / Sora typography
- **API & Data:** tRPC v11 (`/api/trpc/[trpc]`), Drizzle ORM, PostgreSQL (`postgres` driver, Supabase Supavisor transaction-pooler safe)
- **Storage & Email:** Supabase Storage REST (`server/storage.ts`, with local dev fallback), Brevo Transactional Email API (`server/email.ts`), Vercel Cron (`/api/cron/reminders`)
- **Testing & Quality:** Vitest, TypeScript (`tsc --noEmit`), ESLint (`eslint-config-next`)

---

## Main Application Routes

| Route | Purpose |
| --- | --- |
| `/` | Public homepage with featured cohort, community links, and partner CTA |
| `/programs` | Public cohort directory |
| `/programs/[slug]` | Individual cohort detail page with schedule, speaker showcase, and registration CTA |
| `/register` | Public participant cohort registration flow |
| `/partner` | Partnership inquiry submission form |
| `/contact` | General contact submission form |
| `/auth` | First-administrator bootstrap setup (when `users` is empty) or administrator sign-in |
| `/auth/signup/[token]` | Invited administrator onboarding via one-time token |
| `/admin` | Protected multi-tab administration console |
| `/admin/invite/[token]` | Administrative invite acceptance route |
| `/api/trpc/[trpc]` | tRPC HTTP API endpoint |
| `/api/cron/reminders` | Secured Vercel Cron endpoint for scheduled reminder/follow-up emails |
| `/robots.txt` & `/sitemap.xml` | Dynamic SEO crawl directives and sitemap |

---

## Authentication

Administrator authentication currently uses email-and-password credentials stored as scrypt hashes paired with signed HTTP-only JWT session cookies (`JWT_SECRET`).

- When the `users` table is empty, `/auth` enables first-administrator setup (optionally gated by `BOOTSTRAP_ADMIN_TOKEN`).
- Subsequent administrators are onboarded strictly via one-time invite links generated from `/admin`.
- Google and public student/participant accounts are not used (I&I is intentionally non-LMS).

---

## Environment Configuration

Copy `.env.example` to `.env.local` for local development and never commit secrets.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL / Supabase connection string (use Transaction Pooler port `6543` on serverless; direct `5432` or pooler works for migrations) |
| `POSTGRES_URL` | Automatic connection string fallback provided by the Vercel–Supabase integration |
| `ALLOW_MEMORY_DB` | Non-production only (`true` enables ephemeral in-memory store with seeded cohorts when no DB URL is configured; ignored when `NODE_ENV=production`) |
| `JWT_SECRET` | Session cookie signing secret (`>= 16` chars required in production) |
| `BOOTSTRAP_ADMIN_TOKEN` | Optional private setup token (`>= 16` chars) required to create the first administrator |
| `PUBLIC_APP_URL` | Canonical public origin (used for SEO metadata, sitemaps, and email links) |
| `NEXT_PUBLIC_APP_URL` | Client-accessible canonical URL fallback |
| `CRON_SECRET` | Bearer secret (`>= 16` chars) authorizing `/api/cron/reminders` |
| `JOB_RUNNER_SECRET` | Shared job-runner secret (`>= 16` chars) validated in `server/_core/jobAuth.ts`; reserved for Phase 8 `/api/jobs/process-outbox` |
| `BREVO_API_KEY` | Server-side Brevo REST API key for transactional and scheduled emails |
| `SUPABASE_URL` | Supabase project URL for Storage REST uploads (`email-media` bucket) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service-role credential for Storage uploads |

---

## Local Development & Verification

```bash
npm install
npm run dev
```

Validation commands:

```bash
npm run check   # Type-check app and test suites
npm run lint    # ESLint checks
npm test        # Vitest unit & domain suite
npm run build   # Production Next.js build
```

---

## Database & Shared Supabase Caution

Schema definitions currently live in `drizzle/schema.ts` with SQL migrations under `drizzle/` and baseline DDL in `supabase/`.

```bash
npm run db:push   # Runs drizzle-kit generate && drizzle-kit migrate
```

> **Important — Shared Supabase Database Isolation:**  
> This application shares a Supabase PostgreSQL project/database across the wider Aurelith ecosystem. When executing Phase 4–6 database changes (per `architecture-implementation.md`), **do not** run unprefixed/unscoped table creation or `drizzle-kit push` against the default `public` schema without isolating I&I objects (either via a dedicated PostgreSQL schema such as `ii.*` with `schemaFilter` in `drizzle.config.ts`, or strict `ii_` prefixes across all tables, enums, indexes, and RLS helper functions) to avoid colliding with or dropping sibling tables.

---

## Deploying to Vercel

1. **Provision Supabase:** Obtain your Supabase Transaction Pooler URI (`DATABASE_URL`) or connect the Vercel–Supabase integration (`POSTGRES_URL`).
2. **Apply Database Schema:** Review and apply migrations to your target schema cleanly before deployment.
3. **Configure Vercel:** The repository includes `vercel.json` targeting the `nextjs` framework (`npm install` / `npm run build`). Set all required environment variables from the table above (including `PUBLIC_APP_URL`, `JWT_SECRET`, `BREVO_API_KEY`, and `CRON_SECRET`).
4. **Initialize First Admin:** Deploy and visit `/auth` while `users` is empty to create the initial Super Administrator account.
