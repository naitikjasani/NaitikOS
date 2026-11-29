import type { ReactNode } from 'react';
import { Inline, type SpaceStep } from '@naitikos/design-system';

/**
 * A wide primary column and a narrow companion beside it.
 *
 * ## The problem this solves, stated once
 *
 * `Grid` is the right tool whenever the things being laid out are *peers* —
 * nine module cards, four vitals, a row of figures — because `auto-fit` +
 * `minmax(min(…, 100%), 1fr))` gives equal tracks that collapse to one column
 * on a phone with no media query. It is the wrong tool when the two things are
 * not peers. On `/today` the ritual and the count are deliberately unequal
 * (see `features/today/components/NowPanel.tsx`: "the two cards are not
 * equals"), and rendering them as two 50% tracks would state the opposite.
 *
 * ## Why this is the one place flex sizing is written by hand
 *
 * §8.4 discourages ad-hoc flexbox *in feature code*, and this is the layout
 * layer rather than feature code — the same exemption `Stack`, `Inline` and
 * `Grid` themselves rely on. The row is an `Inline`, so the wrapping, the
 * token-typed gap and the density scale all come from the primitive; the only
 * thing added here is a `flex` on each of the two children, which no primitive
 * exposes and which is the entire mechanism:
 *
 *   primary   `flex: 3 1 26rem`
 *   companion `flex: 2 1 16rem`
 *
 * The bases sum to 42rem. Below that the row cannot fit both and `Inline`'s
 * wrap puts the companion underneath at full width; above it they sit side by
 * side and share the surplus 3:2, which keeps the primary at roughly 60% at
 * every width rather than at one width. **There is no media query and no
 * breakpoint constant** — §8.4 is "mobile-first without qualification", and
 * the repo has never contained a `max-width` query. Single column is what
 * happens when nothing is done; two columns are what the extra space buys.
 *
 * In this app's shell that threshold lands where it should: the content box is
 * ~659px at a 768px viewport (one column) and ~720px at 1024px (two). So the
 * composition appears at `lg` and above, which is §8.4's "desktop is the
 * analysis surface and gets progressive enhancement, never the reverse".
 *
 * `minWidth: 0` on both children because a flex item's default `min-width:
 * auto` refuses to shrink below its content — one long unbroken string in a
 * table or a code span is all it takes to push a 200%-zoom layout into
 * horizontal scroll.
 *
 * `align="start"` so the companion sits at the top of the row rather than
 * stretching to the primary's height, which would turn a short card into a
 * tall empty box — §8.8's "an empty card is a designed state, not a blank
 * rectangle" cuts against inflating one.
 */
export type PageColumnsProps = {
  /** The screen's answer to its own question. Renders first in source order. */
  readonly primary: ReactNode;
  /** Context beside it. Wraps underneath when there is not room for both. */
  readonly companion: ReactNode;
  readonly gap?: SpaceStep;
};

export function PageColumns({ primary, companion, gap = '4' }: PageColumnsProps): ReactNode {
  return (
    <Inline gap={gap} align="start">
      <div style={{ flex: '3 1 26rem', minWidth: 0 }}>{primary}</div>
      <div style={{ flex: '2 1 16rem', minWidth: 0 }}>{companion}</div>
    </Inline>
  );
}
