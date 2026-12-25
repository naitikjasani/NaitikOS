import { describe, expect, it } from 'vitest';

import { greetingTitle, partOfDay } from './greeting';

// 06:30 UTC is 12:00 in Kolkata (UTC+5:30) and 22:30 the previous day in Los Angeles (UTC-8).
const AT = new Date('2026-12-01T06:30:00Z');

describe('partOfDay', () => {
  it('reads the hour in the person’s own time zone', () => {
    expect(partOfDay('Asia/Kolkata', AT)).toBe('Good afternoon');
    expect(partOfDay('America/Los_Angeles', AT)).toBe('Good evening');
    expect(partOfDay('UTC', AT)).toBe('Good morning');
  });

  it('falls back to UTC for a zone it does not know', () => {
    expect(partOfDay('Not/A_Zone', AT)).toBe('Good morning');
  });

  it('treats the small hours as evening, not morning', () => {
    expect(partOfDay('UTC', new Date('2026-12-01T03:00:00Z'))).toBe('Good evening');
  });
});

describe('greetingTitle', () => {
  it('addresses the person by name', () => {
    expect(greetingTitle({ name: 'Dhruvi', timezone: 'Asia/Kolkata' }, 'Today', AT)).toBe(
      'Good afternoon, Dhruvi',
    );
  });

  it('uses the fallback when no name is known', () => {
    expect(greetingTitle(null, 'Today', AT)).toBe('Today');
  });

  it('greets without a name when the profile has none', () => {
    expect(greetingTitle({ name: null, timezone: 'Asia/Kolkata' }, 'Today', AT)).toBe('Good afternoon');
  });
});
