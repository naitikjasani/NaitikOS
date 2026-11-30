/**
 * How the interface addresses the person signed in.
 *
 * The part of the day is read in their own time zone, not the server's: a
 * server in Singapore greeting someone in Mumbai at 23:00 with "Good morning"
 * would be worse than no greeting.
 */

import { systemClock } from '@naitikos/core';

export type PartOfDay = 'Good morning' | 'Good afternoon' | 'Good evening';

export function partOfDay(timezone: string, at: Date = systemClock.now()): PartOfDay {
  let hour: number;
  try {
    hour = Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone }).format(at),
    );
  } catch {
    // An unknown zone name falls back to UTC rather than failing the page.
    hour = at.getUTCHours();
  }
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** "Good evening, Dhruvi", or the fallback when no name is known. */
export function greetingTitle(
  profile: { readonly name: string; readonly timezone: string } | null,
  fallback: string,
  at: Date = systemClock.now(),
): string {
  return profile === null ? fallback : `${partOfDay(profile.timezone, at)}, ${profile.name}`;
}
