import { describe, expect, it } from 'vitest';

import { displayDay } from './day';

const NOW = Date.UTC(2026, 11, 26);

describe('displayDay', () => {
  it('drops the year only when it is the current one', () => {
    expect(displayDay('2026-12-25', NOW)).toBe('25 Dec');
    expect(displayDay('2025-12-25', NOW)).toBe('25 Dec 2025');
    expect(displayDay('2027-01-03', NOW)).toBe('3 Jan 2027');
  });

  it('leaves anything that is not a real day alone', () => {
    expect(displayDay('today', NOW)).toBe('today');
    expect(displayDay('2026-02-31', NOW)).toBe('2026-02-31');
    expect(displayDay('', NOW)).toBe('');
  });
});
