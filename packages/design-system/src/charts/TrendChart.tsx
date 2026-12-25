'use client';

import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { Text } from '../primitives/Text';
import { ChartFrame } from './ChartFrame';
import { axisLabel, dayIndex, dayKeyOf } from './calendar';
import { ACTIVE_POINT, INK, SERIES, inkProps } from './ink';
import {
  X_TICK_BASELINE,
  Y_TICK_GAP,
  bandPath,
  formatTick,
  leftGutter,
  linePath,
  linearScale,
  placePoints,
  plotBox,
  resolveXDomain,
  resolveYDomain,
} from './scales';
import { seriesColorVar, type ChartData, type Series } from './types';
import { useElementWidth } from './useElementWidth';

/**
 * The line chart — §8.9's answer to "how has one metric moved over time?"
 *
 * ## No charting library, and the reasoning is C2
 *
 * §8.9 says "exactly one package imports the charting library", and the
 * invariant it protects is that *features* never import one. Importing none at
 * all satisfies it strictly, and buys the thing C2 actually asks for: a plot
 * layer that is four hundred lines of SVG and integer arithmetic will still
 * build in 2046. Recharts, at the version pinned today, will not — and the
 * migration off it lands exactly when the charts have twenty years of data in
 * them and nobody remembers how the axis logic worked.
 *
 * What the library would have bought is animation, a legend implementation, and
 * a tooltip. The frame already has a legend; the readout below is the tooltip;
 * §8.6 wants restraint in motion anyway.
 *
 * ## Every §8.9 invariant, and where it lives
 *
 * | Invariant | Implementation |
 * |---|---|
 * | (1) truncation is marked | `resolveYDomain().isTruncated` → the badge in `ChartFrame`, and the break glyph below |
 * | (2) interventions are drawn | `annotations` → vertical rules and shaded ranges |
 * | (3) gaps are gaps | `linePath` starts a new subpath at every `null` |
 * | (4) confidence is visible | `bandPath`, plus a dashed stroke for projected points |
 * | (5) colour never encodes valence | every stroke is `--color-data-N`, chosen by the series' fixed slot |
 * | (6) every chart has a table | `ChartFrame` |
 * | (7) readable at 360px | measured width, real pixels, margins budgeted at the narrow case |
 */

export type TrendChartProps = {
  readonly title: string;
  readonly description?: string;
  readonly data: ChartData;
  readonly height?: number;
  /** Rendered under the plot. Use it for `TREND_CAVEAT` (§P5). */
  readonly caveat?: string;
  readonly className?: string;
};

export function TrendChart({
  title,
  description,
  data,
  height = 220,
  caveat,
  className,
}: TrendChartProps): ReactNode {
  return (
    <ChartFrame
      form="trend"
      title={title}
      {...(description === undefined ? {} : { description })}
      data={data}
      height={height}
      {...(className === undefined ? {} : { className })}
    >
      <TrendPlot data={data} height={height} {...(caveat === undefined ? {} : { caveat })} />
    </ChartFrame>
  );
}

/** Points before dots become clutter rather than information. */
const MAX_DOTS = 24;

