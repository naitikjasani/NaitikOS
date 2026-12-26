'use client';

/**
 * The pages of a sub-area as a row of tabs (see `sectionTabs`).
 *
 * Links, not ARIA tabs: each one is a separate page with its own URL, so the
 * row is navigation and `aria-current="page"` marks where you are.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@naitikos/design-system';

import { sectionTabs } from './navigation-tree';

export function SectionTabs(): ReactNode {
  const pathname = usePathname();
  const section = sectionTabs(pathname);
  const listRef = useRef<HTMLElement>(null);

  // The current tab can start off the edge of a phone. Set directly on the
  // strip: `scrollIntoView` would also move the page.
  useEffect(() => {
    const strip = listRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (strip === null || tab === null || tab === undefined) return;
    strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  if (section === null) return null;

  // The deepest tab containing the route is current, so a detail page such as
  // an exercise lights "Exercises" and the sub-area's own page lights "Overview".
  const current = section.tabs
    .filter((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    .reduce<string | null>((best, tab) => (best === null || tab.href.length > best.length ? tab.href : best), null);

  return (
    <nav ref={listRef} className="section-tabs" aria-label={`${section.label} pages`}>
      <ul className="section-tabs__list">
        {section.tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              className={cn('section-tabs__tab', tab.href === current && 'is-active')}
              aria-current={tab.href === current ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
