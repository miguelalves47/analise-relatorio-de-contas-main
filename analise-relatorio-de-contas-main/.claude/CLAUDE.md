# AI Webapp Template — Project Instructions

## Project Overview

Nuxt 4 full-stack template for AI-powered document processing webapps. Deployed on NuxtHub (Cloudflare).

## Tech Stack

- **Nuxt 4** with `app/` directory structure
- **NuxtHub** (`@nuxthub/core`) — Cloudflare D1 database + R2 blob storage
- **Shadcn Vue** with `UI` prefix — all components in `app/components/ui/`
- **Tailwind CSS v4** via `@tailwindcss/vite` plugin (NOT v3 config format)
- **Drizzle ORM** with SQLite dialect for D1
- **nuxt-auth-utils** for sealed cookie session auth
- **vee-validate + Zod v3** for form validation
- **OpenAI GPT-4o Vision** for document analysis
- **pnpm** as package manager

## Key Conventions

### Database

- Schema: `server/db/schema.ts`
- Query functions: `server/utils/queries/*.ts`
- Never use `db` directly in API routes — always go through query functions
- `queryX()` returns data or `null`/`[]`, `getX()` returns data or throws 404
- All IDs are nanoid text strings
- Timestamps use `integer('...', { mode: 'timestamp' })`

### Server Utils & Auto-imports

- NuxtHub auto-imports: `db` (Drizzle client), `schema` (DB schema), `blob` (R2 storage)
- `server/utils/drizzle.ts` exports Drizzle operators only (eq, and, or, desc, asc, sql)
- `server/utils/auth.ts` exports `requireAuth(event)` and `requireRole(event, roles)`
- Query functions use `db` and `schema` directly (auto-imported by NuxtHub)

### Components

- Shadcn Vue components use `UI` prefix: `UIButton`, `UICard`, `UIDialog`, etc.
- Forms always use vee-validate with Zod schemas
- Use `UIAlertDialog` for confirmations, never native `confirm()`
- Toast notifications via `vue-sonner` (`<UISonner />` in app.vue)

### Design System (Minimal Polished)

The design aesthetic is **minimal but polished**, inspired by Nuxt DevTools, Linear, and Vercel. NOT brutalist, NOT generic AI slop. Every interface should feel intentional, refined, and production-grade.

When building or modifying UI, automatically apply the `/frontend-design` skill guidelines.

#### Typography
- Choose a distinctive, modern sans-serif for body text (e.g. DM Sans, General Sans, Satoshi) — avoid generic defaults (Inter, Roboto, Arial)
- Pair with a matching monospaced font for data/code (e.g. DM Mono, JetBrains Mono)
- Body: 15px (0.9375rem) with line-height 1.6 — between default 14px and 16px for readability
- Labels: `text-sm` minimum (never `text-xs` for interactive labels)
- Input/button heights: `h-10` (not `h-9`)
- Sentence case for all labels — never ALL CAPS except small tracking-wider section headers

#### Color & Theme
- Brand colors defined as OKLCH scales in `app/assets/css/main.css` (`--color-brand-*`, `--color-accent-*`)
- Semantic tokens (primary, secondary, accent, muted, etc.) derive from brand scales
- Dominant brand color with sharp accent — avoid timid, evenly-distributed palettes
- Light mode: clean white cards, subtle muted backgrounds
- Dark mode: NOT "too dark" — use brand-tinted dark backgrounds (not pure black), lighter values for depth. Accent color becomes primary in dark mode

#### Spatial Composition & Borders
- Rounded corners: `rounded-lg` for cards/inputs, `rounded-xl` for larger containers
- Soft 1px borders (`border-border`) — no thick borders, no `border-2+` on containers
- Generous negative space with controlled density
- Subtle shadows for elevation, not heavy drop shadows

#### Motion & Interaction
- View transitions enabled (`viewTransition: true` in Nuxt config)
- Disable view transition animation on sticky headers
- Light/dark mode via `@nuxtjs/color-mode` (system preference default)
- Hover states: `hover:bg-muted` for subtle interaction feedback
- Loading states: `animate-pulse` for skeleton content