function TrendPlot({
  data,
  height,
  caveat,
}: {
  readonly data: ChartData;
  readonly height: number;
  readonly caveat?: string;
}): ReactNode {
  const container = useRef<HTMLDivElement>(null);
  const width = useElementWidth(container);
  const [activeDay, setActiveDay] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const yDomain = resolveYDomain(data.series, data.yAxis);
    // The gutter is sized from the labels that will go in it, not guessed —
    // see `scales.ts`. A `10,000` tick is 42.1px in Inter and the old fixed
    // 42px margin put it entirely outside the chart.
    const box = plotBox(width, height, leftGutter(yDomain.ticks, yDomain.step, width));
    const xDomain = resolveXDomain(data.series);
    const x = linearScale(xDomain, box.left, box.left + box.width);
    // Inverted: SVG's y grows downward and the axis does not.
    const y = linearScale(yDomain, box.top + box.height, box.top);

    const days = [
      ...new Set(
        data.series.flatMap((series) =>
          series.points.flatMap((point) => {
            const index = dayIndex(point.at);
            return index === null ? [] : [index];
          }),
        ),
      ),
    ].sort((a, b) => a - b);

    /*
     * Whether anything is actually plotted.
     *
     * An empty chart still draws its axes — §10.6 wants the shape visible
     * before there is data for it — but `resolveYDomain` falls back to a 0–1
     * domain when there is nothing to measure, and labelling that grid
     * `0.00 … 1.00` invents an axis the reader has no reason to distrust. The
     * frame says the chart is empty; the ticks stay unlabelled so they cannot
     * contradict it.
     */
    const hasValues = data.series.some((series) =>
      series.points.some((point) => point.value !== null && Number.isFinite(point.value)),
    );

    return { box, yDomain, xDomain, x, y, days, hasValues };
  }, [data, width, height]);

  const { box, yDomain, xDomain, x, y, days, hasValues } = geometry;

  /*
   * Annotations that fall inside the plotted window, numbered in date order.
   *
   * Filtered *before* numbering so the flag on the plot and the entry in the
   * key below always carry the same number. Numbering the full list and then
   * filtering would leave the chart showing "2" with no "1" anywhere.
   */
  const visibleAnnotations = (data.annotations ?? [])
    .filter((annotation) => {
      const start = dayIndex(annotation.at);
      if (start === null) return false;
      if (annotation.kind === 'range') return true;
      return start >= xDomain.min && start <= xDomain.max;
    })
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  const onPointer = (event: PointerEvent<SVGSVGElement>): void => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const pointerX = event.clientX - bounds.left;

    let nearest: number | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const day of days) {
      const distance = Math.abs(x(day) - pointerX);
      if (distance < best) {
        best = distance;
        nearest = day;
      }
    }
    setActiveDay(nearest);
  };

  /*
   * Keyboard scrubbing: the same crosshair and readout, moved one reading at a
   * time. Without it the readout strip was pointer-only, and a keyboard user
   * had the data table but no way to point at a place on the line.
   */
  const ordered = days; // already sorted ascending, above
  const onKey = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (ordered.length === 0) return;
    const last = ordered.length - 1;
    const current = activeDay === null ? -1 : ordered.indexOf(activeDay);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = current < 0 ? last : Math.min(last, current + 1);
    else if (event.key === 'ArrowLeft') next = current < 0 ? last : Math.max(0, current - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'Escape') {
      setActiveDay(null);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    setActiveDay(ordered[next] ?? null);
  };

  return (
    <div className="nos-plot" ref={container}>
      <svg
        className="nos-plot__svg"
        width={width}
        height={height}
        role="img"
        // The plot is a picture of the table below it. Screen readers get the
        // table (§8.9(6)); duplicating every point here would be worse, not
        // better — a hundred unlabelled numbers in reading order.
        aria-label={`${String(data.series.length)} series. Use the arrow keys to read values; the data table below carries them all.`}
        tabIndex={hasValues ? 0 : undefined}
        onKeyDown={onKey}
        onBlur={() => {
          setActiveDay(null);
        }}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => {
          setActiveDay(null);
        }}
      >
        {/* Tier 1 — the grid. Recessive: the data is the foreground (`ink.ts`). */}
        {yDomain.ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={box.left}
              x2={box.left + box.width}
              y1={y(tick)}
              y2={y(tick)}
              {...inkProps(INK.grid)}
            />
            {hasValues && (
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

        {/* Tier 2 — the axis. One line heavier and one step louder than the
            grid it terminates, so the plot has an edge rather than just
            stopping. */}
        <line
          x1={box.left}
          x2={box.left + box.width}
          y1={box.top + box.height}
          y2={box.top + box.height}
          {...inkProps(INK.axis)}
        />

        {/* x ticks */}
        {hasValues &&
          xDomain.ticks.map((tick) => (
            <text
              key={tick}
              x={x(tick)}
              y={box.top + box.height + X_TICK_BASELINE}
              textAnchor={tick === xDomain.min ? 'start' : tick === xDomain.max ? 'end' : 'middle'}
              className="nos-plot__tick"
            >
              {axisLabel(tick, xDomain.spansYears)}
            </text>
          ))}

        {/*
          §8.9(2). Interventions are drawn, not merely listed: "a mood chart
          without the 'started Escitalopram' marker is actively misleading."
          A range renders as a shaded span, an instant as a rule.
        */}
        {visibleAnnotations.map((annotation, index) => {
          const start = dayIndex(annotation.at) ?? 0;
          const end = annotation.until === undefined ? null : dayIndex(annotation.until);
          const isRange = annotation.kind === 'range' && end !== null;
          const at = Math.min(Math.max(x(start), box.left), box.left + box.width);

          const from = Math.max(x(Math.max(start, xDomain.min)), box.left);
          const to = end === null ? from : Math.min(x(Math.min(end, xDomain.max)), box.left + box.width);

          return (
            <g key={annotation.id}>
              {isRange ? (
                <rect
                  x={from}
                  y={box.top}
                  width={Math.max(0, to - from)}
                  height={box.height}
                  fill="var(--chart-annotation)"
                  opacity={SERIES.rangeOpacity}
                />
              ) : null}

              {/* Tier 3 — a reference mark. Dashed so it never reads as data,
                  and damped in `ink.ts` so it never out-shouts it either. A
                  range gets the same rule at its start, because the shading
                  alone does not say *when* it began. */}
              <line
                x1={at}
                x2={at}
                y1={box.top}
                y2={box.top + box.height}
                {...inkProps(INK.annotation)}
                strokeDasharray="3 3"
              />

              {/*
                A numbered flag rather than the label itself.
                §4.7 requires the marker to *say* what it is — "a mood trend
                without a 'started Escitalopram' marker is a misleading chart" —
                and an unlabelled dashed line says nothing. But at 360px (§8.9(7))
                two labels a fortnight apart overlap into illegibility, so the
                number goes on the plot and the words go in the key below it,
                where they can wrap.

                Ranges are flagged too. They were not, and the key numbers every
                annotation it lists — so a chart with one range and two instants
                showed flags "1" and "3" with no "2" anywhere on it, which is the
                exact failure the filter-before-numbering comment above exists to
                prevent, arriving by the other door.
              */}
              <circle cx={at} cy={box.top + 6} r={7} fill="var(--chart-annotation)" />
              <text
                x={at}
                y={box.top + 6}
                textAnchor="middle"
                dominantBaseline="central"
                className="nos-plot__marker-number"
              >
                {String(index + 1)}
              </text>
            </g>
          );
        })}

        {/* Bands first, so a line is never hidden by its own confidence. */}
        {data.series.map((series) => {
          const path = bandPath(series.points, x, y);
          if (path === '') return null;
          return (
            <path
              key={`band-${series.id}`}
              d={path}
              fill={seriesColorVar(series.slot)}
              opacity={SERIES.bandOpacity}
              stroke="none"
            />
          );
        })}

        {data.series.map((series) => (
          <SeriesLine key={series.id} series={series} x={x} y={y} />
        ))}

        {/* The crosshair. Drawn last, so it is never behind a band. */}
        {activeDay !== null && (
          <line
            x1={x(activeDay)}
            x2={x(activeDay)}
            y1={box.top}
            y2={box.top + box.height}
            {...inkProps(INK.crosshair)}
          />
        )}

        {/*
          The scrubbed point, per series.

          The cheapest refinement in the layer and the one most obviously
          missing: scrubbing moved a crosshair and updated a number strip, and
          nothing on the line itself acknowledged either. On a ninety-day
          series there are no dots at all (`MAX_DOTS`), so the reader was
          asked to trust that the strip described the place the crosshair
          crossed. Now the place is marked.

          §8.6 permits this: it is a response to direct input, not a load
          animation, and nothing here eases or draws itself in — the mark is
          simply present while the pointer is.
        */}
        {activeDay !== null &&
          data.series.map((series) => {
            const point = series.points.find((candidate) => candidate.at === dayKeyOf(activeDay));
            if (point?.value === undefined || point.value === null || !Number.isFinite(point.value))
              return null;
            const colour = seriesColorVar(series.slot);
            return (
              <g key={`active-${series.id}`}>
                <circle
                  cx={x(activeDay)}
                  cy={y(point.value)}
                  r={ACTIVE_POINT.haloRadius}
                  fill={colour}
                  opacity={ACTIVE_POINT.haloOpacity}
                />
                <circle
                  cx={x(activeDay)}
                  cy={y(point.value)}
                  r={ACTIVE_POINT.dotRadius}
                  fill={colour}
                  stroke="var(--color-surface-raised)"
                  strokeWidth={ACTIVE_POINT.ring}
                />
              </g>
            );
          })}

        {/*
          The axis-break glyph (§8.9(1)).
          The badge above the plot is the primary signal — a glyph is what
          everyone misses — but a truncated axis should also *look* truncated at
          the point it is truncated. Tier 2 ink: it is part of the frame, and it
          must not be the faintest thing on a chart whose axis is lying.
        */}
        {yDomain.isTruncated && (
          <path
            d={`M${String(box.left - 4)} ${String(box.top + box.height - 2)} l4 -4 l-4 -4`}
            fill="none"
            {...inkProps(INK.axis)}
          />
        )}
      </svg>

      {/*
        Always rendered, empty when nothing is scrubbed.

        `.nos-plot__readout` reserves its own height precisely so that
        scrubbing does not reflow the page under the finger — but the strip was
        mounted only once a day was active, so the first touch pushed
        everything below the chart down by exactly the height that had been
        reserved to stop that happening.
      */}
      <Readout day={activeDay} series={data.series} unit={data.yAxis.unit} />

      {visibleAnnotations.length > 0 && (
        <ol className="nos-plot__markers">
          {visibleAnnotations.map((annotation, index) => (
            <li key={annotation.id} className="nos-plot__marker">
              <span className="nos-plot__marker-badge" aria-hidden="true">
                {String(index + 1)}
              </span>
              <Text role="caption" tone="secondary" as="span">
                {annotation.label} · {annotation.at}
              </Text>
            </li>
          ))}
        </ol>
      )}

      {caveat !== undefined && (
        <Text role="caption" tone="tertiary" className="nos-plot__caveat">
          {caveat}
        </Text>
      )}
    </div>
  );
}

function SeriesLine({
  series,
  x,
  y,
}: {
  readonly series: Series;
  readonly x: (value: number) => number;
  readonly y: (value: number) => number;
}): ReactNode {
  const colour = seriesColorVar(series.slot);
  const placed = placePoints(series.points, x, y);

  /*
   * Measured and projected points are drawn as separate paths.
   *
   * §8.9(4): "A projection is rendered dashed with an interval." Splitting at
   * the boundary — and repeating the last measured point at the head of the
   * dashed run — makes the two meet without a visible seam, while keeping the
   * dash pattern strictly on the invented half.
   */
  const measured = placed.map((item) => (item?.point.isProjection === true ? null : item));
  const firstProjection = placed.findIndex((item) => item?.point.isProjection === true);
  const projected = placed.map((item, index) =>
    item?.point.isProjection === true || (firstProjection > 0 && index === firstProjection - 1) ? item : null,
  );

  const dots = placed.filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <g>
      <path d={linePath(measured)} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" />
      {firstProjection !== -1 && (
        <path
          d={linePath(projected)}
          fill="none"
          stroke={colour}
          strokeWidth={2}
          strokeDasharray="4 4"
          strokeLinejoin="round"
        />
      )}
      {dots.length <= MAX_DOTS &&
        dots.map((item) => (
          <circle
            key={`${series.id}-${item.point.at}`}
            cx={item.x}
            cy={item.y}
            r={4}
            fill={colour}
            // A 2px ring in the surface colour, so overlapping marks stay
            // countable rather than merging into a blob.
            stroke="var(--color-surface-raised)"
            strokeWidth={2}
          />
        ))}
    </g>
  );
}

