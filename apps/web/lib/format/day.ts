import { axisLabel, dayIndex, dayKeyOf } from '@naitikos/design-system';
import { systemClock } from '@naitikos/core';

/**
 * A day key as a person writes it: `25 Dec`, or `25 Dec 2025` in another year.
 *
 * For reading only. Inputs, URLs, queries and exports keep the key itself, and
 * anything that is not a day key comes back unchanged.
 */
export function displayDay(dayKey: string, now: number = systemClock.nowMillis()): string {
  const index = dayIndex(dayKey);
  if (index === null) return dayKey;
  const year = dayKey.slice(0, -6);
  const thisYear = dayKeyOf(Math.floor(now / 86_400_000)).slice(0, -6);
  return year === thisYear ? axisLabel(index) : `${axisLabel(index)} ${year}`;
}
