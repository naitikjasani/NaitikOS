import { describe, expect, it } from 'vitest';

import { displayDecimal } from './decimal';

describe('displayDecimal', () => {
  it('drops the stored precision for display', () => {
    expect(displayDecimal('74.300000')).toBe('74.3');
    expect(displayDecimal('80.000000')).toBe('80');
    expect(displayDecimal('-2.500')).toBe('-2.5');
  });

  it('leaves text that is not a decimal alone', () => {
    expect(displayDecimal('n/a')).toBe('n/a');
  });
});
