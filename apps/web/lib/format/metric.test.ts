import { describe, expect, it } from 'vitest';

import { metricName } from './metric';

describe('metricName', () => {
  it('names a registered metric', () => {
    expect(metricName('body.weight')).toBe('Bodyweight');
  });

  it('leaves a key it does not know alone', () => {
    expect(metricName('body.unknown')).toBe('body.unknown');
  });
});
