/**
 * Display form of an exact decimal string.
 *
 * The API returns quantities at their stored precision — `74.300000` — because
 * the zeros record how precisely a value was known (see `FormatOptions.trim` in
 * `@naitikos/core`). A screen reads `74.3`. This is the one place that turns
 * the first into the second, so no screen ever prints six decimal places.
 */

import { formatDecimal, parseDecimal } from '@naitikos/core';

/** `"74.300000"` → `"74.3"`. Text that is not a decimal is returned unchanged. */
export function displayDecimal(text: string): string {
  const parsed = parseDecimal(text);
  return parsed === null ? text : formatDecimal(parsed, { trim: true });
}
