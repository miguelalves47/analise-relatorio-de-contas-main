# Troubleshooting

Solutions to common issues you might hit during setup and development.

---

## Installation Issues

### "command not found: pnpm"

pnpm isn't installed or isn't in your PATH.

```bash
npm install -g pnpm
```

If that doesn't work, close and reopen your terminal, then try again. On macOS/Linux you may need `sudo npm install -g pnpm`.

### "node: command not found" or wrong Node.js version

Make sure Node.js v18+ is installed:

```bash
node --version
```

If you have multiple Node versions, use a version manager like [Volta](https://volta.sh) or [nvm](https://github.com/nvm-sh/nvm).

### "Cannot find module" or missing dependencies

Dependencies might be out of date or corrupted:

```bash
rm -rf node_modules
pnpm install
```

### Errors about "esbuild" or "sharp" during install

These packages have native binaries that sometimes fail to build:

```bash
pnpm install --force
```

---

## Development Issues

### Port 3000 is already in use

Another app is using port 3000. Either stop it or use a different port:

```bash
# Use a different port
PORT=3001 pnpm dev

# Or find what's using port 3000
lsof -i :3000
# Then kill it (replace PID with the actual number)
kill PID
```

### First run takes very long

This is normal. On first `pnpm dev`:
- Nuxt compiles all source files
- NuxtHub creates the local SQLite database
- Database migrations are applied
- The admin user is seeded

Subsequent starts are much faster.

### "table not found" or database errors

The database may be in a bad state. Reset it:

```bash
rm -rf .data
pnpm dev
```

> **Warning:** This deletes all local data.

### ESLint errors

Fix formatting issues:

```bash
pnpm lint:fix
```

---

## Authentication Issues

### The admin user doesn't appear

The admin is only created when there are zero admin users in the database. If you previously created then deleted admins, reset the database:

```bash
rm -rf .data
pnpm dev
```

### "Session expired" or can't stay logged in

Check that `NUXT_SESSION_PASSWORD` in your `.env`:
- Is at least 32 characters long
- Hasn't changed since you logged in (changing it invalidates all sessions)

---

## OpenAI Issues

### 401 Unauthorized

Your API key is invalid, expired, or revoked.

1. Check the key in `.env` starts with `sk-`
2. Verify it's active at https://platform.openai.com/api-keys
3. Make sure you have billing set up at https://platform.openai.com/settings/organization/billing

### 429 Rate Limit / "quota exceeded"

You've hit your usage limit:
- Check your usage at https://platform.openai.com/usage
- Increase your spending limit at https://platform.openai.com/settings/organization/limits
- Add a payment method if using free credits that ran out

### Analysis fails or returns empty results

- Make sure the document was uploaded successfully (check the file exists in the dashboard)
- For PDFs, try running the [PDF renderer](./pdf-renderer.md) for better results
- Check the browser console and server terminal for error details

---

## PDF Renderer Issues

### "Connection refused" to localhost:8080

The renderer isn't running. If using `pnpm dev`, both services should start together. Check that:
- The PDF renderer output appears in the terminal (look for `pdf-renderer listening on port 8080`)
- System dependencies are installed: ImageMagick, Ghostscript, LibreOffice (see [PDF Renderer docs](./pdf-renderer.md#local-setup-without-docker))

If using Docker, check `docker compose ps` to see if the `pdf-renderer` container is running.

### Renderer crashes on large PDFs

Some PDFs with heavy graphics can use a lot of memory. The renderer has a 5-minute timeout and 100MB buffer limit. Try with smaller documents first.

### "magick: command not found" or "libreoffice: command not found"

System dependencies are missing. See the [PDF Renderer system dependencies](./pdf-renderer.md#system-dependencies) for install instructions. Using Docker avoids this entirely.

---

## Docker Issues

### "docker: command not found"

Docker isn't installed. Download [Docker Desktop](https://www.docker.com/products/docker-desktop/) for your platform.

### "docker compose: command not found"

You may have an older Docker version. Docker Compose v2 comes bundled with Docker Desktop. On Linux, install the `docker-compose-plugin` package.

### Containers fail to start

```bash
# Check container logs
docker compose logs app
docker compose logs pdf-renderer

# Rebuild from scratch
docker compose down
docker compose up --build
```

### Port conflicts

If ports 3000 or 8080 are already in use:

```bash
# Check what's using the ports
lsof -i :3000
lsof -i :8080
```

Stop the conflicting process, or change the port mapping in `docker-compose.yml` (e.g. `"3001:3000"`).

---

## Deployment Issues

### "nuxthub" command not found

It's run via npx, not installed globally:

```bash
npx nuxthub deploy   # Correct
nuxthub deploy       # Wrong
```

### Deploy fails with permission errors

Make sure NuxtHub is connected to your Cloudflare account:
1. Go to https://admin.hub.nuxt.com
2. Check that Cloudflare is linked under your account settings
3. Re-authorize if needed

### Production app shows errors

Check the logs in the NuxtHub dashboard. Common issues:
- Missing environment variables (especially `NUXT_SESSION_PASSWORD`)
- OpenAI key not set in production environment variables
- PDF renderer URL pointing to `localhost` instead of the deployed URL
