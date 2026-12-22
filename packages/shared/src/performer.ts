import { z } from 'zod';

/**
 * Length limits for the performer profile. The database enforces the same limits
 * with check constraints (see apps/api/src/db/schema.ts).
 */
export const PROFILE_LIMITS = {
  displayName: 80,
  bio: 5000,
  url: 500,
  linkLabel: 60,
  links: 10,
  autoCloseHoursMin: 1,
  autoCloseHoursMax: 48,
} as const;

/** Default for `performers.auto_close_hours`. */
export const DEFAULT_AUTO_CLOSE_HOURS = 8;

/** A web link: http or https only, so links can't run scripts. */
const webUrl = z.url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' });

/** One link on the performer's bio page (stored in `performers.links`). */
export const performerLinkSchema = z.object({
  label: z.string().trim().min(1, 'Enter a label').max(PROFILE_LIMITS.linkLabel),
  url: webUrl.max(PROFILE_LIMITS.url),
});
export type PerformerLink = z.infer<typeof performerLinkSchema>;

/** What the audience sees: `GET /api/public/performers/:slug`. */
export const publicPerformerSchema = z.object({
  displayName: z.string(),
  bio: z.string(),
  tipUrl: z.string().nullable(),
  links: z.array(performerLinkSchema),
});
export type PublicPerformer = z.infer<typeof publicPerformerSchema>;

/** The performer's editable profile: `GET` and `PUT /api/dashboard/profile`. */
export const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'Enter a display name').max(PROFILE_LIMITS.displayName),
  bio: z.string().max(PROFILE_LIMITS.bio),
  // An empty tip link means "no tip link".
  tipUrl: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    webUrl.max(PROFILE_LIMITS.url).nullable(),
  ),
  links: z.array(performerLinkSchema).max(PROFILE_LIMITS.links),
  autoCloseHours: z
    .int('Enter a whole number of hours')
    .min(PROFILE_LIMITS.autoCloseHoursMin)
    .max(PROFILE_LIMITS.autoCloseHoursMax),
});
export type Profile = z.infer<typeof profileSchema>;

/** The signed-in performer: `GET /api/dashboard/me`. */
export const meSchema = z.object({
  user: z.object({ id: z.string(), email: z.string() }),
  performer: z.object({ id: z.string(), slug: z.string(), displayName: z.string() }),
});
export type Me = z.infer<typeof meSchema>;
