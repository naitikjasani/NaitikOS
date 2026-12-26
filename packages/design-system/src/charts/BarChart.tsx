'use client';

import { useMemo, type ReactNode } from 'react';

import { Text } from '../primitives/Text';
import { ChartFrame } from './ChartFrame';
import type { ChartData } from './types';

/**
 * Bars — §8.9's answer to "how much of something, per period?"
 *
 * Used for volume by muscle group, which is a *categorical* bar rather than a
 * time bar: the x axis is a list of muscles, not a range of days. That is why
 * this component takes categories explicitly instead of reusing the day-keyed
 * series shape — a chart whose x axis pretends to be time when it is not is the
 * quiet start of a chart that gets read as a trend.
 *
 * ## Two rules from §8.9 that bars specifically
 *
 * **Bars start at zero. Always.** A truncated bar chart is a different and
 * worse lie than a truncated line chart, because a bar's *length* is the
 * encoding — halving the axis doubles the apparent difference. `zeroBaseline`
 * is therefore not honoured as `false` here; the axis is forced to zero and the
 * frame's truncation badge never fires.
 *
 * **Never a pie.** §8.9's selection table says composition is a stacked bar,
 * and there is no pie in this package to reach for.
 */

export type BarDatum = {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  /** Fixed per entity, so a filter cannot repaint the survivors. */
  readonly slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** The printed value, when the caller owns its format: `₹24,000`. */
  readonly display?: string;
  /** A quiet note beside the label — "12 sets", "3 sessions". */
  readonly detail?: string;
};

export type BarChartProps = {
  readonly title: string;
  readonly description?: string;
  readonly data: readonly BarDatum[];
  readonly unit?: string;
  readonly className?: string;
};

export function BarChart({
  title,
  description,
  data,
  unit,
  className,
}: BarChartProps): ReactNode {
  /*
   * The frame wants a `ChartData`, and it is what powers the mandatory table
   * (§8.9(6)). Each category becomes a one-point series so the table reads as
   * one row per category with its value — which is exactly the table a reader
   * wants for a bar chart.
   */
  const asChartData: ChartData = useMemo(
    () => ({
      series: data.slice(0, 8).map((datum) => ({
        id: datum.id,
        label: datum.label,
        slot: datum.slot,
        ...(unit === undefined ? {} : { unit }),
        points: [{ at: 'total', value: datum.value }],
      })),
      yAxis: { zeroBaseline: true, ...(unit === undefined ? {} : { unit }) },
    }),
    [data, unit],
  );

  return (
    <ChartFrame
      form="bar"
      title={title}
      {...(description === undefined ? {} : { description })}
      data={asChartData}
      {...(className === undefined ? {} : { className })}
    >
      <BarRows data={data} unit={unit} />
    </ChartFrame>
  );
}

/**
 * One row per category: its name and value on a line, its bar beneath.
 *
 * Horizontal, because twelve muscle groups as vertical bars at 360px would give
 * each label 28 pixels. Every row prints its own value, so there is no axis to
 * read across to, and nothing to clip at the edge. One colour throughout: the
 * names already say which bar is which.
 */
function BarRows({
  data,
  unit,
}: {
  readonly data: readonly BarDatum[];
  readonly unit: string | undefined;
}): ReactNode {
  // Lengths run from zero to the largest value, always (see the header).
  const max = data.reduce((largest, datum) => Math.max(largest, datum.value), 0);

  return (
    <ul className="nos-bars" role="list">
      {data.map((datum) => {
        const ratio = max === 0 ? 0 : Math.max(0, datum.value) / max;
        return (
          <li key={datum.id} className="nos-bars__row">
            <div className="nos-bars__labels">
              <Text role="body-sm" as="span">
                {datum.label}
                {datum.detail !== undefined && (
                  <Text role="caption" tone="secondary" as="span" className="nos-bars__detail">
                    {datum.detail}
                  </Text>
                )}
              </Text>
              <Text role="body-sm" as="span" className="nos-bars__value">
                {datum.display ??
                  `${datum.value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}${unit === undefined ? '' : ` ${unit}`}`}
              </Text>
            </div>
            <div className="nos-bars__track" aria-hidden="true">
              <div className="nos-bars__fill" style={{ inlineSize: `${String(ratio * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
