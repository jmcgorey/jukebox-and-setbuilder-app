import { z } from 'zod';

/**
 * Length limits for the performer profile. The database enforces the same limits
 * with check constraints (see apps/api/src/db/schema.ts).
 */
export const PROFILE_LIMITS = {
  /** Most characters in a display name. */
  displayName: 80,
  /** Most characters in the bio. */
  bio: 5000,
  /** Most characters in any link (tip link or bio link). */
  url: 500,
  /** Most characters in a bio link's label. */
  linkLabel: 60,
  /** Most bio links. */
  links: 10,
  /** Shortest time, in hours, a show can stay live before requests close automatically. */
  autoCloseHoursMin: 1,
  /** Longest time, in hours, a show can stay live before requests close automatically. */
  autoCloseHoursMax: 48,
} as const;

/** Default for `performers.auto_close_hours`. */
export const DEFAULT_AUTO_CLOSE_HOURS = 8;

/** A web link: http or https only, so links can't run scripts. */
const webUrl = z.url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' });

/** One link on the performer's bio page (stored in `performers.links`). */
export const performerLinkSchema = z.object({
  /** Text shown for the link, e.g. "Instagram". */
  label: z.string().trim().min(1, 'Enter a label').max(PROFILE_LIMITS.linkLabel),
  /** Where the link goes (http or https only). */
  url: webUrl.max(PROFILE_LIMITS.url),
});
export type PerformerLink = z.infer<typeof performerLinkSchema>;

/** What the audience sees: `GET /api/public/performers/:slug`. */
export const publicPerformerSchema = z.object({
  /** The performer's name. */
  displayName: z.string(),
  /** About text. Line breaks are kept. */
  bio: z.string(),
  /** Tip page link, or null for none. */
  tipUrl: z.string().nullable(),
  /** Other links, in display order. */
  links: z.array(performerLinkSchema),
});
export type PublicPerformer = z.infer<typeof publicPerformerSchema>;

/** The performer's editable profile: `GET` and `PUT /api/dashboard/profile`. */
export const profileSchema = z.object({
  /** Name shown to the audience and in the dashboard. */
  displayName: z.string().trim().min(1, 'Enter a display name').max(PROFILE_LIMITS.displayName),
  /** About text for the bio page. May be empty. */
  bio: z.string().max(PROFILE_LIMITS.bio),
  /** Tip page link, or null for none. An empty string is accepted and saved as null. */
  tipUrl: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    webUrl.max(PROFILE_LIMITS.url).nullable(),
  ),
  /** Other links for the bio page, in display order. */
  links: z.array(performerLinkSchema).max(PROFILE_LIMITS.links),
  /** How long a show stays live before requests close automatically. */
  autoCloseHours: z
    .int('Enter a whole number of hours')
    .min(PROFILE_LIMITS.autoCloseHoursMin)
    .max(PROFILE_LIMITS.autoCloseHoursMax),
});
export type Profile = z.infer<typeof profileSchema>;

/** The signed-in performer: `GET /api/dashboard/me`. */
export const meSchema = z.object({
  /** The signed-in better-auth user. */
  user: z.object({
    /** The user's ID (`user.id`). */
    id: z.string(),
    /** The email they signed in with. */
    email: z.string(),
  }),
  /** The performer that user belongs to. */
  performer: z.object({
    /** The performer's ID (`performers.id`). */
    id: z.string(),
    /** Their audience address is `/p/<slug>`. */
    slug: z.string(),
    /** The performer's name. */
    displayName: z.string(),
  }),
});
export type Me = z.infer<typeof meSchema>;
