# API Keys & Credentials

This guide explains how to get every credential the app uses, what each one does, and when you actually need them.

---

## What Do I Need to Run Locally?

**Just one thing:** a session password (any random string you make up). That's it.

Everything else is optional for local development. The app boots with a local SQLite database and local file storage — no cloud accounts required.

| Credential | Local Dev | Production | Purpose |
|-----------|-----------|------------|---------|
| [Session Password](#session-password) | **Required** | **Required** | Encrypts login cookies |
| [OpenAI API Key](#openai-api-key) | Optional | Optional | AI document analysis |
| [PDF Renderer](#pdf-renderer) | Optional | Optional | Better PDF analysis quality |
| [NuxtHub / Cloudflare](#nuxthub--cloudflare) | Not needed | **Required** | Cloud deployment |

> **TL;DR for local dev:** Run `cp .env.example .env`, set `NUXT_SESSION_PASSWORD` to any 32+ character string, and run `pnpm dev`. You're done. Come back here when you want to enable AI features or deploy.

---

## Session Password

**What it does:** Encrypts user session cookies so they can't be tampered with.

**How to create one:** It's not from an external service — just any random string of 32+ characters.

```bash
# Generate a random string (macOS / Linux)
openssl rand -base64 48

# Or use Node.js
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

Copy the output and paste it into your `.env`:

```bash
NUXT_SESSION_PASSWORD=dG9wIHNlY3JldCBzdHJpbmcgdGhhdCBpcyBhdCBsZWFzdCAzMiBjaGFyYWN0ZXJzIGxvbmc=
```

> **In production:** Use a different password than your development one. If you ever change it, all active user sessions are invalidated (users must log in again).

---

## OpenAI API Key

**What it does:** Lets the app send documents to OpenAI's GPT-4o Vision model for AI-powered analysis.

**Cost:** Pay-per-use. GPT-4o Vision is ~$2.50/1M input tokens. A few dollars covers hundreds of document analyses during development.

### Step-by-step

1. **Create an OpenAI account**
   - Go to https://platform.openai.com/signup
   - Sign up with email or Google/Microsoft/Apple

2. **Add billing (if needed)**
   - Go to https://platform.openai.com/settings/organization/billing
   - New accounts sometimes get free trial credits ($5–$18 depending on the promotion)
   - If not, add a payment method. You can set a monthly spending limit to avoid surprises

3. **Create an API key**
   - Go to https://platform.openai.com/api-keys
   - Click **"Create new secret key"**
   - Name it something descriptive (e.g., "my-app-dev")
   - **Copy the key immediately** — you won't be able to see it again
   - The key looks like: `sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx`

4. **Add it to your `.env`**

```bash
NUXT_OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx
```

### Security tips

- Never share your API key or commit it to Git
- Create separate keys for development and production
- Set a monthly spending limit at https://platform.openai.com/settings/organization/limits
- If a key is compromised, revoke it immediately at https://platform.openai.com/api-keys

> **No key yet?** The app works fine without it. Authentication, file uploads, user management — everything works. You just can't use the "Analyze" button on documents.

---

## PDF Renderer

**Local dev:** Optional. Only needed if you want to analyze PDF documents with higher quality.
**Production:** Optional. Same — only if your app processes PDFs.

See the dedicated **[PDF Renderer guide](./pdf-renderer.md)** for setup instructions.

---

## NuxtHub / Cloudflare

> **Not needed for local development.** NuxtHub automatically uses a local SQLite file and local folder for file storage when running `pnpm dev`. You only need this when you're ready to deploy.

**What it does:** NuxtHub deploys your app to Cloudflare's global edge network. It also provides the database (D1) and file storage (R2) in production.

**Cost:** Cloudflare's free tier is generous and enough for most projects.

### Cloudflare Free Tier Limits

| Service | What it does | Free tier |
|---------|-------------|-----------|
| **Workers** | Runs your server code | 100,000 requests/day |
| **D1** | SQLite database | 5M row reads/day, 100K writes/day |
| **R2** | File storage (like S3) | 10GB storage, 10M reads/month |

### Step-by-step

1. **Create a Cloudflare account** (if you don't have one)
   - Go to https://dash.cloudflare.com/sign-up
   - The free plan is all you need

2. **Connect NuxtHub to Cloudflare**
   - Go to https://admin.hub.nuxt.com
   - Sign in with your GitHub account
   - NuxtHub will prompt you to link your Cloudflare account
   - Authorize the connection

3. **Deploy** (when you're ready)

```bash
npx nuxthub deploy
```

See [deployment.md](./deployment.md) for the full deployment guide.
