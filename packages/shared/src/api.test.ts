import { describe, expect, it } from 'vitest';
import { apiErrorSchema, healthResponseSchema } from './api.ts';
import { performerLinkSchema } from './performer.ts';

describe('healthResponseSchema', () => {
  it('accepts a health response with a timestamp offset', () => {
    const result = healthResponseSchema.safeParse({
      status: 'ok',
      database: { serverTime: '2026-11-23T20:15:00.000+00:00', performerCount: 0 },
    });
    expect(result.success).toBe(true);
  });

  it('rejects a negative performer count', () => {
    const result = healthResponseSchema.safeParse({
      status: 'ok',
      database: { serverTime: '2026-11-23T20:15:00.000Z', performerCount: -1 },
    });
    expect(result.success).toBe(false);
  });
});

describe('apiErrorSchema', () => {
  it('requires a code and a message', () => {
    expect(
      apiErrorSchema.safeParse({ error: { code: 'not_found', message: 'Nope' } }).success,
    ).toBe(true);
    expect(apiErrorSchema.safeParse({ error: { code: 'not_found' } }).success).toBe(false);
  });
});

describe('performerLinkSchema', () => {
  it('only accepts http and https links', () => {
    expect(
      performerLinkSchema.safeParse({ label: 'Site', url: 'https://example.com' }).success,
    ).toBe(true);
    expect(
      performerLinkSchema.safeParse({ label: 'Bad', url: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });
});
