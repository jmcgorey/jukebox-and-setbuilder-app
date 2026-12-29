import { z } from 'zod';

/** The one error shape every API endpoint uses: `{ error: { code, message } }`. */
export const apiErrorSchema = z.object({
  error: z.object({
    /** Stable, machine-readable error name, e.g. `not_found`. Code can branch on it. */
    code: z.string(),
    /** Plain-language explanation that's safe to show to the person using the app. */
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/** `GET /api/health`: confirms the server is up and can read the database. */
export const healthResponseSchema = z.object({
  /** Always `ok`. If something is wrong, the endpoint returns an error instead. */
  status: z.literal('ok'),
  /** Proof that the database answered. */
  database: z.object({
    /** The database server's current time. */
    serverTime: z.iso.datetime({ offset: true }),
    /** Number of performers, from a real query against the `performers` table. */
    performerCount: z.int().nonnegative(),
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
