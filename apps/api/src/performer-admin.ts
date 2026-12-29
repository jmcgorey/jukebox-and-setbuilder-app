// Performer setup and sign-in recovery, used by the command-line scripts in apps/api/scripts.

import { PROFILE_LIMITS } from '@jukebox/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './db/client.ts';
import { performers, session, user } from './db/schema.ts';

export const slugSchema = z
  .string()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    'Use lowercase letters, numbers and single dashes, e.g. sam-rivers',
  )
  .max(60);
export const emailSchema = z.email().transform((email) => email.toLowerCase());

export async function createPerformer(
  db: Db,
  input: { slug: string; displayName: string; ownerEmail: string },
) {
  const values = {
    slug: slugSchema.parse(input.slug),
    displayName: z.string().trim().min(1).max(PROFILE_LIMITS.displayName).parse(input.displayName),
    ownerEmail: emailSchema.parse(input.ownerEmail),
  };
  const [created] = await db.insert(performers).values(values).returning();
  if (!created) throw new Error('The performer was not created.');
  return created;
}

/**
 * Recovery: lets a different Google account sign in for this performer.
 * Switches `owner_email`, unlinks the old sign-in, and deletes the old user (which also
 * signs out every device it was signed in on). The new account links on its first sign-in.
 */
export async function switchSignInEmail(db: Db, slug: string, newEmail: string) {
  const ownerEmail = emailSchema.parse(newEmail);
  return db.transaction(async (tx) => {
    const [performer] = await tx
      .select()
      .from(performers)
      .where(eq(performers.slug, slug))
      .for('update')
      .limit(1);
    if (!performer) throw new Error(`No performer with the slug "${slug}".`);

    await tx
      .update(performers)
      .set({ ownerEmail, userId: null, updatedAt: new Date() })
      .where(eq(performers.id, performer.id));

    if (performer.userId) {
      await tx.delete(session).where(eq(session.userId, performer.userId));
      await tx.delete(user).where(eq(user.id, performer.userId));
    }
    return { previousEmail: performer.ownerEmail, newEmail: ownerEmail };
  });
}
