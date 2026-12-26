import type { ReactNode } from 'react';

import { Text } from '../primitives/Text';
import { axisLabel, dayIndex, dayKeyOf } from './calendar';
import { seriesInk, type Series } from './types';

/** The most recent day with a measured (not projected) reading. */
function latestDay(series: readonly Series[]): number | null {
  let latest: number | null = null;
  for (const one of series) {
    for (const point of one.points) {
      if (point.value === null || !Number.isFinite(point.value) || point.isProjection === true) continue;
      const day = dayIndex(point.at);
      if (day !== null && (latest === null || day > latest)) latest = day;
    }
  }
  return latest;
}

/**
 * The value strip above a plot.
 *
 * A fixed strip rather than a floating tooltip, and that is a mobile decision:
 * a tooltip anchored to the touch point is under the finger that summoned it.
 * At rest it shows the latest reading, so the space it reserves is never blank
 * and scrubbing never moves the page.
 */
export function Readout({
  day,
  series,
  unit,
}: {
  readonly day: number | null;
  readonly series: readonly Series[];
  readonly unit: string | undefined;
}): ReactNode {
  const shown = day ?? latestDay(series);
  if (shown === null) return null;
  const dayKey = dayKeyOf(shown);

  return (
    <div className="nos-plot__readout" aria-live="off">
      {series.map((one) => {
        const point = one.points.find((candidate) => candidate.at === dayKey);
        const value = point?.value ?? null;
        return (
          <span key={one.id} className="nos-plot__readout-item">
            {series.length > 1 && (
              <span
                className="nos-chart__swatch"
                style={{ background: seriesInk(one, series.length) }}
                aria-hidden="true"
              />
            )}
            <Text role="title-3" as="span" className="nos-plot__readout-value">
              {/* A dash for a gap, never a zero (§8.9(3)). */}
              {value === null ? '—' : value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}
            </Text>
            {value !== null && (one.unit ?? unit) !== undefined && (
              <Text role="caption" tone="secondary" as="span">
                {one.unit ?? unit}
              </Text>
            )}
          </span>
        );
      })}
      <Text role="caption" tone="secondary" as="span">
        {day === null ? `Latest, ${axisLabel(shown)}` : axisLabel(shown, true)}
      </Text>
    </div>
  );
}
