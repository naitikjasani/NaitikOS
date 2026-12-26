'use client';

import { useMemo, useRef, type ReactNode } from 'react';

import { ChartFrame } from './ChartFrame';
import { axisLabel, dayIndex } from './calendar';
import { INK, inkProps } from './ink';
import { Readout } from './Readout';
import {
  X_TICK_BASELINE,
  Y_TICK_GAP,
  formatTick,
  leftGutter,
  linearScale,
  plotBox,
  resolveXDomain,
  resolveYDomain,
  xTickBudget,
} from './scales';
import type { ChartData, SeriesPoint } from './types';
import { useDayScrub } from './useDayScrub';
import { useElementWidth } from './useElementWidth';

/**
 * One column per day: an amount that starts again each morning, such as hours
 * slept or protein eaten. A line would join totals that have nothing between
 * them.
 *
 * Columns always start at zero, because their length is the reading. A day with
 * no record has no column, which is not the same as a column of zero height.
 */
export type ColumnChartProps = {
  readonly title: string;
  readonly description?: string;
  /** Name of the thing measured, for the data table. */
  readonly label: string;
  /** One entry per day, `value: null` for a day with no record. */
  readonly points: readonly SeriesPoint[];
  readonly unit?: string;
  readonly height?: number;
  readonly className?: string;
};

/** Wider than this and a week of columns turns into slabs. */
const MAX_COLUMN = 24;
const COLUMN_GAP = 2;
const COLUMN_RADIUS = 4;

export function ColumnChart({
  title,
  description,
  label,
  points,
  unit,
  height = 200,
  className,
}: ColumnChartProps): ReactNode {
  const data: ChartData = useMemo(
    () => ({
      series: [{ id: 'columns', label, slot: 1, points, ...(unit === undefined ? {} : { unit }) }],
      yAxis: { zeroBaseline: true, ...(unit === undefined ? {} : { unit }) },
    }),
    [label, points, unit],
  );

  return (
    <ChartFrame
      form="bar"
      title={title}
      {...(description === undefined ? {} : { description })}
      data={data}
      height={height}
      {...(className === undefined ? {} : { className })}
    >
      <ColumnPlot data={data} height={height} />
    </ChartFrame>
  );
}

function ColumnPlot({
  data,
  height,
}: {
  readonly data: ChartData;
  readonly height: number;
}): ReactNode {
  const container = useRef<HTMLDivElement>(null);
  const width = useElementWidth(container);

  const geometry = useMemo(() => {
    const yDomain = resolveYDomain(data.series, data.yAxis, 3);
    const box = plotBox(width, height, leftGutter(yDomain.ticks, yDomain.step, width));
    const { spansYears } = resolveXDomain(data.series);
    const xDomain = resolveXDomain(data.series, xTickBudget(box.width, spansYears));
    // Half a slot at each end, so the first and last columns are whole.
    const slot = box.width / (xDomain.max - xDomain.min + 1);
    const x = linearScale(xDomain, box.left + slot / 2, box.left + box.width - slot / 2);
    const y = linearScale(yDomain, box.top + box.height, box.top);
    const columns = (data.series[0]?.points ?? []).flatMap((point) => {
      const day = dayIndex(point.at);
      return day === null || point.value === null || !Number.isFinite(point.value)
        ? []
        : [{ day, value: point.value }];
    });
    return { box, xDomain, yDomain, slot, x, y, columns };
  }, [data, width, height]);

  const { box, xDomain, yDomain, slot, x, y, columns } = geometry;
  const { activeDay, handlers } = useDayScrub(
    columns.map((column) => column.day),
    x,
  );
  const columnWidth = Math.max(1, Math.min(MAX_COLUMN, slot - COLUMN_GAP));
  const floor = box.top + box.height;

  return (
    <div className="nos-plot" ref={container}>
      <Readout day={activeDay} series={data.series} unit={data.yAxis.unit} />
      <svg
        className="nos-plot__svg"
        width={width}
        height={height}
        role="img"
        aria-label={`${data.series[0]?.label ?? 'Daily totals'}, one column per day. Use the arrow keys to read values; the data table carries them all.`}
        tabIndex={columns.length > 0 ? 0 : undefined}
        {...handlers}
      >
        {yDomain.ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={box.left}
              x2={box.left + box.width}
              y1={y(tick)}
              y2={y(tick)}
              {...inkProps(tick === 0 ? INK.axis : INK.grid)}
            />
            {columns.length > 0 && (
              <text
                x={box.left - Y_TICK_GAP}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="nos-plot__tick"
              >
                {formatTick(tick, yDomain.step)}
              </text>
            )}
          </g>
        ))}

        {columns.map(({ day, value }) => {
          const top = y(Math.max(0, value));
          const left = x(day) - columnWidth / 2;
          const radius = Math.min(COLUMN_RADIUS, columnWidth / 2, floor - top);
          return (
            <path
              key={day}
              // Rounded at the data end only; the foot stays square on zero.
              d={`M${left.toFixed(2)} ${floor.toFixed(2)} V${(top + radius).toFixed(2)} q0 ${(-radius).toFixed(2)} ${radius.toFixed(2)} ${(-radius).toFixed(2)} h${(columnWidth - 2 * radius).toFixed(2)} q${radius.toFixed(2)} 0 ${radius.toFixed(2)} ${radius.toFixed(2)} V${floor.toFixed(2)} Z`}
              fill="var(--color-pillar)"
              opacity={activeDay === null || activeDay === day ? 1 : 0.35}
            />
          );
        })}

        {columns.length > 0 &&
          xDomain.ticks.map((tick) => (
            <text
              key={tick}
              x={
                tick === xDomain.min ? box.left : tick === xDomain.max ? box.left + box.width : x(tick)
              }
              y={floor + X_TICK_BASELINE}
              textAnchor={tick === xDomain.min ? 'start' : tick === xDomain.max ? 'end' : 'middle'}
              className="nos-plot__tick"
            >
              {axisLabel(tick, xDomain.spansYears)}
            </text>
          ))}
      </svg>
    </div>
  );
}
