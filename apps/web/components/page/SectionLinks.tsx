import type { ReactNode } from 'react';

import { ListGroup, ListRow } from '@naitikos/design-system';

import { iconForPath } from '@/lib/navigation/icons';
import { pillarForPath } from '@/lib/theme/pillar';

export type SectionLink = {
  readonly href: string;
  readonly title: string;
  readonly description?: string;
  /** A live figure for the row: how many, how recent. */
  readonly value?: string;
};

/**
 * The pages inside a section, as one grouped list.
 *
 * Every overview had its own version of this: a grid of cards here, a row of
 * text buttons there. One component means a page is found the same way
 * everywhere, with the same icon it has in search.
 */
export function SectionLinks({
  items,
  title,
  label,
}: {
  readonly items: readonly SectionLink[];
  readonly title?: string;
  /** Accessible name when there is no visible title. */
  readonly label?: string;
}): ReactNode {
  return (
    <ListGroup
      {...(title === undefined ? {} : { title })}
      {...(label === undefined ? {} : { label })}
    >
      {items.map((item) => {
        const icon = iconForPath(item.href);
        const pillar = pillarForPath(item.href);
        return (
          <ListRow
            key={item.href}
            href={item.href}
            title={item.title}
            {...(item.description === undefined ? {} : { detail: item.description })}
            {...(item.value === undefined ? {} : { value: item.value })}
            {...(icon === undefined ? {} : { icon })}
            {...(pillar === null ? {} : { pillar })}
          />
        );
      })}
    </ListGroup>
  );
}
