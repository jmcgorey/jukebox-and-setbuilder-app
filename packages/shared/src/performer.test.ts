import { describe, expect, it } from 'vitest';
import { PROFILE_LIMITS, performerLinkSchema, profileSchema } from './performer.ts';

const validProfile = {
  displayName: 'Sam Rivers',
  bio: 'Acoustic covers, Thursdays at the Anchor.',
  tipUrl: 'https://venmo.com/u/example',
  links: [{ label: 'Website', url: 'https://example.com' }],
  autoCloseHours: 8,
};

describe('profileSchema', () => {
  it('accepts a valid profile and trims the display name', () => {
    const result = profileSchema.parse({ ...validProfile, displayName: '  Sam Rivers  ' });
    expect(result.displayName).toBe('Sam Rivers');
  });

  it('treats an empty tip link as no tip link', () => {
    expect(profileSchema.parse({ ...validProfile, tipUrl: '  ' }).tipUrl).toBeNull();
    expect(profileSchema.parse({ ...validProfile, tipUrl: null }).tipUrl).toBeNull();
  });

  it('rejects a blank display name', () => {
    expect(profileSchema.safeParse({ ...validProfile, displayName: '   ' }).success).toBe(false);
  });

  it('rejects tip links that are not http or https', () => {
    expect(
      profileSchema.safeParse({ ...validProfile, tipUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });

  it('limits the number of links', () => {
    const links = Array.from({ length: PROFILE_LIMITS.links + 1 }, (_, i) => ({
      label: `Link ${i}`,
      url: 'https://example.com',
    }));
    expect(profileSchema.safeParse({ ...validProfile, links }).success).toBe(false);
  });

  it('keeps auto-close hours within range', () => {
    expect(profileSchema.safeParse({ ...validProfile, autoCloseHours: 0 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...validProfile, autoCloseHours: 49 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...validProfile, autoCloseHours: 2.5 }).success).toBe(false);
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

  it('requires a label', () => {
    expect(performerLinkSchema.safeParse({ label: ' ', url: 'https://example.com' }).success).toBe(
      false,
    );
  });
});
