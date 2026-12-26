/**
 * Assertions about the stylesheet itself.
 *
 * ## Why a test can reach a CSS file at all
 *
 * The rest of this package's tests are pure functions, because there is no DOM
 * environment (see `Field.test.ts`). These are neither — they read
 * `components.css` off disk and assert on its text. That is a blunt
 * instrument, and it is the right one for exactly two kinds of rule:
 *
 * 1. **Rules that are invisible when they break.** A missing `:active` state
 *    is not a failing render, it is a screen that quietly stops acknowledging
 *    taps. Nobody files that bug; they just tap twice. There was exactly one
 *    `:active` rule in the entire stylesheet before this pass, which is what
 *    happens to a rule with no enforcement.
 * 2. **Token discipline.** §8.1 says "a component may only reference tier 3",
 *    and a literal `1px` slips past review every time because it is correct
 *    today. Thirty-nine of them had accumulated against a
 *    `--border-width-hairline` token that already existed.
 *
 * Comments are stripped before matching, so the prose in the stylesheet can
 * discuss `1px` and `900ms` freely — which it needs to, since explaining why
 * a literal is wrong requires writing one down.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const CSS = readFileSync(
  fileURLToPath(new URL('../styles/components.css', import.meta.url)),
  'utf8',
);

/** The stylesheet with every comment removed. */
const DECLARATIONS = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

describe('press feedback (§8.6 "state feedback (toggle, press)")', () => {
  /*
   * On touch there is no hover, so the press state is the only confirmation
   * that a tap landed. Each of these is a surface the operator taps with a
   * finger, several of them in a hurry (`food-tile`, §4.3's ten-second
   * surface) or half-awake (`scale__option`, the Daily Close).
   */
  const PRESSABLE = [
    'nos-card--interactive',
    'nos-card__link',
    'nos-list-row__main--target',
    'nos-option-row',
    'nos-food-tile',
    'nos-tag--suggestion',
    'nos-tag__remove',
    'nos-menu__item',
    'nos-segmented__item',
    'nos-scale__option',
    'nos-listbox__option',
    'nos-table__sort',
  ] as const;

  for (const surface of PRESSABLE) {
    it(`.${surface} reacts to a press`, () => {
      expect(DECLARATIONS).toMatch(new RegExp(`\\.${surface}[^{,]*:active`));
    });
  }
});

describe('token discipline (§8.1)', () => {
  it('has no literal border widths', () => {
    // `--border-width-hairline` and `--border-width-emphasis` both exist and
    // both were unused in this file.
    expect(DECLARATIONS).not.toMatch(/:\s*\d+px (solid|dashed|dotted)/);
    expect(DECLARATIONS).not.toMatch(/border-width:\s*\d+px/);
  });

  it('has no literal animation durations', () => {
    // `--duration-rotation` was defined, unused, and equal to the `900ms` the
    // spinner had written out by hand.
    expect(DECLARATIONS).not.toMatch(/animation:[^;]*\d+m?s /);
  });

  it('draws the adherence cell at the radius token', () => {
    // `--radius-xs` was defined and unused while `.nos-grid__cell` wrote 2px.
    expect(DECLARATIONS).not.toMatch(/border-radius:\s*\d+px/);
  });

  it('keeps the visually-hidden clip rectangle, which is not a border', () => {
    // A guard on the guard: the rules above must not tempt anyone into
    // tokenising the 1px box that makes `clip: rect(0,0,0,0)` work. It is a
    // magic number by specification.
    expect(DECLARATIONS).toMatch(/clip:\s*rect\(0, 0, 0, 0\)/);
  });
});

describe('measured values are tabular (§8.3)', () => {
  /*
   * "Non-tabular figures make columns of numbers jitter, which reads as
   * instability in a data-dense product." Each of these carries numbers and
   * did not have it: badges carry counts everywhere, toasts say "3 sets
   * saved", and `.nos-plot__label` sat beside two siblings that were already
   * tabular.
   */
  for (const rule of ['.nos-badge', '.nos-toast', '.nos-plot__label', '.nos-metric__value']) {
    it(`${rule} renders figures in fixed-width columns`, () => {
      const block = new RegExp(`\\${rule} \\{[^}]*font-variant-numeric:\\s*tabular-nums`);
      expect(DECLARATIONS).toMatch(block);
    });
  }
});

describe('the .nos-grid collision', () => {
  it('does not style the bare class the layout primitive also emits', () => {
    // `primitives/Layout.tsx` and `charts/AdherenceGrid.tsx` both emit
    // `.nos-grid`, so a rule on the bare selector puts the heatmap's 8px inset
    // on every layout grid in the application. Scoped to a container that
    // actually holds a heatmap until the class can be renamed.
    expect(DECLARATIONS).not.toMatch(/^\.nos-grid \{/m);
    expect(DECLARATIONS).toMatch(/\.nos-grid:has\(> \.nos-grid__body\) \{/);
  });
});

describe('mobile-first (§8.4)', () => {
  it('contains no max-width media queries', () => {
    // "Mobile-first without qualification." The repo has none; a single
    // `max-width` query is how a codebase starts writing desktop rules and
    // subtracting from them.
    expect(DECLARATIONS).not.toMatch(/@media[^{]*max-width/);
  });
});
