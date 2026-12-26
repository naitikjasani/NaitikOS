import { describe, expect, it } from 'vitest';

import { ringRatio } from './Figure';

describe('ringRatio', () => {
  it('is the share of the target reached', () => {
    expect(ringRatio(45, 90)).toBe(0.5);
  });

  it('stays full past the target rather than wrapping round again', () => {
    expect(ringRatio(120, 90)).toBe(1);
  });

  it('draws nothing when there is no usable target or value', () => {
    expect(ringRatio(5, 0)).toBe(0);
    expect(ringRatio(Number.NaN, 90)).toBe(0);
    expect(ringRatio(-3, 90)).toBe(0);
  });
});
