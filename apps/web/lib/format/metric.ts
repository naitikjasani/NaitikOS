/**
 * A metric's name for a screen: `body.weight` → `Bodyweight`.
 *
 * Read from the definitions the registry is seeded from, so a page that only
 * holds a key needs no query to say what it means. An unknown key is shown as
 * it is, which is ugly and visible rather than wrong.
 */

import { HEALTH_METRICS, MVP_METRICS, NUTRITION_METRICS, WEARABLE_METRIC_DEFINITIONS } from '@naitikos/core';

const NAMES: ReadonlyMap<string, string> = new Map(
  [...MVP_METRICS, ...HEALTH_METRICS, ...NUTRITION_METRICS, ...WEARABLE_METRIC_DEFINITIONS].map((definition) => [
    definition.key,
    definition.displayName,
  ]),
);

export function metricName(key: string): string {
  return NAMES.get(key) ?? key;
}