/**
 * The value readout for the scrubbed day.
 *
 * A fixed strip rather than a floating tooltip, and that is a mobile decision:
 * a tooltip anchored to the touch point is under the finger that summoned it.
 * The strip sits above the plot, stays put, and is legible while scrubbing.
 */
function Readout({
  day,
  series,
  unit,
}: {
  readonly day: number | null;
  readonly series: readonly Series[];
  readonly unit: string | undefined;
}): ReactNode {
  const dayKey = day === null ? null : dayKeyOf(day);

  return (
    <div className="nos-plot__readout" aria-live="off">
      {day === null ? (
        <span aria-hidden="true">&nbsp;</span>
      ) : (
        <>
          <Text role="caption" tone="secondary" as="span">
            {axisLabel(day, true)}
          </Text>
          {series.map((one) => {
            const point = one.points.find((candidate) => candidate.at === dayKey);
            return (
              <span key={one.id} className="nos-plot__readout-item">
                <span
                  className="nos-chart__swatch"
                  style={{ background: seriesColorVar(one.slot) }}
                  aria-hidden="true"
                />
                <Text role="caption" as="span">
                  {/* An em dash for a gap, never a zero (§8.9(3)). */}
                  {point?.value ?? '—'}
                  {point?.value !== null && point?.value !== undefined
                    ? ` ${one.unit ?? unit ?? ''}`
                    : ''}
                </Text>
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}
