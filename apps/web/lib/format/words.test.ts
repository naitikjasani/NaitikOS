import { describe, expect, it } from 'vitest';

import { capitalise } from './words';

describe('capitalise', () => {
  it.each([
    ['breakfast', 'Breakfast'],
    ['upper back', 'Upper back'],
    ['', ''],
  ])('%j becomes %j', (word, expected) => {
    expect(capitalise(word)).toBe(expected);
  });
});
