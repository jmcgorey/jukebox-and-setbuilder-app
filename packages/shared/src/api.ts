import { z } from 'zod';

/** The one error shape every API endpoint uses: `{ error: { code, message } }`. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/** `GET /api/health`: confirms the server is up and can read the database. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  database: z.object({
    serverTime: z.iso.datetime({ offset: true }),
    performerCount: z.int().nonnegative(),
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
