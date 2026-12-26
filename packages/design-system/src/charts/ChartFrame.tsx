'use client';

import { useId, useState, type ReactNode } from 'react';

import { cn } from '../lib/cn';
import { Icon } from '../icons/Icon';
import { IconButton } from '../components/Button';
import { Badge } from '../components/Display';
import { Text } from '../primitives/Text';
import { Inline, Stack } from '../primitives/Layout';
import { axisLabel, dayIndex } from './calendar';
import { formatTick, resolveYDomain } from './scales';
import {
  seriesColorVar,
  validateChartData,
  type ChartData,
  type ChartForm,
} from './types';

/**
 * The frame every chart renders inside.
 *
 * §8.9: "Exactly one package imports the charting library. Features import
 * `<TrendChart>`, `<DistributionChart>`, `<AdherenceGrid>`,
 * `<ComparisonChart>` — never Recharts."
 *
 * **No charting library is imported, and that is deliberate.** Three plots now
 * exist — `TrendChart`, `BarChart`, `AdherenceGrid` — and all three are plain
 * SVG and integer arithmetic, which is what C2 asks for and what a pinned
 * charting library cannot promise. The frame is the part that is the same
 * whichever plot slots into `children`: the legend, the mandatory data table,
 * and the invariant checks.
 *
 * ## What the frame guarantees on behalf of every chart
 *
 * | Guarantee | §8.9 |
 * |---|---|
 * | A data table toggle is always present | (6) "Every chart has a table." |
 * | The legend is text, never colour alone | (5), §8.13 |
 * | A truncated y-axis is visibly marked | (1) |
 * | An empty chart says it is empty, and still shows its shape | §10.6, §8.8 |
 * | Interventions are listed as annotations | (2) |
 * | Readable at 360px | (7) |
 */

export type ChartFrameProps = {
  readonly form: ChartForm;
  /** The question this chart answers. §8.9 prescribes form by question. */
  readonly title: string;
  readonly description?: string;
  readonly data: ChartData;
  /** The plot. Absent when a form has no plot built for it yet. */
  readonly children?: ReactNode;
  /**
   * Floor for the plot area, in pixels. **Omit it for an intrinsically sized
   * plot.**
   *
   * This used to default to 240 and be applied as a fixed `height`, and both
   * halves of that were wrong. `AdherenceGrid` passes no height at all — a
   * calendar's height is seven rows of square cells, a number only the grid
   * knows — so a 52-week heatmap was clamped into 240px and its later rows
   * were painted straight over the content beneath it. In the other direction
   * `TrendChart`'s 220 was the *SVG's* height, while the readout strip, the
   * annotation key and the caveat all render inside the same box; they
   * overflowed it and overlapped the frame's own annotation list.
   *
   * A minimum solves both. A plot that knows its height gets it honoured as a
   * floor and grows past it when its own furniture needs the room; a plot that
   * does not pass one is simply left alone.
   */
  readonly height?: number;
  readonly className?: string;
};

