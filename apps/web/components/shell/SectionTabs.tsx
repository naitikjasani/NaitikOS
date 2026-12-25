'use client';

/**
 * The pages of a sub-area as a row of tabs (see `sectionTabs`).
 *
 * Links, not ARIA tabs: each one is a separate page with its own URL, so the
 * row is navigation and `aria-current="page"` marks where you are.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@naitikos/design-system';

import { sectionTabs } from './navigation-tree';

export function SectionTabs(): ReactNode {
  const pathname = usePathname();
  const section = sectionTabs(pathname);
  if (section === null) return null;

  // The deepest tab containing the route is current, so a detail page such as
  // an exercise lights "Exercises" and the sub-area's own page lights "Overview".
  const current = section.tabs
    .filter((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    .reduce<string | null>((best, tab) => (best === null || tab.href.length > best.length ? tab.href : best), null);

  return (
    <nav className="section-tabs" aria-label={`${section.label} pages`}>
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
