import type { ReactNode } from 'react';
import { Stack, type SpaceStep } from '@naitikos/design-system';

/**
 * The vertical rhythm of a screen — one value, one place.
 *
 * ## Why this exists
 *
 * §8.4 makes a specific promise: "layout consistency is what makes a
 * sixteen-domain application feel like one product rather than sixteen." The
 * root gap of a screen is the single largest expression of that promise, and
 * it was the least consistent thing in the app. Measured across the 104
 * screens before this wrapper existed: `gap="5"` on 44, `gap="6"` on 40,
 * `gap="4"` on 19, `gap="3"` on one. Navigating `/mind` → `/mind/mood` changed
 * the page's section spacing for no reason a person could name, and nothing in
 * the codebase was wrong — each screen had independently picked a sensible
 * number. That is exactly the failure mode a primitive is for: a rule that
 * lives in 104 places is not a rule.
 *
 * `PageSections` is the root of a screen's content. It takes no `gap`, on
 * purpose. A prop here would restore the thing it was written to remove.
 *
 * ## Why `6`
 *
 * `--space-6` is the gap `PageContainer` already uses between the page header
 * and the screen below it (§8.4). Making the gap *between* sections equal to
 * the gap *above the first* one is what turns a page into an even rhythm
 * rather than a header with a differently-spaced list stapled underneath. It
 * is also the roomier of the two values that were already in the majority, and
 * §8.4's density setting rescales it with everything else, so `compact` still
 * tightens the whole page from one token.
 *
 * ## What this is not
 *
 * Not a replacement for `Stack` inside a section. A card's internals, a list
 * of rows, a label above a figure — all of those are local spacing decisions
 * and stay as `Stack gap="1|2|3"`. This governs one level: the sections of a
 * screen.
 */

/**
 * The one root gap. Exported so a screen that genuinely cannot use the
 * component — a `Grid` at the root, say — can still be on the same rhythm
 * rather than guessing.
 */
export const PAGE_SECTION_GAP: SpaceStep = '6';

export type PageSectionsProps = {
  readonly children: ReactNode;
};

export function PageSections({ children }: PageSectionsProps): ReactNode {
  return <Stack gap={PAGE_SECTION_GAP}>{children}</Stack>;
}
