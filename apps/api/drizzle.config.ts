import { defineConfig } from 'drizzle-kit';

// drizzle-kit runs from apps/api, so the root .env is two folders up.
try {
  process.loadEnvFile('../../.env');
} catch {
  // No .env file (e.g. in CI): use the environment as it is.
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  strict: true,
});
