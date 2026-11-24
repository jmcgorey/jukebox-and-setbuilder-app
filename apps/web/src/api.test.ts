import { describe, expect, it } from 'vitest';
import { ApiRequestError, getHealth } from './api.ts';

function fakeFetch(status: number, body: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
}

describe('getHealth', () => {
  it('returns the parsed health response', async () => {
    const body = {
      status: 'ok',
      database: { serverTime: '2026-11-23T20:15:00.000+00:00', performerCount: 2 },
    };
    await expect(getHealth(fakeFetch(200, body))).resolves.toEqual(body);
  });

  it('turns the shared error shape into an ApiRequestError', async () => {
    const error = getHealth(
      fakeFetch(503, { error: { code: 'database_unavailable', message: 'Down' } }),
    );
    await expect(error).rejects.toBeInstanceOf(ApiRequestError);
    await expect(error).rejects.toMatchObject({ status: 503, code: 'database_unavailable' });
  });

  it('rejects responses that do not match the schema', async () => {
    await expect(getHealth(fakeFetch(200, { status: 'maybe' }))).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('reports network failures', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(getHealth(failingFetch)).rejects.toMatchObject({ code: 'network_error' });
  });
});
