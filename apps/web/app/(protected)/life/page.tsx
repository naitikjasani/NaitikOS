/**
 * `/life` — the pillar overview.
 *
 * Five modules and one pointer. §3.3 R6 keeps a route absent until it has a
 * surface — "A visible-but-empty module teaches the user that the system is a
 * graveyard" — so each of these joined the list on the commit that gave it one.
 * People and Places were the last two to arrive.
 *
 * **Insights is not a Life module.** §3.2 puts it at the top level beside
 * `/ask`, because a finding is a lens over the whole record rather than
 * something Life owns — an adherence finding is about Body. It is listed here
 * anyway, and deliberately: the primary nav has no entry for it, so without
 * this card the only route to the inbox is the command palette, which is a
 * surface you have to already know about. Its sibling `/ask` has exactly that
 * problem today.
 *
 * ## A hub page: the doors band, and nothing else
 *
 * `features/health/screens/HealthOverviewScreen.tsx` settles the five-band
 * shape every content-bearing overview follows — act, attend, state, record,
 * doors. This page is the doors band on its own, because it owns no data and
 * therefore has nothing to act on, attend to, or record. Four empty bands here
 * would buy a symmetry with four blank rectangles, which is the exact thing
 * §8.8 rules out.
 */

import type { ReactNode } from 'react';
import { SectionLinks } from '@/components/page';

import { PageContainer } from '@/components/shell';

export const metadata = { title: 'Life · Ekayu' };

const MODULES = [
  {
    href: '/life/goals',
    title: 'Goals',
    description: 'Targets over numbers you already record.',
  },
  {
    href: '/insights',
    title: 'Insights',
    description: 'Findings that survived the statistics. Usually empty.',
  },
  {
    href: '/life/reviews',
    title: 'Reviews',
    description: 'What happened, drafted from the record for you to edit.',
  },
  {
    href: '/life/documents',
    title: 'Documents',
    description: 'Where the paperwork is and what it says.',
  },
  {
    href: '/life/people',
    title: 'People',
    description: 'Who you have not spoken to, against a rhythm you set.',
  },
  {
    href: '/life/places',
    title: 'Places',
    description: 'Where you were, and for how long.',
  },
] as const;

export default function LifePage(): ReactNode {
  return (
    <PageContainer title="Life" description="What you said mattered, and where the paperwork is.">
      {/* A grid rather than a column — see `/body/page.tsx` for the argument.
          §8.4: one column at 360px, three at 1440, no media query. */}
      <SectionLinks label="Life pages" items={MODULES} />
    </PageContainer>
  );
}
