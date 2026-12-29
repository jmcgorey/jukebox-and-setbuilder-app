// Who may sign in. Open sign-up is disabled: only a performer's `owner_email` can sign in,
// and on first sign-in that Google account is linked to the performer (`performers.user_id`).
// See docs/data_model.md (performers: Sign-in and Recovery).

import { and, eq, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { performers, user } from '../db/schema.ts';

export class SignInNotAllowedError extends Error {
  constructor(message = 'This Google account is not allowed to sign in.') {
    super(message);
    this.name = 'SignInNotAllowedError';
  }
}

/**
 * Before a new user is created: the email must be verified by Google and belong to a
 * performer who hasn't linked a sign-in yet.
 */
export async function assertMayCreateUser(db: Db, email: string, emailVerified: boolean) {
  if (!emailVerified) throw new SignInNotAllowedError('This Google account email is not verified.');
  const [performer] = await db
    .select({ id: performers.id })
    .from(performers)
    .where(and(eq(performers.ownerEmail, email.toLowerCase()), isNull(performers.userId)))
    .limit(1);
  if (!performer) throw new SignInNotAllowedError();
}

/**
 * Before every new session: the user must be linked to a performer, or be the first sign-in
 * for a performer's `owner_email`, in which case the two are linked now.
 * This also blocks users that a recovery switched away from.
 */
export async function authorizeSession(db: Db, userId: string): Promise<{ performerId: string }> {
  return db.transaction(async (tx) => {
    const [signedIn] = await tx
      .select({ id: user.id, email: user.email, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!signedIn?.emailVerified) throw new SignInNotAllowedError();

    const [performer] = await tx
      .select({ id: performers.id, userId: performers.userId })
      .from(performers)
      .where(
        or(
          eq(performers.userId, signedIn.id),
          and(eq(performers.ownerEmail, signedIn.email.toLowerCase()), isNull(performers.userId)),
        ),
      )
      .for('update')
      .limit(1);
    if (!performer) throw new SignInNotAllowedError();

    if (performer.userId === null) {
      await tx
        .update(performers)
        .set({ userId: signedIn.id, updatedAt: new Date() })
        .where(eq(performers.id, performer.id));
    }
    return { performerId: performer.id };
  });
}
