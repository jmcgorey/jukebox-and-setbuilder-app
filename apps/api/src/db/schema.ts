// The app's own tables. See docs/data_model.md for the full design.
// better-auth's tables (user, session, account, verification) are added in M1.

import { DEFAULT_AUTO_CLOSE_HOURS, type PerformerLink } from '@jukebox/shared';
import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const performers = pgTable(
  'performers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    displayName: text('display_name').notNull(),
    ownerEmail: text('owner_email').notNull().unique(),
    // References better-auth's user.id. The foreign key is added in M1, with the better-auth tables.
    userId: text('user_id').unique(),
    bio: text('bio').notNull().default(''),
    tipUrl: text('tip_url'),
    links: jsonb('links').$type<PerformerLink[]>().notNull().default([]),
    autoCloseHours: integer('auto_close_hours').notNull().default(DEFAULT_AUTO_CLOSE_HOURS),
    ...timestamps,
  },
  (t) => [
    check('performers_owner_email_lowercase', sql`${t.ownerEmail} = lower(${t.ownerEmail})`),
    check('performers_auto_close_hours_range', sql`${t.autoCloseHours} between 1 and 48`),
  ],
);
