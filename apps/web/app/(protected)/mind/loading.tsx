/**
 * Mind loads at reading width, not content width.
 *
 * Five of this pillar's screens — the journal, an entry, therapy, the prompts —
 * set `width="reading"` because they are prose (§8.4). Covering them with the
 * default content-width skeleton would reflow the measure the instant the page
 * resolved, which is exactly the shift §8.6 asks a skeleton to prevent.
 *
 * Long paragraph blocks rather than card rows, for the same reason.
 */

import type { ReactNode } from 'react';

import { PageSkeleton } from '../_lib/PageSkeleton';

export default function MindLoading(): ReactNode {
  return <PageSkeleton width="reading" cards={2} rowsPerCard={5} label="Loading Mind" />;
}
