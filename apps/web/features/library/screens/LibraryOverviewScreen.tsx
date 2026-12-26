import type { ReactNode } from 'react';
import { About } from '@naitikos/design-system';

import { PageSections, SectionLinks } from '@/components/page';
import type { LibraryOverviewBoard } from '@/lib/platform/library';

/**
 * `/library` — the pillar overview (§3.2).
 *
 * **A Server Component.** A set of doors and six numbers; there is nothing on
 * it to interact with, so shipping a hydration bundle for it would buy nothing.
 *
 * The doors pattern is `/body`'s, deliberately — this page owns no data and no
 * logic beyond turning a count into a sentence.
 *
 * ## What this pillar is
 *
 * Almost nothing here is new. Every registry below is written by the module
 * that owns it — Gym writes exercises, Nutrition writes foods, Skin writes the
 * product register, the routine engine writes protocols, the seed writes
 * metrics. What had no home until now was *looking at them*: this is the
 * vocabulary the record is written in, finally given a place to be read.
 *
 * Which is also why nothing here is editable. §2.1's "no manual database
 * intervention" is satisfied by the register editors those modules already
 * ship, and a second editor over the same rows would be the second source of
 * truth §9.3(4) exists to prevent.
 *
 * ## A hub page, so it has one band and not five
 *
 * `HealthOverviewScreen` settles the five-band shape every content-bearing
 * overview follows — act, attend, state, record, doors. Library, like `/body`
 * and `/life`, is *only* the doors band: it owns no data, so there is nothing
 * to act on, attend to, or record. Rendering four empty bands to look like its
 * siblings would be a symmetry bought with four blank rectangles, which is the
 * opposite of what §8.8 asks for.
 */

type Door = {
  readonly href: string;
  readonly title: string;
  readonly description: string;
  readonly count: number | null;
};

export function LibraryOverviewScreen({ board }: { readonly board: LibraryOverviewBoard }): ReactNode {
  const counts = board.counts;

  const doors: readonly Door[] = [
    {
      href: '/library/metrics',
      title: 'Metrics',
      description:
        'Every registered metric with its unit, range, aggregation and what it actually means. Everything else in the record is built on it.',
      count: counts.metrics,
    },
    {
      href: '/library/exercises',
      title: 'Exercises',
      description: 'Canonical movement definitions — muscles, equipment, mechanic, and your own form cues.',
      count: counts.exercises,
    },
    {
      href: '/library/foods',
      title: 'Foods',
      description: 'Canonical food definitions and the basis their nutrition is stated per.',
      count: counts.foods,
    },
    {
      href: '/library/products',
      title: 'Products',
      description: 'The skincare and supplement register — brand, category, key actives, lifecycle events.',
      count: counts.products,
    },
    {
      href: '/library/protocols',
      title: 'Protocols',
      description: 'Personal protocols and SOPs: the routines skincare, dental hygiene and supplements all run on.',
      count: counts.protocols,
    },
    {
      href: '/library/tags',
      title: 'Tags',
      description: 'The controlled vocabulary applied across every domain.',
      count: counts.tags,
    },
  ];

  return (
    <PageSections>
      <SectionLinks
        label="Library pages"
        items={doors.map((door) => ({
          href: door.href,
          title: door.title,
          description: door.description,
          value:
            door.count === null
              ? 'Not readable'
              : door.count === 0
                ? 'None yet'
                : String(door.count),
        }))}
      />
      <About topic="the Library">
        A place to look things up. Every register here is written by the part of the app that owns
        it, so nothing is edited on these pages.
      </About>
    </PageSections>
  );
}
