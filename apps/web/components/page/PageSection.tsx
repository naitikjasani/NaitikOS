import type { ReactNode } from 'react';
import { Divider, Stack, Text } from '@naitikos/design-system';

/**
 * A named band of a screen — a quiet label, a rule, and the content under it.
 *
 * ## The structure that was there and could not be seen
 *
 * Every pillar overview in the application is laid out in the same five bands,
 * in the same order — act, attend, state, record, doors — and
 * `features/health/screens/HealthOverviewScreen.tsx` is the file that argues
 * for them. The argument is good and the information architecture is good. It
 * was also completely invisible: every band rendered as an identical outlined
 * card with a `title-3` header inside one `Stack`, so a screen with a
 * deliberate five-part shape read as nine interchangeable rectangles. A
 * structure the operator cannot perceive is a structure they cannot use to
 * find anything, which is the whole return on having one across sixteen
 * domains.
 *
 * ## Why a label and a rule, and nothing more
 *
 * A caption-sized label over a `Divider` is the quietest thing that makes a
 * boundary legible. §8.8 caps the container vocabulary at four card variants
 * "because container proliferation is how visual systems lose coherence" — so
 * a band is not a fifth container. It has no background, no border, no
 * padding, and adds no box: it is a heading and a line, and the cards below it
 * are unchanged.
 *
 * `Divider` rather than a styled border, because §8.4 wants the primitive and
 * because `Divider` carries `role="separator"` — the section break is
 * announced rather than skipped as an anonymous `<div>`.
 *
 * ## The heading level is load-bearing
 *
 * `h2`, and the cards inside a band drop to `h3`. §8.13 requires a document
 * outline, and the outline is the other half of making the structure
 * perceivable: a screen-reader user navigating by heading now hears five band
 * names and can descend into one, rather than nine sibling card titles with no
 * grouping. The `h1` remains `PageContainer`'s page title.
 *
 * ## No tone, ever
 *
 * The label is `caption`/`tertiary` and takes no tone prop. §8.2 — a band
 * heading sitting above health data must not be able to colour it, and the
 * cheapest way to guarantee that is to give the component nowhere to put a
 * colour.
 */
export type PageSectionProps = {
  /** The band name. Short — two words at most; it is a signpost, not a title. */
  readonly label: string;
  readonly children: ReactNode;
};

export function PageSection({ label, children }: PageSectionProps): ReactNode {
  return (
    <Stack gap="4" as="section">
      <Stack gap="2">
        <Text role="caption" tone="tertiary" as="h2">
          {label}
        </Text>
        <Divider />
      </Stack>
      {children}
    </Stack>
  );
}
