'use client';

import { usePathname } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { Icon, ListGroup, ListRow, SearchField, Sheet, Text, cn } from '@naitikos/design-system';

import {
  MOBILE_NAV_LIMIT,
  activeNavId,
  showsUnbuiltRoutes,
  visibleNavItems,
} from '@/lib/navigation/config';
import { useNavigationStore } from '@/lib/stores/navigation.store';
import { pillarForPath } from '@/lib/theme/pillar';
import { DESTINATIONS, NAV_SECTIONS, type NavNode } from './navigation-tree';
import { NavLink } from './NavLink';

/**
 * The phone tab bar.
 *
 * Bottom-placed, which is not a style choice: §8.12 notes bottom sheets are
 * "reachable one-handed, which matters when logging a set with a phone in one
 * hand", and the same reach argument applies to navigation. A top tab bar on a
 * 6-inch phone requires a grip change.
 *
 * That reach argument is also the bar's boundary. It holds for a 360px screen
 * held in one hand and fails entirely for a tablet held by its sides, where the
 * bottom edge is the part of the screen a thumb never visits — so the bar is
 * gone from `md`, replaced by the rail (§8.4: progressive enhancement, not a
 * stretched phone). The five targets below are sized for the width they
 * actually serve rather than for the widest one they might survive.
 *
 * ## Four tabs and a door
 *
 * `MOBILE_NAV_LIMIT` caps the *pillar* tabs at four, and that cap is still
 * right. But four tabs out of ninety routes left everything from `/library` to
 * `/settings/data/export` unreachable on a phone except through ⌘K — which does
 * not exist on a phone. The fifth entry is not a pillar; it is the door to the
 * rest of the tree, and it is the reason the sidebar's absence below `lg` is no
 * longer a loss of reach.
 *
 * The 44px arithmetic (§8.13) still holds at five: on the narrowest supported
 * viewport, 360px less two 8px gutters and four 8px separators gives 62px per
 * target. Six would give 50px before separators and is the point at which this
 * stops being safe, so five is the ceiling rather than a starting point.
 */
export function MobileNav(): ReactNode {
  const pathname = usePathname();
  const active = activeNavId(pathname);
  const items = visibleNavItems(showsUnbuiltRoutes()).slice(0, MOBILE_NAV_LIMIT);

  const isOpen = useNavigationStore((state) => state.isMobileNavOpen);
  const setOpen = useNavigationStore((state) => state.setMobileNavOpen);

  // A route outside the four tabs — `/library`, `/settings/privacy` — would
  // otherwise leave the whole bar unlit, which reads as "you are nowhere".
  const isElsewhere = active === null || !items.some((item) => item.id === active);

  return (
    <>
      <nav className="mobile-nav" aria-label="Primary" data-shell-nav>
        <ul className="mobile-nav__list" role="list">
          {items.map((item) => (
            <li key={item.id} className="mobile-nav__item">
              <NavLink
                href={item.href}
                label={item.label}
                icon={item.icon}
                variant="tab"
                state={active === item.id ? 'current' : 'idle'}
                available={item.available}
              />
            </li>
          ))}
          <li className="mobile-nav__item">
            <button
              type="button"
              className={cn('tab-link', isElsewhere && 'is-branch')}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              onClick={() => {
                setOpen(true);
              }}
            >
              <Icon name="data.grid" label={null} size="md" />
              <Text role="caption" tone="inherit" as="span">
                Browse
              </Text>
            </button>
          </li>
        </ul>
      </nav>

      <MobileNavSheet open={isOpen} onOpenChange={setOpen} />
    </>
  );
}

/** `Gym, Nutrition, Composition` — what a section holds, before it is opened. */
function childNames(node: NavNode): string | undefined {
  return node.children?.map((child) => child.label).join(', ');
}

/**
 * Every page, by section, with a search over all of them.
 *
 * Sections are listed rather than their pages, because sixteen rows can be
 * scanned and ninety cannot. Search reaches the ninety.
 */
function MobileNavSheet({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}): ReactNode {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      needle === ''
        ? []
        : DESTINATIONS.filter((destination) =>
            [destination.label, ...destination.trail].join(' ').toLowerCase().includes(needle),
          ),
    [needle],
  );

  const setOpen = (next: boolean): void => {
    if (!next) setQuery('');
    onOpenChange(next);
  };
  const close = (): void => {
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen} title="Browse" side="bottom">
      <div className="browse">
        <SearchField label="Search every page" value={query} onValueChange={setQuery} />
        {needle === '' ? (
          NAV_SECTIONS.map((section) => (
            <ListGroup key={section.id} label={section.label}>
              {section.items.map((item) => {
                const names = childNames(item);
                const pillar = pillarForPath(item.href);
                return (
                  <ListRow
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    icon={item.icon ?? 'status.info'}
                    {...(names === undefined ? {} : { detail: <Text role="body-sm" tone="inherit" as="span" lines={1}>{names}</Text> })}
                    {...(pillar === null ? {} : { pillar })}
                    onSelect={close}
                  />
                );
              })}
            </ListGroup>
          ))
        ) : matches.length === 0 ? (
          <Text role="body-sm" tone="secondary" align="center">
            No page matches “{query.trim()}”.
          </Text>
        ) : (
          <ListGroup label="Matching pages">
            {matches.map((match) => {
              const pillar = pillarForPath(match.href);
              return (
                <ListRow
                  key={match.href}
                  href={match.href}
                  title={match.label}
                  icon={match.icon}
                  {...(match.trail.length === 0 ? {} : { detail: match.trail.join(', ') })}
                  {...(pillar === null ? {} : { pillar })}
                  onSelect={close}
                />
              );
            })}
          </ListGroup>
        )}
      </div>
    </Sheet>
  );
}
