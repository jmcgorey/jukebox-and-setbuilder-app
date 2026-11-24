import { z } from 'zod';

/** One link on the performer's bio page (stored in `performers.links`). */
export const performerLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  url: z.url({ protocol: /^https?$/ }),
});
export type PerformerLink = z.infer<typeof performerLinkSchema>;

/** Default for `performers.auto_close_hours`. */
export const DEFAULT_AUTO_CLOSE_HOURS = 8;
