# Getting Started

This guide walks you through setting up VRC from scratch. Choose the path that fits your setup:

- **[Option A: Docker](#option-a-docker)** — Easiest. No need to install Node.js or system dependencies. Everything runs in containers.
- **[Option B: Local (Node.js)](#option-b-local-nodejs)** — Traditional setup. Gives you faster hot-reload and direct access to the tools.

Both options get you to the same result: the app running at http://localhost:3000.

---

## Option A: Docker

The simplest way to run VRC. All dependencies (Node.js, ImageMagick, Ghostscript, LibreOffice) are pre-installed inside the containers.

### 1. Install Docker

Download and install [Docker Desktop](https://www.docker.com/products/docker-desktop/) for your platform:

- **macOS**: Download the `.dmg` from Docker Desktop, drag to Applications, and open it
- **Windows**: Download the installer, run it, and restart your computer if prompted. Make sure WSL 2 is enabled (Docker Desktop will guide you)
- **Linux**: Follow the [official install instructions](https://docs.docker.com/engine/install/) for your distro, then install [Docker Compose plugin](https://docs.docker.com/compose/install/linux/)

After installing, make sure Docker is running (look for the Docker icon in your system tray / menu bar).

**Verify the installation:**

```bash
docker --version          # Should show Docker version 20+
docker compose version    # Should show Docker Compose v2+
```

> **Tip:** On macOS/Windows, Docker Desktop includes Docker Compose. On Linux, you may need to install the `docker-compose-plugin` package separately.

### 2. Clone the project

```bash
git clone https://github.com/jagoncalves14/analise-relatorio-de-contas.git vrc
cd vrc
```

### 3. Configure environment

```bash
cp .env.example .env
```

Open `.env` in any text editor and set your values:

```bash
# REQUIRED — Encrypts session cookies. Any random string with 32+ characters.
# Generate one with: openssl rand -base64 48
NUXT_SESSION_PASSWORD=your-random-string-at-least-32-characters-here

# OPTIONAL — Your OpenAI API key. Needed only for AI report extraction.
# Leave as XXXX to browse the app without AI features.
NUXT_OPENAI_API_KEY=XXXX
```

> **Note:** `NUXT_PDF_RENDERER_URL` is automatically set to `http://pdf-renderer:8080` inside Docker — you don't need to change it.

### 4. Start the app

```bash
docker compose up
```

The first run downloads base images and builds the containers — this takes a few minutes. Subsequent starts are much faster.

Once you see the Nuxt server output, open **http://localhost:3000** in your browser.

> **To run in the background:** `docker compose up -d`
> **To stop:** `docker compose down`
> **To rebuild after code changes:** `docker compose up --build`

### 5. Login

A default admin account is created automatically:

| Field | Value |
|-------|-------|
| **Email** | `admin@app.local` |
| **Password** | `admin123!` |

You're all set! Skip ahead to [What's Next?](#whats-next).

---

## Option B: Local (Node.js)

Run the app directly on your machine. Gives you faster hot-reload during development.

### 1. Install prerequisites

| Tool | Minimum Version | How to check |
|------|----------------|--------------|
| **Node.js** | v18.0+ (v22+ recommended) | `node --version` |
| **pnpm** | v9.0+ | `pnpm --version` |
| **Git** | Any recent version | `git --version` |

If you already have these installed, skip to [step 2](#2-clone-the-project-1).

#### Install Node.js

**macOS:**

```bash
# Option A: Homebrew (recommended)
brew install node

# Option B: Download the LTS installer from https://nodejs.org
```

**Windows:**

1. Go to https://nodejs.org
2. Download the **LTS** version
3. Run the installer — accept all defaults
4. Restart your terminal after installation

**Linux (Ubuntu/Debian):**

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

> **Tip:** If you work on multiple Node.js projects, consider [Volta](https://volta.sh) or [nvm](https://github.com/nvm-sh/nvm) to manage Node versions.

#### Install pnpm

```bash
npm install -g pnpm
```

Verify: `pnpm --version` should show 9.x.x or higher.

### 2. Clone the project

```bash
git clone https://github.com/jagoncalves14/analise-relatorio-de-contas.git vrc
cd vrc
```

### 3. Install dependencies

```bash
pnpm install
```

This installs all dependencies for both the Nuxt app and the PDF renderer microservice (via the `postinstall` script). May take a minute or two the first time.

> **If you see errors about "esbuild" or "sharp"**, try `pnpm install --force`.

### 4. Configure environment

```bash
cp .env.example .env
```

Open `.env` in your code editor:

```bash
# REQUIRED — Encrypts session cookies. Any random string with 32+ characters.
# Generate one with: openssl rand -base64 48
NUXT_SESSION_PASSWORD=your-random-string-at-least-32-characters-here

# OPTIONAL — Your OpenAI API key. Needed only for AI report extraction.
# Leave as XXXX to browse the app without AI features.
# See docs/credentials.md for how to get a key.
NUXT_OPENAI_API_KEY=XXXX

# PDF renderer URL — default works for local dev (started by pnpm dev)
NUXT_PDF_RENDERER_URL=http://localhost:8080
```

**For local development, you only need to set `NUXT_SESSION_PASSWORD`.** The database, file storage, and auth all work locally without any cloud accounts.

> **Important:** `.env` is in `.gitignore` — it will never be pushed to Git.

### 5. Start the development server

```bash
pnpm dev
```

This starts two processes concurrently:
- **Nuxt app** at http://localhost:3000
- **PDF renderer microservice** at http://localhost:8080

> **First run is slower** — Nuxt compiles the app and NuxtHub creates the local SQLite database. Subsequent starts are much faster.

To run just the Nuxt app without the PDF renderer:

```bash
pnpm dev:nuxt
```

### System dependencies for PDF analysis (optional)

The PDF renderer needs **ImageMagick**, **Ghostscript**, and **LibreOffice** installed on your machine to convert documents to images. These are only needed if you want to run AI report extraction.

**macOS:**

```bash
brew install imagemagick ghostscript
brew install --cask libreoffice
```

**Ubuntu/Debian:**

```bash
sudo apt-get install -y imagemagick ghostscript libreoffice-core libreoffice-calc libreoffice-writer fonts-liberation
```

See the [PDF Renderer docs](./pdf-renderer.md#local-setup-without-docker) for full details including Windows instructions.

> **Tip:** If you don't want to install these, use the [Docker setup](#option-a-docker) instead — it includes everything.

### 6. Login

A default admin account is created automatically when the database is empty:

| Field | Value |
|-------|-------|
| **Email** | `admin@app.local` |
| **Password** | `admin123!` |

---

## What's Next?

At this point you have a fully working app — auth, user management, file uploads, dark mode, and bilingual support. No cloud accounts needed.

**When you're ready to go further:**

| When you want to... | Read this |
|---------------------|-----------|
| Enable AI document analysis | [Credentials guide](./credentials.md#openai-api-key) — get an OpenAI key |
| Learn about the PDF renderer | [PDF Renderer guide](./pdf-renderer.md) — setup, API, deployment |
| Add tables or modify the database | [Database guide](./database.md) — schema, migrations, tips |
| Deploy to production | [Deployment guide](./deployment.md) — ship to Cloudflare |
| Fix something that's broken | [Troubleshooting](./troubleshooting.md) — common errors |

---

## Quick Reference

| Command | What it does |
|---------|-------------|
| `pnpm dev` | Start Nuxt + PDF renderer (http://localhost:3000) |
| `pnpm dev:nuxt` | Start Nuxt only (no PDF renderer) |
| `pnpm build` | Build for production |
| `pnpm preview` | Preview production build locally |
| `pnpm lint` | Check code for style issues |
| `pnpm lint:fix` | Auto-fix lint issues |
| `npx drizzle-kit generate` | Generate DB migration after schema changes |
| `npx drizzle-kit studio` | Visual database browser |
| `npx nuxthub deploy` | Deploy to Cloudflare |
| `docker compose up` | Start everything with Docker |
| `docker compose up --build` | Rebuild and start with Docker |
| `docker compose down` | Stop Docker containers |
