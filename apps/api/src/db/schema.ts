// The app's own tables. See docs/data_model.md for the full design.

import { DEFAULT_AUTO_CLOSE_HOURS, PROFILE_LIMITS, type PerformerLink } from '@jukebox/shared';
import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema.ts';

export * from './auth-schema.ts';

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
    // The verified email allowed to make this performer's first sign-in, stored lowercase.
    // Not tied to any one sign-in method (Google today; others could be added).
    ownerEmail: text('owner_email').notNull().unique(),
    // The better-auth user this performer belongs to: the identity after the first sign-in.
    // Filled in on first sign-in.
    userId: text('user_id')
      .unique()
      .references(() => user.id, { onDelete: 'set null' }),
    bio: text('bio').notNull().default(''),
    tipUrl: text('tip_url'),
    links: jsonb('links').$type<PerformerLink[]>().notNull().default([]),
    autoCloseHours: integer('auto_close_hours').notNull().default(DEFAULT_AUTO_CLOSE_HOURS),
    ...timestamps,
  },
  (t) => [
    check('performers_owner_email_lowercase', sql`${t.ownerEmail} = lower(${t.ownerEmail})`),
    check(
      'performers_auto_close_hours_range',
      sql`${t.autoCloseHours} between ${sql.raw(String(PROFILE_LIMITS.autoCloseHoursMin))} and ${sql.raw(String(PROFILE_LIMITS.autoCloseHoursMax))}`,
    ),
    check(
      'performers_slug_format',
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) <= 60`,
    ),
    check(
      'performers_display_name_length',
      sql`char_length(${t.displayName}) between 1 and ${sql.raw(String(PROFILE_LIMITS.displayName))}`,
    ),
    check(
      'performers_bio_length',
      sql`char_length(${t.bio}) <= ${sql.raw(String(PROFILE_LIMITS.bio))}`,
    ),
    check(
      'performers_tip_url_length',
      sql`char_length(${t.tipUrl}) <= ${sql.raw(String(PROFILE_LIMITS.url))}`,
    ),
    check(
      'performers_links_list',
      sql`jsonb_typeof(${t.links}) = 'array' and jsonb_array_length(${t.links}) <= ${sql.raw(String(PROFILE_LIMITS.links))}`,
    ),
  ],
);

export type Performer = typeof performers.$inferSelect;
