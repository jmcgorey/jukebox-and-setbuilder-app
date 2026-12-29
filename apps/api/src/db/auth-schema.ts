// Tables used by better-auth. We don't change their structure: the column set matches
// better-auth's own schema, and the property names are the ones better-auth expects.
// Only Google sign-in is used, so `account.password` stays empty.

import { boolean, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const timestamps = {
  /** When the row was created. */
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** When the row was last changed. better-auth sets this when it updates the row. */
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/** One row per person who has signed in. Created by better-auth on a performer's first sign-in. */
export const user = pgTable('user', {
  /** Random ID chosen by better-auth. `performers.user_id` points here. */
  id: text('id').primaryKey(),
  /** Display name. We store the email here, so nothing else is kept from Google. */
  name: text('name').notNull(),
  /** Email from the sign-in provider. Matched against `performers.owner_email` on first sign-in. */
  email: text('email').notNull().unique(),
  /** Whether the provider confirmed the person owns the email. Sign-in is refused if it's false. */
  emailVerified: boolean('email_verified').notNull().default(false),
  /** Profile picture link. Always empty: we don't keep the Google picture. */
  image: text('image'),
  ...timestamps,
});

/** One row per signed-in browser. Signing out deletes the row. */
export const session = pgTable(
  'session',
  {
    /** Random ID chosen by better-auth. */
    id: text('id').primaryKey(),
    /** When the session stops working. Pushed forward (at most once a day) while it's in use. */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** The secret value in the browser's session cookie (the cookie also carries a signature). */
    token: text('token').notNull().unique(),
    /** IP address of the browser at sign-in. Recorded by better-auth; the app doesn't use it. */
    ipAddress: text('ip_address'),
    /** Browser description (User-Agent header) at sign-in. Recorded by better-auth; unused. */
    userAgent: text('user_agent'),
    /** The signed-in user. Deleting the user deletes their sessions. */
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

/** One row per way a user can sign in. For us that's one Google account per user. */
export const account = pgTable(
  'account',
  {
    /** Random ID chosen by better-auth. */
    id: text('id').primaryKey(),
    /** The user's ID at the provider (Google's account ID). */
    accountId: text('account_id').notNull(),
    /** Which sign-in method this is, e.g. `google`. */
    providerId: text('provider_id').notNull(),
    /** The user this sign-in method belongs to. Deleting the user deletes their accounts. */
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Token for calling Google's APIs. Always empty: we clear it before saving. */
    accessToken: text('access_token'),
    /** Token for getting new access tokens. Always empty: we clear it before saving. */
    refreshToken: text('refresh_token'),
    /** Google's signed sign-in proof (OpenID ID token). Always empty: we clear it before saving. */
    idToken: text('id_token'),
    /** When `accessToken` expires. Empty, since we don't keep the token. */
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    /** When `refreshToken` expires. Empty, since we don't keep the token. */
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    /** The permissions granted at sign-in (`openid email`). */
    scope: text('scope'),
    /** Password hash for email+password sign-in. Always empty: we only use Google. */
    password: text('password'),
    ...timestamps,
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

/** Short-lived values for sign-in steps, e.g. the check value saved during a Google sign-in. */
export const verification = pgTable(
  'verification',
  {
    /** Random ID chosen by better-auth. */
    id: text('id').primaryKey(),
    /** What the value is for, e.g. the random state sent to Google. Used to look the row up. */
    identifier: text('identifier').notNull(),
    /** The stored value, checked when the sign-in step finishes. */
    value: text('value').notNull(),
    /** When the value stops being accepted (a few minutes for a Google sign-in). */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);
