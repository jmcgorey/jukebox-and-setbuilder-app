import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import type { Db } from '../db/client.ts';
import * as schema from '../db/schema.ts';
import { SignInNotAllowedError, assertMayCreateUser, authorizeSession } from './access.ts';

export interface AuthConfig {
  /** The address people open the app at, e.g. http://localhost:5173. */
  baseURL: string;
  secret: string;
  google: { clientId: string; clientSecret: string };
}

/** Turns our access errors into a 403 that better-auth reports back to the sign-in page. */
async function guard<T>(check: () => Promise<T>): Promise<T> {
  try {
    return await check();
  } catch (err) {
    if (err instanceof SignInNotAllowedError)
      throw new APIError('FORBIDDEN', { message: err.message });
    throw err;
  }
}

export function createAuth(db: Db, config: AuthConfig) {
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secret: config.secret,
    database: drizzleAdapter(db, { provider: 'pg', schema }),

    socialProviders: {
      google: {
        clientId: config.google.clientId,
        clientSecret: config.google.clientSecret,
        // Only ask Google for the email address: no name or profile photo.
        disableDefaultScope: true,
        scope: ['openid', 'email'],
        prompt: 'select_account',
      },
    },

    session: {
      // The performer stays signed in for 30 days, renewed each day they use the dashboard.
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },

    account: {
      // We only use Google to confirm who's signing in, so its tokens aren't kept.
      updateAccountOnSignIn: false,
    },

    databaseHooks: {
      user: {
        create: {
          before: (newUser) =>
            guard(async () => {
              await assertMayCreateUser(db, newUser.email, newUser.emailVerified);
              // Store nothing from Google beyond the email address.
              return { data: { ...newUser, name: newUser.email, image: null } };
            }),
        },
      },
      account: {
        create: {
          before: async (newAccount) => ({
            data: {
              ...newAccount,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          }),
        },
      },
      session: {
        create: {
          before: (newSession) =>
            guard(async () => {
              await authorizeSession(db, newSession.userId);
              // Don't keep the browser's IP address or description (see docs/data_model.md,
              // Decisions Log). better-auth still uses the IP in memory for rate limiting.
              return { data: { ...newSession, ipAddress: null, userAgent: null } };
            }),
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
