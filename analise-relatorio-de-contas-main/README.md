# VRC — Visualizador de Relatório de Contas

> AI-powered financial report analysis tool for Portuguese companies. Upload a Relatório e Contas (Annual Report & Accounts), extract structured financial data with OpenAI GPT-4o Vision, visualize it with interactive charts and tables, and export to Excel.

---

## Quick Start

### With Docker (recommended)

No Node.js or system dependencies required — just [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/jagoncalves14/analise-relatorio-de-contas.git vrc
cd vrc
cp .env.example .env    # Set NUXT_SESSION_PASSWORD + NUXT_OPENAI_API_KEY
docker compose up
```

### Without Docker

Requires Node.js v18+ and pnpm v9+.

```bash
git clone https://github.com/jagoncalves14/analise-relatorio-de-contas.git vrc
cd vrc
pnpm install            # Installs root + PDF renderer deps (via postinstall)
cp .env.example .env    # Set NUXT_SESSION_PASSWORD to any 32+ char string
pnpm dev                # Starts both Nuxt + PDF renderer
```

Both options start the app at **http://localhost:3000**.

Login: `admin@app.local` / `admin123!`

> First time setting up? Follow the full **[Getting Started guide](./docs/getting-started.md)** for step-by-step instructions.

---

## Features

| Feature | Details |
|---------|---------|
| **Financial Report Extraction** | Three-phase AI pipeline — GPT-4o-mini for page detection, GPT-4o Vision for extraction, self-correcting validation loop |
| **Analysis Modes** | **Direct** — fast, fully automatic. **Careful** — adds confidence levels and a manual review step against source page images |
| **Self-Correcting Validation** | Up to 2 validation cycles checking sign correctness, P&L cascade, balance sheet identity (A = L + E), cross-check totals, and unit plausibility |
| **Interactive Visualization** | P&L cascade chart, margins analysis, balance sheet structure, asset composition donut chart |
| **Financial Statements** | Income Statement, Balance Sheet, and Cash Flow with YoY comparison |
| **Financial Ratios** | Profitability, Asset Utilization, Leverage, Liquidity, and Growth metrics |
| **Excel Export** | Download a filled workbook with all statements and auto-calculated ratios |
| **Auth & User Management** | Sealed cookie sessions, role-based access (admin/manager/user) |
| **Admin Prompt Editor** | Customizable AI extraction prompt with reset to default |
| **Dark Mode & Bilingual** | Light/dark mode, Portuguese and English |

---

## How It Works

1. **Upload** a PDF (Relatório e Contas) via drag-and-drop
2. **Choose mode** — **Direct** (fast, fully automatic) or **Careful** (includes confidence levels and manual review step)
3. **Render** — the [PDF renderer](./docs/pdf-renderer.md) converts pages to PNG images
4. **Identify** — GPT-4o-mini scans all pages at low detail to find financial statement pages
5. **Extract** — GPT-4o Vision extracts financial figures using a Portuguese SNC-compliant prompt
6. **Validate & Correct** — server-side validation loop checks accounting identities, sign correctness, and P&L sanity. Critical errors are sent back to GPT-4o for automatic correction (up to 2 cycles)
7. **Review** *(careful mode only)* — extracted values shown alongside source page images for manual verification
8. **Visualize** — interactive charts, tables, and KPI cards across tabs
9. **Export** — download a filled Excel workbook

---

## Tech Stack

| Technology | Purpose |
|------------|---------|
| [Nuxt 4](https://nuxt.com) | Full-stack Vue framework (`app/` directory structure) |
| [NuxtHub](https://hub.nuxt.com) | Cloudflare D1 (SQLite) + R2 (file storage) |
| [Shadcn Vue](https://www.shadcn-vue.com) | UI components (prefixed `UI`) |
| [Tailwind CSS v4](https://tailwindcss.com) | Utility-first CSS with OKLCH color tokens |
| [Drizzle ORM](https://orm.drizzle.team) | Type-safe SQLite queries |
| [OpenAI SDK](https://github.com/openai/openai-node) | GPT-4o / GPT-4o-mini Vision |
| [ExcelJS](https://github.com/exceljs/exceljs) | Server-side Excel template filling |

---

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start Nuxt + PDF renderer (http://localhost:3000) |
| `pnpm dev:nuxt` | Nuxt only (no PDF renderer) |
| `pnpm build` | Production build |
| `pnpm lint:fix` | Auto-fix style issues |
| `npx drizzle-kit generate` | Generate DB migration |
| `npx drizzle-kit studio` | Visual database browser |
| `npx nuxthub deploy` | Deploy to Cloudflare |
| `docker compose up` | Start everything with Docker |
| `docker compose up --build` | Rebuild and start with Docker |

---

## Documentation

| Guide | Description |
|-------|-------------|
| **[Getting Started](./docs/getting-started.md)** | Full setup walkthrough — Docker and Node.js paths, from installation to first login |
| **[Credentials](./docs/credentials.md)** | How to get OpenAI keys, Cloudflare account, session password |
| **[Database](./docs/database.md)** | Schema overview, adding tables, migrations, SQLite gotchas |
| **[PDF Renderer](./docs/pdf-renderer.md)** | System dependencies, API reference, local and production setup |
| **[Deployment](./docs/deployment.md)** | Ship to Cloudflare via NuxtHub |
| **[Troubleshooting](./docs/troubleshooting.md)** | Common errors and fixes for Node.js and Docker setups |

---

## License

MIT