#### What to AVOID
- Generic AI aesthetics: overused fonts (Inter, Roboto, Arial), purple gradients on white
- Brutalist patterns: monospace body text, thick black borders, border-radius: 0, uppercase labels
- Cookie-cutter layouts — each page should feel purposeful
- Heavy visual noise — prefer restraint and precision

### API Route Patterns

- Auth: `requireAuth(event)` returns `{ id, email, name, firstName, lastName, avatarUrl, role }`
- Role check: `requireRole(event, ['admin', 'manager'])` throws 403 if unauthorized
- Validation: use `readValidatedBody(event, zodSchema.parse)` with Zod
- File uploads: use `readMultipartFormData(event)` + `blob.put()`
- OpenAI key: `useRuntimeConfig().openaiApiKey` (server-only)

### NuxtHub Specifics

- `db` — auto-imported Drizzle database client
- `schema` — auto-imported database schema object
- `blob` — auto-imported R2 blob storage client
- `db` is NOT available at Nitro plugin init time — use request hooks instead
- D1 is SQLite — no PostgreSQL features

## File Locations

| What              | Where                       |
| ----------------- | --------------------------- |
| Nuxt config       | `nuxt.config.ts`            |
| DB schema         | `server/db/schema.ts`       |
| Query functions   | `server/utils/queries/*.ts` |
| API routes        | `server/api/**/*.ts`        |
| Services          | `server/services/*.ts`      |
| PDF Renderer      | `services/pdf-renderer/`    |
| Pages             | `app/pages/*.vue`           |
| Layouts           | `app/layouts/*.vue`         |
| Composables       | `app/composables/*.ts`      |
| Shadcn components | `app/components/ui/`        |
| Tailwind theme    | `app/assets/css/main.css`   |
| Shadcn config     | `components.json`           |

### Formatting

- Uses **ESLint** for formatting: `pnpm eslint --fix <files>`

## Analysis Modes

Two extraction modes, chosen at upload time via a split button:

| Mode | DB value | Description |
|------|----------|-------------|
| **Direct** | `direct` | Fast automatic extraction → validation → done. No human review step. |
| **Careful** | `careful` | Adds confidence levels + source page attribution. After extraction, enters `pending_review` for manual review against page images before confirming. Uses higher `max_tokens` (8192 vs 4096). Page images stored in R2 (`pageImages` field). |

- Mode stored in `reportAnalyses.mode` (default: `direct`)
- Status flow — direct: `pending → processing → completed/failed`
- Status flow — careful: `pending → processing → pending_review → completed/failed`
- `ReviewState.vue` shown only in careful mode (`pending_review` status)
- `POST /api/report-analyses/[id]/confirm` finalises a careful analysis

### Validation & Self-Correction Loop

After extraction, the server runs up to 2 validation → correction cycles (`MAX_CORRECTION_ATTEMPTS = 2`) in `reportExtractor.ts`. If all critical errors clear on any attempt, the loop exits early.

**Validation checks** (`validateExtraction`):
1. **Sign correctness** — costs (COGS, SGA, depreciation, interest, taxes) must be ≤ 0; revenue and assets must be ≥ 0
2. **P&L cascade sanity** — computed net margin must be within ±100%
3. **Balance sheet identity** — Total Assets = Total Liabilities + Total Equity (1% tolerance)
4. **Cross-check totals** — computed sums (net income, total assets, total liabilities, total equity) compared against the printed totals the AI read from the PDF
5. **Unit plausibility** — detects if `unit` is likely wrong (e.g. "units" with revenue < 10k, or "thousands" with revenue > 100M)

Errors with `severity: 'error'` trigger a correction attempt (re-sends pages + error list to GPT-4o). Warnings (`severity: 'warning'`) are logged but don't trigger correction. If errors remain after max attempts, the analysis completes with a warning recommending manual verification.

## Common Gotchas

- Zod must be v3 (not v4) — `@vee-validate/zod` requires it
- Tailwind v4 uses CSS-based config (`@theme` in CSS), not `tailwind.config.ts`
- NuxtHub D1 is SQLite — use `integer` for booleans, `text` for JSON, no native enums
- Shadcn Vue components may use `reka-ui` (v2) or `radix-vue` (v1) — both are installed
- Server utils in `server/utils/` are auto-imported by Nitro
- The admin seed plugin uses a request hook, not plugin init, because D1 isn't ready at init
