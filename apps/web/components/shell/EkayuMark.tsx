/**
 * The Ekayu mark.
 *
 * ## What it is
 *
 * One continuous stroke. It enters from below, folds twice, and leaves above.
 *
 * *Ekayu* is *eka* — one — carrying the sense of a single life-thread: a record
 * that stays unbroken across twenty years. The mark is the most literal thing
 * that sentence can be drawn as, which is the point. It is one path, drawn
 * without lifting: the pen never leaves the surface, so there is nowhere in the
 * glyph where the record stops and restarts. The two folds are where the line
 * *turns*, not where it ends — the way a long record is folded to fit a page
 * without being cut. Both tails run past the folds and off toward the edges,
 * because the thing this application holds started before today and does not
 * finish at the bottom of the screen.
 *
 * It is drawn on the same 24-unit grid, with the same round caps and the same
 * 2/2.25 stroke weights, as the 72 Lucide glyphs in
 * `design-system/src/icons/registry.ts` (§8.5). A brand mark that sits beside
 * an icon set at a different optical weight reads as a foreign object pasted
 * into the chrome; sharing the grid is what makes it look like it belongs to
 * the product rather than to a marketing page.
 *
 * ## What it deliberately is not
 *
 * No gradient, no fill, no second colour, no enclosing badge. §8.7 makes dark
 * the default and light a real theme, and §8.13 requires the product to survive
 * being printed for a doctor — a monoline glyph on `currentColor` is correct in
 * all three of those situations without a variant, and a mark with a variant
 * per context is a mark that will drift.
 *
 * It also uses no status colour. §8.2 reserves `--color-critical`,
 * `--color-positive` and `--color-caution` for destructive actions, confirmed
 * completion and system attention; a permanent chrome element painted in one of
 * them would put a standing judgement on every screen of a health record, which
 * is exactly the failure §8.2 exists to prevent.
 *
 * ## Colour
 *
 * `currentColor`, always. The mark takes the colour of the text it sits with,
 * so the sidebar, the top bar, the sign-in screen and a printed page each get a
 * correct mark without any of them being told which theme is active.
 *
 * The same geometry is duplicated once, as a static file at
 * `public/brand/ekayu-mark.svg`, for the places a React component cannot reach
 * — a favicon pipeline, an `<img>`, an exported document. If the path below
 * changes, that file changes with it.
 */

import type { ReactNode, SVGProps } from 'react';
import { ICON_SIZES, type IconSize } from '@naitikos/design-system';

/**
 * The path, as a single `d`.
 *
 * Point-symmetric about the centre of the 24-unit box: the bottom-left tail and
 * the top-right tail map onto each other under a half turn, and so do the two
 * folds. That symmetry is what stops the mark from reading as a rising line —
 * an upward-tilting glyph in a health application is a claim about the data,
 * and this mark is not allowed to make one (§8.2).
 */
const MARK_PATH = 'M6 20.5V7a3 3 0 0 1 6 0v10a3 3 0 0 0 6 0V3.5';

export type EkayuMarkProps = {
  /**
   * Tokenised icon sizes (§8.5), so the mark lines up optically with the icons
   * and the type it sits beside. Anything larger — the sign-in lockup — is set
   * in CSS from `--size-icon-*`, because a display size is a layout decision
   * belonging to the screen rather than to the mark.
   */
  readonly size?: IconSize | undefined;
  readonly className?: string | undefined;
  /**
   * Accessible name, or `null` when the mark is decorative.
   *
   * Mirrors `Icon`'s contract deliberately (§8.5: "icons never appear without a
   * text label or an `aria-label`, and never as the sole carrier of meaning").
   * Every current call site renders the wordmark "Ekayu" next to the mark, so
   * every current call site passes `null` — announcing "Ekayu Ekayu" to a
   * screen reader is the failure this prop exists to make deliberate.
   */
  readonly label?: string | null | undefined;
} & Omit<SVGProps<SVGSVGElement>, 'ref' | 'className'>;

export function EkayuMark({
  size = 'md',
  className,
  label = null,
  ...rest
}: EkayuMarkProps): ReactNode {
  const pixels = ICON_SIZES[size];

  return (
    <svg
      width={pixels}
      height={pixels}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      // The same rule `Icon` applies: a 2-unit stroke on a 16px glyph reads
      // noticeably lighter than the text beside it, so the small size is
      // compensated rather than left to look under-inked next to a label.
      strokeWidth={size === 'sm' ? 2.25 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label === null ? true : undefined}
      aria-label={label ?? undefined}
      role={label === null ? undefined : 'img'}
      // Never squashed by a flex row, for the same reason `Icon` is not: a mark
      // compressed to 13px beside a long label is a rendering bug that looks
      // like a design decision.
      style={{ flexShrink: 0 }}
      {...rest}
    >
      <path d={MARK_PATH} />
    </svg>
  );
}
