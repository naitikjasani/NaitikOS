import { describe, expect, it } from 'vitest';

import { pillarForPath } from './pillar';

describe('pillarForPath', () => {
  it('maps each pillar root and its children', () => {
    expect(pillarForPath('/money')).toBe('money');
    expect(pillarForPath('/money/transactions')).toBe('money');
    expect(pillarForPath('/mind/journal/prompts')).toBe('mind');
  });

  it('prefers the longest prefix', () => {
    expect(pillarForPath('/body')).toBe('body');
    expect(pillarForPath('/body/gym/log')).toBe('gym');
    expect(pillarForPath('/body/sleep')).toBe('sleep');
    expect(pillarForPath('/body/health/labs')).toBe('body');
  });

  it('matches whole path segments only', () => {
    expect(pillarForPath('/bodyweight')).toBeNull();
    expect(pillarForPath('/moneyish')).toBeNull();
  });

  it('leaves the brand pages unthemed', () => {
    expect(pillarForPath('/today')).toBeNull();
    expect(pillarForPath('/settings/appearance')).toBeNull();
  });
});
