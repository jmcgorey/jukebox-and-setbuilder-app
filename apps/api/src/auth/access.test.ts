import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  TEST_EMAIL,
  seedTestPerformer,
  simulateGoogleSignIn,
  testAuthConfig,
} from '../../test/helpers.ts';
import { connectTestDb, resetTables, testDatabaseUrl } from '../../test/test-db.ts';
import type { Db } from '../db/client.ts';
import { account, performers, session, user } from '../db/schema.ts';
import { switchSignInEmail } from '../performer-admin.ts';
import { createAuth } from './auth.ts';

describe.skipIf(!testDatabaseUrl)('who may sign in', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await connectTestDb(testDatabaseUrl!));
  });
  beforeEach(async () => {
    await resetTables(db);
  });
  afterAll(async () => {
    await close();
  });

  const userCount = async () => (await db.select().from(user)).length;

  it("lets the performer's Google account sign in, and links it on first sign-in", async () => {
    const performer = await seedTestPerformer(db);
    const { userId } = await simulateGoogleSignIn(db, { email: TEST_EMAIL });

    const [linked] = await db.select().from(performers).where(eq(performers.id, performer.id));
    expect(linked?.userId).toBe(userId);
  });

  it('matches the email without caring about capital letters', async () => {
    await seedTestPerformer(db);
    await expect(
      simulateGoogleSignIn(db, { email: 'Performer@Example.COM' }),
    ).resolves.toBeDefined();
  });

  it('lets the linked account sign in again', async () => {
    await seedTestPerformer(db);
    const first = await simulateGoogleSignIn(db, { email: TEST_EMAIL });
    const second = await simulateGoogleSignIn(db, { email: TEST_EMAIL });
    expect(second.userId).toBe(first.userId);
  });

  it('rejects any other Google account, without creating a user', async () => {
    await seedTestPerformer(db);
    await expect(simulateGoogleSignIn(db, { email: 'stranger@example.com' })).rejects.toThrow(
      /not allowed|not verified/,
    );
    expect(await userCount()).toBe(0);
  });

  it('rejects an email Google has not verified', async () => {
    await seedTestPerformer(db);
    await expect(
      simulateGoogleSignIn(db, { email: TEST_EMAIL, emailVerified: false }),
    ).rejects.toThrow(/not allowed|not verified/);
    expect(await userCount()).toBe(0);
  });

  it('rejects a session for a user who is not linked to a performer', async () => {
    await seedTestPerformer(db);
    // A user that got into the table some other way (e.g. created before a recovery).
    await db.insert(user).values({
      id: 'orphan',
      name: 'orphan@example.com',
      email: 'orphan@example.com',
      emailVerified: true,
    });
    await expect(simulateGoogleSignIn(db, { email: 'orphan@example.com' })).rejects.toThrow(
      /not allowed|not verified/,
    );
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it('keeps nothing from Google beyond the email address', async () => {
    await seedTestPerformer(db);
    const { userId } = await simulateGoogleSignIn(db, { email: TEST_EMAIL });

    const [stored] = await db.select().from(user).where(eq(user.id, userId));
    expect(stored).toMatchObject({ name: TEST_EMAIL, image: null });
    const [linkedAccount] = await db.select().from(account).where(eq(account.userId, userId));
    expect(linkedAccount).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  });

  it("doesn't keep the browser's IP address or description", async () => {
    await seedTestPerformer(db);
    const { userId } = await simulateGoogleSignIn(db, { email: TEST_EMAIL });
    // Hand better-auth an IP address and browser, as a real sign-in request would.
    const ctx = await createAuth(db, testAuthConfig).$context;
    const created = await ctx.internalAdapter.createSession(userId, false, {
      ipAddress: '203.0.113.7',
      userAgent: 'Test Browser/1.0',
    });

    const [stored] = await db.select().from(session).where(eq(session.id, created.id));
    expect(stored).toMatchObject({ ipAddress: null, userAgent: null });
  });

  describe('recovery (switching the sign-in email)', () => {
    it('signs out and removes the old account, and lets the new one sign in', async () => {
      await seedTestPerformer(db);
      const old = await simulateGoogleSignIn(db, { email: TEST_EMAIL });

      const result = await switchSignInEmail(db, 'test-performer', 'New.Account@Example.com');
      expect(result).toEqual({ previousEmail: TEST_EMAIL, newEmail: 'new.account@example.com' });
      expect(await db.select().from(user).where(eq(user.id, old.userId))).toHaveLength(0);
      expect(await db.select().from(session)).toHaveLength(0);

      // The old Google account can't sign in any more...
      await expect(simulateGoogleSignIn(db, { email: TEST_EMAIL })).rejects.toThrow(
        /not allowed|not verified/,
      );
      // ...and the new one can, and gets linked.
      const fresh = await simulateGoogleSignIn(db, { email: 'new.account@example.com' });
      const [performer] = await db.select().from(performers);
      expect(performer?.userId).toBe(fresh.userId);
    });

    it('reports an unknown slug', async () => {
      await expect(switchSignInEmail(db, 'nobody', 'a@example.com')).rejects.toThrow(
        /No performer/,
      );
    });
  });
});
