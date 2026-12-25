import { describe, expect, it } from 'vitest';

import { resolveMotionPreference } from './preference';

describe('resolveMotionPreference', () => {
  it('follows the system when the app setting is absent', () => {
    expect(resolveMotionPreference(undefined, undefined, false)).toEqual({ motion: true, celebrations: true });
    expect(resolveMotionPreference(undefined, undefined, true)).toEqual({ motion: false, celebrations: false });
  });

  it('lets an explicit setting win over the system in both directions', () => {
    expect(resolveMotionPreference('reduced', 'on', false).motion).toBe(false);
    expect(resolveMotionPreference('full', 'on', true).motion).toBe(true);
  });

  it('turns celebrations off in Calm mode without turning motion off', () => {
    expect(resolveMotionPreference('full', 'off', false)).toEqual({ motion: true, celebrations: false });
  });
});
