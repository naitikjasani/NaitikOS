/**
 * The timeline is a long list of short dated rows, not two tall cards.
 *
 * It is also the slowest pillar to arrive — every route here merges across
 * domains — so this fallback is the one an operator actually sits in front of,
 * and the one whose shape being wrong would be most visible. Many small blocks,
 * matching the entry rhythm (§8.6).
 */

import type { ReactNode } from 'react';

import { PageSkeleton } from '../_lib/PageSkeleton';

export default function TimelineLoading(): ReactNode {
  return <PageSkeleton cards={5} rowsPerCard={2} label="Loading the timeline" />;
}
