import { healthResponseSchema } from '@jukebox/shared';
import type { FastifyInstance } from 'fastify';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectTestDb, resetTables, testDatabaseUrl } from '../test/test-db.ts';
import { buildApp } from './app.ts';
import { createDb, type Db } from './db/client.ts';
import { performers } from './db/schema.ts';

// Nothing listens on port 1, so queries fail straight away. postgres.js only connects on the
// first query, so tests that never touch the database can use this too.
const unreachableDb = () => createDb('postgres://user:pass@127.0.0.1:1/none');

describe('API without a database', () => {
  let app: FastifyInstance;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const connection = unreachableDb();
    close = connection.close;
    app = await buildApp({ db: connection.db });
  });
  afterAll(async () => {
    await app.close();
    await close();
  });

  it('answers unknown API routes with the shared error shape', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'not_found', message: 'Not found.' } });
  });

  it('reports 503 from the health check when the database is unreachable', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: { code: 'database_unavailable' } });
  });

  it('does not serve the web app unless asked to', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(404);
  });
});

describe('serving the built web app', () => {
  let app: FastifyInstance;
  let close: () => Promise<void>;
  let distDir: string;

  beforeAll(async () => {
    distDir = mkdtempSync(join(tmpdir(), 'jukebox-dist-'));
    mkdirSync(join(distDir, 'assets'));
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>Jukebox</title>');
    writeFileSync(join(distDir, 'assets', 'index-abc123.js'), 'console.log("hi")');
    const connection = unreachableDb();
    close = connection.close;
    app = await buildApp({ db: connection.db, webDistDir: distDir });
  });
  afterAll(async () => {
    await app.close();
    await close();
    rmSync(distDir, { recursive: true, force: true });
  });

  it('serves index.html at the root, checked on every visit', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves index.html for page addresses, so browser routing works on reload', async () => {
    const res = await app.inject({ method: 'GET', url: '/dashboard/library?tab=all' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Jukebox</title>');
  });

  it('caches hashed assets for a long time', async () => {
    const res = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('returns 404 for missing files and unknown API routes, not index.html', async () => {
    expect((await app.inject({ method: 'GET', url: '/assets/missing.js' })).statusCode).toBe(404);
    const api = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(api.statusCode).toBe(404);
    expect(api.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});

describe.skipIf(!testDatabaseUrl)('API with the test database', () => {
  let app: FastifyInstance;
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const connection = await connectTestDb(testDatabaseUrl!);
    db = connection.db;
    close = connection.close;
    app = await buildApp({ db });
  });
  beforeEach(async () => {
    await resetTables(db);
  });
  afterAll(async () => {
    await app.close();
    await close();
  });

  it('reads the server time and performer count from the database', async () => {
    await db.insert(performers).values({
      slug: 'test',
      displayName: 'Test Performer',
      ownerEmail: 'performer@example.com',
    });

    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = healthResponseSchema.parse(res.json());
    expect(body.database.performerCount).toBe(1);
  });

  it('rejects owner emails that are not lowercase', async () => {
    await expect(
      db.insert(performers).values({
        slug: 'upper',
        displayName: 'Upper',
        ownerEmail: 'Performer@Example.com',
      }),
    ).rejects.toThrow();
  });
});
