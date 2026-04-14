# Database

This app uses **SQLite** via **Drizzle ORM** for type-safe database access.

---

## How It Works

### Local Development (zero setup)

There is **nothing to install or configure**. No database server, no connection strings, no manual migration commands.

- NuxtHub automatically creates a **local SQLite file** when you run `pnpm dev`
- Migrations are **applied automatically** on every app start
- On first run, a default admin is seeded: `admin@app.local` / `admin123!`
- Local data lives in the `.data/` folder (gitignored)

Just run `pnpm dev` and the database is ready.

### Production

In production, the database runs on **Cloudflare D1** — a managed SQLite service at the edge. Migrations are applied automatically on deployment. See [deployment.md](./deployment.md).

---

## Schema

The database schema is defined in `server/db/schema.ts`. It has four tables:

### `users`

| Column | Type | Description |
|--------|------|-------------|
| `id` | text (nanoid) | Primary key |
| `email` | text (unique) | Login email |
| `passwordHash` | text | Bcrypt password hash |
| `firstName` | text | First name |
| `lastName` | text | Last name |
| `role` | text | `admin`, `manager`, or `user` |
| `avatarUrl` | text (nullable) | Profile picture URL |
| `createdAt` | timestamp | Account creation date |
| `updatedAt` | timestamp | Last modification date |

### `settings`

| Column | Type | Description |
|--------|------|-------------|
| `key` | text | Primary key (setting name) |
| `value` | text | Setting value (stored as text) |
| `updatedAt` | timestamp | Last modification date |

### `documents`

| Column | Type | Description |
|--------|------|-------------|
| `id` | text (nanoid) | Primary key |
| `userId` | text (FK -> users) | Who uploaded it |
| `fileName` | text | Original file name |
| `filePath` | text | Path in R2 blob storage |
| `fileType` | text | MIME type |
| `analysisStatus` | text | `pending`, `processing`, `completed`, `failed` |
| `analysisResult` | text (nullable) | JSON result from AI analysis |
| `createdAt` | timestamp | Upload date |
| `updatedAt` | timestamp | Last modification date |

### `report_analyses`

| Column | Type | Description |
|--------|------|-------------|
| `id` | text (nanoid) | Primary key |
| `documentId` | text (FK -> documents) | Source document |
| `title` | text | Analysis title |
| `slug` | text (unique) | URL-friendly identifier |
| `mode` | text | `direct` or `careful` (default: `direct`) |
| `status` | text | `pending`, `processing`, `completed`, `pending_review`, `failed` |
| `extractedData` | text (nullable) | JSON with extracted financial data |
| `pageImages` | text (nullable) | JSON array of R2 paths (careful mode only) |
| `errorMessage` | text (nullable) | Error details if failed |
| `createdAt` | timestamp | Creation date |
| `updatedAt` | timestamp | Last modification date |

---

## Adding a New Table

### 1. Define the table in the schema

```typescript
// server/db/schema.ts
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { nanoid } from 'nanoid'

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  name: text('name').notNull(),
  description: text('description'),
  userId: text('user_id').notNull().references(() => users.id),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull().$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull().$defaultFn(() => new Date()),
})
```

### 2. Generate a migration

```bash
npx drizzle-kit generate
```

This creates a new SQL file in `server/db/migrations/`. Never edit migration files manually.

### 3. Create query functions (recommended)

```typescript
// server/utils/queries/projects.ts

export async function createProject(data: {
  name: string
  description?: string
  userId: string
}) {
  return db.insert(schema.projects).values(data).returning().get()
}

export async function queryUserProjects(userId: string) {
  return db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.userId, userId))
    .orderBy(desc(schema.projects.createdAt))
    .all()
}

export async function getProjectById(id: string) {
  const project = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, id))
    .get()

  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  return project
}
```

> **Naming convention:** `queryX()` returns data or `null`/`[]`. `getX()` returns data or throws a 404 error.

### 4. Restart the dev server

The new migration is applied automatically on startup.

---

## Browsing the Database

Drizzle Kit includes a visual database browser:

```bash
npx drizzle-kit studio
```

This opens a web UI where you can browse tables, view data, and run queries.

---

## Resetting the Database

If you need to start fresh during development:

```bash
# Delete local data and restart
rm -rf .data
pnpm dev
```

> **Warning:** This deletes all local data (users, documents, settings). Only do this in development.

---

## SQLite Gotchas

Since the database is SQLite (not PostgreSQL or MySQL), keep these limitations in mind:

- **No arrays or JSONB columns** — store JSON as a `text` column and parse it in your code
- **No native enums** — use `text` with TypeScript enum validation
- **No `ALTER COLUMN`** — Drizzle handles this by recreating tables in migrations
- **Booleans are integers** — use `integer('col', { mode: 'boolean' })`
- **Timestamps are integers** — use `integer('col', { mode: 'timestamp' })` (stored as Unix seconds)