export function ChartFrame({
  form,
  title,
  description,
  data,
  children,
  height,
  className,
}: ChartFrameProps): ReactNode {
  const titleId = useId();
  const tableId = useId();
  const [showTable, setShowTable] = useState(false);

  const problems = validateChartData(form, data);

  /*
   * Empty means "nothing to plot", not "no series".
   *
   * A series of ninety nulls is a configured chart with no observations in it,
   * and it draws exactly the same blank grid as no series at all. Counting
   * finite values is the only test that catches both.
   */
  const isEmpty = !data.series.some((series) =>
    series.points.some((point) => point.value !== null && Number.isFinite(point.value)),
  );

  // From the domain the plot actually draws, not from the caller's config: an
  // axis fitted to the data has no configured minimum to print.
  const yDomain = resolveYDomain(data.series, data.yAxis);
  const isTruncated = !isEmpty && !data.yAxis.zeroBaseline && yDomain.isTruncated;

  /*
   * §8.9(5)/§8.13 want the legend because colour must never be the only
   * identifier — but a bar chart writes every category's name beside its own
   * bar, so the legend restates the whole chart in a second, worse order. The
   * rule is satisfied by the direct labels; the legend is just noise.
   */
  const showLegend = data.series.length > 1 && form !== 'bar';

  // Applied as a floor in both branches, so the empty state centres inside the
  // same box the plot would have occupied instead of collapsing to its text.
  const plotFloor = height === undefined ? undefined : `${String(height)}px`;

  return (
    <figure
      className={cn('nos-chart', className)}
      // A figure with an accessible name, so a screen reader can navigate to
      // "Bodyweight over 90 days" rather than "graphic".
      aria-labelledby={titleId}
      role="group"
    >
      <div className="nos-chart__header">
        <Stack gap="1">
          <Text role="title-3" as="h3" id={titleId}>
            {title}
          </Text>
          {description !== undefined && (
            <Text role="body-sm" tone="secondary">
              {description}
            </Text>
          )}
        </Stack>

        <IconButton
          icon={showTable ? 'data.chart' : 'data.table'}
          label={showTable ? 'Show chart' : 'Show data table'}
          size="sm"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => {
            setShowTable((current) => !current);
          }}
        />
      </div>

      {/*
        The truncation notice.
        §8.9(1): "An unlabelled truncated axis is a lie told in a health
        application." Rendered as text rather than a subtle axis glyph, because
        the glyph is what everyone misses.
      */}
      {isTruncated && (
        <Inline gap="1">
          <Badge tone="neutral" icon="status.info">
            {`Axis starts at ${formatTick(yDomain.min, yDomain.step)}${data.yAxis.unit === undefined ? '' : ` ${data.yAxis.unit}`}, not zero`}
          </Badge>
        </Inline>
      )}

      {/*
        The empty state, as a badge rather than a replacement for the chart.

        §10.6's honesty rule cuts both ways: "not enough data yet" has to be
        said, and it has to be said *without* pretending the chart does not
        exist. Swapping the plot for a paragraph teaches nothing about what
        will appear here; drawing the axes and saying they are empty teaches
        the shape and the absence at once. It sits above the plot, beside the
        truncation badge, because a reader should know the grid is empty
        before they start looking for a line in it.
      */}
      {isEmpty && children !== undefined && (
        <Inline gap="1">
          <Badge tone="neutral" icon="status.info">
            Nothing recorded yet — the axes show the shape this chart will take
          </Badge>
        </Inline>
      )}

      {/* Legend. Present whenever there are two or more series, and it carries
          the label as text — colour is never the only identifier (§8.13). */}
      {showLegend && (
        <ul className="nos-chart__legend" role="list">
          {data.series.map((series) => (
            <li key={series.id} className="nos-chart__legend-item">
              <span
                className="nos-chart__swatch"
                style={{ background: seriesColorVar(series.slot) }}
                aria-hidden="true"
              />
              <Text role="caption" tone="secondary" as="span">
                {series.label}
              </Text>
            </li>
          ))}
        </ul>
      )}

      {showTable ? (
        <ChartDataTable id={tableId} data={data} byCategory={form === 'bar' && !isDated(data)} />
      ) : (
        <div
          className="nos-chart__plot"
          style={plotFloor === undefined ? undefined : { minHeight: plotFloor }}
        >
          {children ?? (
            /*
              No plot for this form.

              This used to read "The plot layer arrives in V2", which stopped
              being true the day `TrendChart` landed — and a false placeholder
              is worse than none, because it tells a reader to stop waiting for
              something that is already here. What is actually true is narrower:
              three of §8.9's six prescribed forms are drawn, and this frame was
              handed one of the other three. `minHeight: inherit` so the state
              fills the box the plot would have had rather than collapsing.
            */
            <div className="nos-chart__placeholder" style={{ minHeight: 'inherit' }}>
              <Icon name="data.chart" label={null} size="lg" />
              <Text role="caption" tone="tertiary" align="center">
                No {form.replace('-', ' ')} plot is drawn yet. The data table below holds every
                value.
              </Text>
            </div>
          )}
        </div>
      )}

      {/* Annotations listed in text, not only drawn.
          §8.9(2) requires the markers; listing them also makes them available
          to a screen reader, which cannot see a vertical line. */}
      {/* A drawn trend carries its own numbered key, so listing them again
          underneath would say everything twice. */}
      {(form !== 'trend' || showTable) && data.annotations !== undefined && data.annotations.length > 0 && (
        <Stack gap="1">
          <Text role="caption" tone="tertiary">
            Interventions shown
          </Text>
          <ul className="nos-chart__annotations" role="list">
            {data.annotations.map((annotation) => (
              <li key={annotation.id}>
                <Text role="caption" tone="secondary" as="span">
                  {annotation.label}
                </Text>
              </li>
            ))}
          </ul>
        </Stack>
      )}

      {/*
        Invariant violations, surfaced in development rather than thrown.
        A chart that refuses to render teaches nothing; a chart with its own
        complaint underneath teaches the rule.
      */}
      {problems.length > 0 && process.env['NODE_ENV'] !== 'production' && (
        <ul className="nos-chart__problems" role="list">
          {problems.map((problem) => (
            <li key={problem}>
              <Text role="caption" tone="critical" as="span">
                §8.9: {problem}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

/**
 * The data table behind every chart.
 *
 * §8.9(6) gives three reasons and the third is the one people forget: "This
 * serves screen-reader users, satisfies 'what exactly was that number,' and —
 * usefully — **forces the data to be correct before the visual is trusted.**"
 *
 * A gap renders as an em dash, never as 0 — consistent with §8.9(3).
 */
function ChartDataTable({
  id,
  data,
  byCategory,
}: {
  readonly id: string;
  readonly data: ChartData;
  /** A categorical bar chart: one row per category, not one column. */
  readonly byCategory: boolean;
}): ReactNode {
  if (byCategory) {
    return (
      <div className="nos-chart__table-wrap" id={id}>
        <table className="nos-table">
          <caption className="nos-visually-hidden">Underlying values</caption>
          <tbody>
            {data.series.map((series) => (
              <tr key={series.id}>
                <th scope="row">{series.label}</th>
                <td className="nos-table__num">
                  {series.points[0]?.value ?? '—'}
                  {series.unit === undefined ? '' : ` ${series.unit}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Union of every timestamp across series, so a point missing from one series
  // still gets a row and reads as a gap rather than vanishing.
  const timestamps = [...new Set(data.series.flatMap((s) => s.points.map((p) => p.at)))].sort();

  return (
    <div className="nos-chart__table-wrap" id={id}>
      <table className="nos-table">
        <caption className="nos-visually-hidden">Underlying values</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            {data.series.map((series) => (
              <th key={series.id} scope="col" className="nos-table__num">
                {series.label}
                {series.unit !== undefined && ` (${series.unit})`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {timestamps.map((at) => (
            <tr key={at}>
              <th scope="row">{dayLabel(at)}</th>
              {data.series.map((series) => {
                const point = series.points.find((p) => p.at === at);
                return (
                  <td key={series.id} className="nos-table__num">
                    {point?.value ?? '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** `25 Dec 26` for a day key; anything else is printed as it came. */
function dayLabel(at: string): string {
  const index = dayIndex(at);
  return index === null ? at : axisLabel(index, true);
}

/** Whether the points are days rather than one total per category. */
function isDated(data: ChartData): boolean {
  return data.series.some((series) => series.points.some((point) => dayIndex(point.at) !== null));
}
