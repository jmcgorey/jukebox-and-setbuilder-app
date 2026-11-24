import { apiErrorSchema, healthResponseSchema, type HealthResponse } from '@jukebox/shared';
import type { z } from 'zod';

/** An error from the API, carrying the shared `{ error: { code, message } }` details. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

/** Fetches JSON from the API and checks it against a shared schema. */
export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(path, { headers: { accept: 'application/json' } });
  } catch {
    throw new ApiRequestError(0, 'network_error', 'Could not reach the server.');
  }

  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(body);
    if (parsed.success) {
      throw new ApiRequestError(res.status, parsed.data.error.code, parsed.data.error.message);
    }
    throw new ApiRequestError(res.status, 'http_error', `The server answered ${res.status}.`);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiRequestError(
      res.status,
      'invalid_response',
      'The server sent an unexpected answer.',
    );
  }
  return parsed.data;
}

export function getHealth(fetchImpl?: typeof fetch): Promise<HealthResponse> {
  return getJson('/api/health', healthResponseSchema, fetchImpl);
}
