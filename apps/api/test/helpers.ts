import { createAuth, type AuthConfig } from '../src/auth/auth.ts';
import type { Db } from '../src/db/client.ts';
import { createPerformer } from '../src/performer-admin.ts';

export const TEST_SLUG = 'test-performer';
export const TEST_EMAIL = 'performer@example.com';
export const TEST_ORIGIN = 'http://localhost:5173';

export const testAuthConfig: AuthConfig = {
  baseURL: TEST_ORIGIN,
  secret: 'test-secret-that-is-at-least-thirty-two-characters',
  google: { clientId: 'test-client-id', clientSecret: 'test-client-secret' },
};

export function seedTestPerformer(db: Db, overrides: { ownerEmail?: string; slug?: string } = {}) {
  return createPerformer(db, {
    slug: overrides.slug ?? TEST_SLUG,
    displayName: 'Test Performer',
    ownerEmail: overrides.ownerEmail ?? TEST_EMAIL,
  });
}

/** Signs a value the way better-auth signs its session cookie (HMAC-SHA256, base64). */
async function signCookieValue(value: string, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return encodeURIComponent(`${value}.${Buffer.from(signature).toString('base64')}`);
}

/**
 * Simulates what happens after Google confirms who someone is: better-auth creates the user
 * and account (running our sign-in rules), then a session. Returns the session cookie.
 */
export async function simulateGoogleSignIn(
  db: Db,
  profile: { email: string; emailVerified?: boolean },
) {
  const auth = createAuth(db, testAuthConfig);
  const ctx = await auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(profile.email);
  const userId =
    existing?.user.id ??
    (
      await ctx.internalAdapter.createOAuthUser(
        {
          email: profile.email,
          emailVerified: profile.emailVerified ?? true,
          name: 'Name From Google',
          image: 'https://example.com/photo.jpg',
        },
        {
          providerId: 'google',
          accountId: `google-${profile.email}`,
          accessToken: 'google-access-token',
          idToken: 'google-id-token',
        },
      )
    ).user.id;
  const session = await ctx.internalAdapter.createSession(userId);
  return {
    userId,
    cookie: `better-auth.session_token=${await signCookieValue(session.token, testAuthConfig.secret)}`,
  };
}
