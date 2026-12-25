/**
 * Which section theme a route wears (ADR-0022).
 *
 * One table, read by the shell (to stamp `data-pillar` on <main>) and by the
 * navigation (to colour each pillar's marker), so a page and its link can never
 * disagree about which section they belong to. Routes not listed — Today,
 * Timeline, Ask, Insights, Library, Settings — keep the brand indigo.
 */

import type { Pillar } from '@naitikos/design-system/tokens';

/** Longest prefix wins, so `/body/gym/log` is Gym rather than Body. */
const PILLAR_ROUTES: readonly (readonly [prefix: string, pillar: Pillar])[] = [
  ['/body/gym', 'gym'],
  ['/library/exercises', 'gym'],
  ['/body/nutrition', 'nutrition'],
  ['/library/foods', 'nutrition'],
  ['/body/sleep', 'sleep'],
  ['/body', 'body'],
  ['/mind', 'mind'],
  ['/life', 'life'],
  ['/work', 'work'],
  ['/money', 'money'],
];

function isUnder(prefix: string, pathname: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** The section theme for a pathname, or `null` for the brand theme. */
export function pillarForPath(pathname: string): Pillar | null {
  let best: readonly [string, Pillar] | null = null;
  for (const route of PILLAR_ROUTES) {
    if (isUnder(route[0], pathname) && (best === null || route[0].length > best[0].length)) {
      best = route;
    }
  }
  return best === null ? null : best[1];
}
