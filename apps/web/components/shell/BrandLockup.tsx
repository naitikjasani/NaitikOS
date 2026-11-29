/**
 * The Ekayu lockup — the mark and the wordmark, set together.
 *
 * ## Why this is a component and not two elements in a row
 *
 * The product name appeared in three places — the sidebar, the top bar and the
 * sign-in screen — as a bare `<Text role="title-3">`. That is the same
 * typographic role as the heading on a card, which meant the name of the
 * product was rendered identically to the phrase "Latest vitals". A lockup that
 * exists only as an inline fragment drifts the moment a fourth surface needs
 * it; written once, the relationship between mark, name and optical size is a
 * thing that can be changed in one place.
 *
 * ## The relationship
 *
 * The mark is sized from the same `--size-icon-*` scale the wordmark's type
 * role is aligned to (§8.5: "sizes are tokenised at 16 / 20 / 24 / 32, aligned
 * to the type scale so an icon beside text always sits on the same optical
 * baseline"), so `sm` pairs with `body-sm` and `md` with a `title-3` wordmark.
 *
 * The wordmark is tracked one step tighter than body text. A name set at the
 * same tracking as a sentence reads as a word in a sentence; a wordmark is a
 * single object, and the tightening is the smallest available signal that it is
 * one. It is a token (`--letter-spacing-snug`), not a hand-chosen em value —
 * §8.1 has no tier for "whatever looked right".
 *
 * ## Layout
 *
 * `Inline` sets `display: flex` as an inline style, which beats a stylesheet
 * rule of any normal specificity. So this component never carries the
 * `.sidebar__brand` / `.topbar__brand` class itself — those live on the
 * wrapper, which is what the shell's breakpoint rules toggle with
 * `display: none`. Putting the class here would defeat the rule that keeps
 * exactly one copy of the name on screen at every width, and the symptom would
 * be two wordmarks side by side on a desktop layout.
 */

import type { ReactNode } from 'react';
import { Inline, Text } from '@naitikos/design-system';
import type { IconSize } from '@naitikos/design-system';

import { EkayuMark } from './EkayuMark';

export type BrandLockupProps = {
  /** The mark's size. The wordmark's type role is paired to it below. */
  readonly size?: IconSize | undefined;
  readonly className?: string | undefined;
};

export function BrandLockup({ size = 'md', className }: BrandLockupProps): ReactNode {
  return (
    <Inline gap="2" align="center" wrap={false} {...(className === undefined ? {} : { className })}>
      {/*
        The mark is decorative here and says so. §8.5 forbids an unlabelled
        icon; the other way to get this wrong is to label it anyway, and have a
        screen reader announce "Ekayu Ekayu" on every page of the application.
      */}
      <EkayuMark size={size} label={null} />
      <Text
        role={size === 'sm' ? 'body-sm' : 'title-3'}
        as="p"
        style={{ letterSpacing: 'var(--letter-spacing-snug)' }}
      >
        Ekayu
      </Text>
    </Inline>
  );
}
