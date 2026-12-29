import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';
import { createDb, type Db } from '../src/db/client.ts';

/**
 * The database used by tests, from TEST_DATABASE_URL. Its tables are emptied before each test.
 * When it's not set, database tests are skipped (CI always sets it).
 */
export const testDatabaseUrl = process.env.TEST_DATABASE_URL || undefined;

if (testDatabaseUrl && testDatabaseUrl === process.env.DATABASE_URL) {
  throw new Error(
    'TEST_DATABASE_URL is the same as DATABASE_URL. Tests empty every table, so use a separate database.',
  );
}

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Connects to the test database and brings its schema up to date. */
export async function connectTestDb(url: string) {
  const connection = createDb(url);
  await migrate(connection.db, { migrationsFolder });
  return connection;
}

/** Empties every table. */
export async function resetTables(db: Db) {
  await db.execute(sql`truncate table performers, "user", session, account, verification cascade`);
}
