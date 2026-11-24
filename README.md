# Jukebox

A live jukebox and setlist builder for a performing musician. The audience requests songs from their phones; the performer runs the show from a dashboard.

The design lives in [`docs/`](docs/):

- [Product spec](docs/jukebox_product_spec.md): what the app does
- [Architecture](docs/architecture.md): the technology choices
- [Data model](docs/data_model.md): the database design and queue logic
- [CSV format](docs/csv_format.md): the song library import/export format
- [Build plan](docs/build_plan.md): milestones, screens, endpoints and testing

## Project layout

```
apps/web         Vue 3 app: audience pages and the performer dashboard
apps/api         Fastify server: the API, and the built web app in production
  drizzle/       Database migrations (generated, committed)
  src/db/        Database schema and connection
packages/shared  Types, Zod schemas and constants used by both apps
```

`packages/shared` is used as TypeScript source, with no build step. The API runs its TypeScript directly with Node's built-in type stripping, so it has no build step either. Only the web app is built.

## Requirements

- Node 24 (see `.nvmrc`)
- pnpm, through Corepack: `corepack enable pnpm`. The pnpm version comes from `packageManager` in `package.json`.

## First-time setup

1. Install packages:
   ```sh
   pnpm install
   ```
2. Create two Neon branches: one for development, and one for the automated tests (its tables are emptied on every test run).
3. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `TEST_DATABASE_URL`. `.env` is never committed.
4. Create the tables in the development database:
   ```sh
   pnpm db:migrate
   ```

## Everyday commands

| Command                     | What it does                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Runs the web app at http://localhost:5173 (instant reloads) and the API (restarts on changes). Vite forwards `/api` calls to the API. |
| `pnpm build && pnpm start`  | Builds the web app and runs the production server, which serves the app and API together at http://127.0.0.1:3000.                    |
| `pnpm test`                 | Runs all tests. Database tests are skipped if `TEST_DATABASE_URL` is empty.                                                           |
| `pnpm lint`                 | Checks the code with ESLint.                                                                                                          |
| `pnpm format`               | Formats the code with Prettier (`pnpm format:check` only checks).                                                                     |
| `pnpm typecheck`            | Type-checks every package.                                                                                                            |
| `pnpm db:generate --name x` | Creates a migration from changes to `apps/api/src/db/schema.ts`.                                                                      |
| `pnpm db:migrate`           | Applies migrations to the development database.                                                                                       |

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs lint, format check, type checks, tests (against a throwaway Postgres) and the build on every push.
