/**
 * The blur gate — §8.10, "Inline validation on blur, never on keystroke."
 *
 * ## What this can and cannot assert
 *
 * This package deliberately has no DOM environment: `vitest.config.ts` includes
 * only `.ts` and argues that the high-value assertions here are the §8.13
 * contrast matrix rather than "does this component render". That decision is
 * still right, and it means the thing under test has to be the *rule*, not the
 * rendering of it.
 *
 * So `isFieldErrorVisible` is the rule, extracted. What remains untested is the
 * wiring — that every field calls it, and that `FieldShell` collects the blur.
 * Both of those are held by the compiler instead: `onFieldBlur` is a required
 * prop on `FieldShell`, so a field type that skips the gate does not build.
 * That is the reason the prop is required rather than optional.
 */

import { describe, expect, it } from 'vitest';

import { isFieldErrorVisible } from './Field';

describe('field error visibility', () => {
  it('hides the message while the field is untouched', () => {
    // The whole point. A parent that recomputes `error` on every keystroke —
    // which is the natural way to write a controlled form — must not produce a
    // message that appears halfway through typing an email address.
    expect(isFieldErrorVisible(false, undefined)).toBe(false);
  });

  it('shows the message once the field has been blurred', () => {
    expect(isFieldErrorVisible(true, undefined)).toBe(true);
  });

  it('shows the message on an untouched field when the form reveals it', () => {
    // Submitting an empty form with the keyboard touches nothing. Hiding every
    // error because the user never focused a field is not a defensible outcome.
    expect(isFieldErrorVisible(false, true)).toBe(true);
  });

  it('lets an explicit false override a blur', () => {
    // A form beginning a fresh attempt clears the previous verdict rather than
    // leaving stale messages under fields the user is about to retype.
    expect(isFieldErrorVisible(true, false)).toBe(false);
  });
});
