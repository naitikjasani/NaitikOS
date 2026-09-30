/**
 * The placeholder every protected `loading.tsx` renders.
 *
 * ## Why it mirrors `PageContainer` rather than centring a spinner
 *
 * §8.6: "**Skeletons do not shimmer; they hold layout.**" Holding layout is not
 * a stylistic preference — it is the entire function. The shapes below are the
 * same `Container`, the same `Stack gap="6"`, the same header block and the
 * same card rhythm that `PageContainer` produces, so when the real page arrives
 * nothing moves. A centred spinner guarantees a shift on every navigation, and
 * a skeleton whose shape does not match what loads is worse than no skeleton at
 * all, because it promises a layout and then withdraws it.
 *
 * `width` is passed through for the same reason: a reading-width page covered
 * by a content-width skeleton reflows the moment it resolves.
 *
 * No shimmer, no pulse, no announced count — one polite live region per page,
 * owned by the wrapper, because a screen reader enumerating eleven placeholder
 * blocks is worse than silence.
 */

import type { ReactNode } from 'react';
import { Card, CardBody, Container, Skeleton, Stack } from '@naitikos/design-system';

export type PageSkeletonProps = {
  /** Match the page's own `PageContainer` width (§8.4). */
  readonly width?: 'reading' | 'content' | 'wide' | 'full';
  /** How many card-shaped blocks the page usually opens with. */
  readonly cards?: number;
  /** Rows inside each card. */
  readonly rowsPerCard?: number;
  readonly label?: string;
};

export function PageSkeleton({
  width = 'content',
  cards = 2,
  rowsPerCard = 3,
  label = 'Loading page',
}: PageSkeletonProps): ReactNode {
  return (
    <Container width={width} className="page">
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="nos-visually-hidden">{label}</span>
        <Stack gap="6">
          {/* The header block: breadcrumb trail, `h1`, description. */}
          <Stack gap="2">
            <Skeleton width="30%" height="var(--space-4)" />
            <Skeleton width="45%" height="var(--space-8)" />
            <Skeleton width="65%" height="var(--space-4)" />
          </Stack>

          {Array.from({ length: cards }, (_, card) => (
            <Card key={card} variant="outlined">
              <CardBody>
                <Stack gap="3">
                  {Array.from({ length: rowsPerCard }, (_, row) => (
                    <Skeleton
                      key={row}
                      height="var(--space-4)"
                      // A short last row, because that is what a paragraph
                      // actually looks like. Equal bars read as a table.
                      width={row === rowsPerCard - 1 ? '55%' : '100%'}
                    />
                  ))}
                </Stack>
              </CardBody>
            </Card>
          ))}
        </Stack>
      </div>
    </Container>
  );
}
