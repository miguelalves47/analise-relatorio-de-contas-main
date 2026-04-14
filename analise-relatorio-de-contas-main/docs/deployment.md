# Deployment

This app deploys to **Cloudflare** via **NuxtHub**. Cloudflare provides the server runtime (Workers), database (D1), and file storage (R2) — all with a generous free tier.

---

## Before You Deploy

Make sure you have:

1. A **Cloudflare account** (free) — https://dash.cloudflare.com/sign-up
2. **NuxtHub connected to Cloudflare** — https://admin.hub.nuxt.com
3. Your **environment variables** ready (see below)

See [credentials.md](./credentials.md#nuxthub--cloudflare) for detailed setup instructions.

---

## Deploy

```bash
npx nuxthub deploy
```

**First time:**
- NuxtHub will prompt you to link or create a project
- It automatically provisions a D1 database and R2 storage bucket
- Migrations are applied automatically on deployment

**Subsequent deploys:**
- Just run `npx nuxthub deploy` again
- Only changed files are uploaded
- New migrations are applied automatically

---

## Environment Variables

Set these in the [NuxtHub dashboard](https://admin.hub.nuxt.com) under **your project > Settings > Environment Variables**:

| Variable | Required | Description |
|----------|----------|-------------|
| `NUXT_SESSION_PASSWORD` | Yes | Random 32+ char string for cookie encryption |
| `NUXT_OPENAI_API_KEY` | For AI features | Your OpenAI `sk-...` key |
| `NUXT_PDF_RENDERER_URL` | For PDF analysis | URL of deployed PDF renderer |

> **Important:** Use a **different** session password in production than in development. Changing it invalidates all active user sessions.

---

## Deploy the PDF Renderer

If you need PDF analysis in production, deploy the renderer as a Cloudflare Container:

```bash
pnpm --filter pdf-renderer deploy
```

Then set `NUXT_PDF_RENDERER_URL` in the NuxtHub dashboard to the deployed URL.

---

## Custom Domain

To use a custom domain:

1. Go to the [NuxtHub dashboard](https://admin.hub.nuxt.com)
2. Select your project
3. Go to **Settings > Domains**
4. Add your custom domain and follow the DNS instructions

---

## Cloudflare Free Tier Limits

| Service | Free tier |
|---------|-----------|
| **Workers** | 100,000 requests/day |
| **D1 Database** | 5M row reads/day, 100K writes/day |
| **R2 Storage** | 10GB storage, 10M reads/month |

These limits are more than enough for development and small production apps. Cloudflare has paid tiers for scaling beyond these limits.

---

## Monitoring

- **NuxtHub dashboard:** https://admin.hub.nuxt.com — view deployments, logs, and analytics
- **Cloudflare dashboard:** https://dash.cloudflare.com — detailed metrics, D1 analytics, R2 usage
