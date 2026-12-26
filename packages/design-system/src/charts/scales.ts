/**
 * Scales, ticks and path geometry — the arithmetic behind every plot.
 *
 * Separated from the components so it can be tested without a DOM, which is
 * what makes §8.9's invariants checkable rather than merely intended. The
 * riskiest one lives here:
 *
 *   §8.9(1) "A weight chart from 74–76 kg is legitimate and useful, and it is
 *   also visually dramatic. The axis break is explicitly marked. **An
 *   unlabelled truncated axis is a lie told in a health application.**"
 *
 * {@link resolveYDomain} is where that is decided, and it cannot truncate
 * without saying so: the returned domain carries `isTruncated`, and every
 * renderer draws the break from that flag rather than from a prop somebody
 * might forget to pass.
 */

import { dayIndex, dayKeyOf } from './calendar';
import type { AxisConfig, Series, SeriesPoint } from './types';

export type Extent = { readonly min: number; readonly max: number };

/** The plot area, once margins are removed. */
export type PlotBox = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/**
 * Margins, in pixels, at the smallest supported width.
 *
 * §8.9(7): "Charts are readable at 360px wide. Mobile is not a degraded case;
 * it is the common case." Every pixel here is taken from the plot, so `left`
 * is only the *floor* — {@link leftGutter} widens it when the tick labels
 * genuinely need more, and no further.
 */
export const PLOT_MARGIN = Object.freeze({ left: 42, right: 10, top: 10, bottom: 22 });

export function plotBox(width: number, height: number, left: number = PLOT_MARGIN.left): PlotBox {
  return {
    left,
    top: PLOT_MARGIN.top,
    width: Math.max(1, width - left - PLOT_MARGIN.right),
    height: Math.max(1, height - PLOT_MARGIN.top - PLOT_MARGIN.bottom),
  };
}

/* -------------------------------------------------------------------------
 * Type metrics
 *
 * The axis offsets used to be hand-picked numbers — `box.left - 6`,
 * `box.height + 14` — chosen against the *system fallback* face, because the
 * application shipped no font files and every stack fell through. Inter now
 * actually loads, and Inter's caption cut is wider than San Francisco's: the
 * 42px gutter that comfortably held `1,250` in the fallback holds it with
 * 7.6px to spare in Inter and **overflows entirely on `10,000`**, which a
 * volume axis produces routinely.
 *
 * So the offsets are derived rather than guessed. The constants below are
 * measured, not estimated — `getComputedTextLength()` on `.nos-plot__tick`
 * with Inter Variable at the caption size (12px, tabular figures):
 *
 *   "77.5" 26.6px · "1,250" 34.4px · "10,000" 42.1px
 *
 * which is a straight line: 7.8px per character, less 4.5px of trailing
 * spacing that the last glyph does not render. Tabular figures are what makes
 * a per-character constant honest here — every digit, comma and point in a
 * tick label advances by the same amount by definition.
 * ---------------------------------------------------------------------- */

const TICK_CHAR_ADVANCE = 7.8;
const TICK_TRAILING = 4.5;

/** Width of a tick label in the caption face. Digits only — see above. */
export function tickTextWidth(text: string): number {
  return Math.max(0, text.length * TICK_CHAR_ADVANCE - TICK_TRAILING);
}

/** Air between a y tick label and the plot's left edge. */
export const Y_TICK_GAP = 8;

/**
 * Baseline for an x tick label, below the plot floor.
 *
 * Inter at 12px has a 12px ascent and a 3px descent above and below the
 * baseline (measured `getBBox()`: y = −12, height = 15). At 16 the glyphs
 * occupy +4 to +19 inside a 22px bottom margin — four pixels of air above,
 * three below. At the old 14 the cap tops sat two pixels under the axis and
 * read as touching it.
 */
export const X_TICK_BASELINE = 16;

/**
 * How much left gutter this axis's own labels need.
 *
 * Clamped at both ends: never narrower than {@link PLOT_MARGIN}`.left`, and
 * never wider than a third of the chart, because at 360px a six-figure axis
 * would otherwise eat the plot it is labelling. A label that does not fit the
 * clamp overhangs slightly rather than shrinking the plot to nothing — the
 * chart stays readable, which is what §8.9(7) is protecting.
 */
export function leftGutter(ticks: readonly number[], step: number, width: number): number {
  let widest = 0;
  for (const tick of ticks) {
    const measured = tickTextWidth(formatTick(tick, step));
    if (measured > widest) widest = measured;
  }
  const wanted = Math.ceil(widest + Y_TICK_GAP);
  return Math.min(Math.max(PLOT_MARGIN.left, wanted), Math.max(PLOT_MARGIN.left, width / 3));
}

/* -------------------------------------------------------------------------
 * Extents
 * ---------------------------------------------------------------------- */

/**
 * The numeric range the data actually occupies.
 *
 * Includes band bounds, because a confidence band drawn outside the axis is a
 * band the reader will believe is narrower than it is.
 */
export function dataExtent(series: readonly Series[]): Extent | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (const one of series) {
    for (const point of one.points) {
      for (const value of [point.value, point.lower, point.upper]) {
        if (value === null || value === undefined || !Number.isFinite(value)) continue;
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
  }

  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
}

export type YDomain = Extent & {
  /** True when the axis does not start at zero. The renderer must mark it. */
  readonly isTruncated: boolean;
  readonly ticks: readonly number[];
  readonly step: number;
};

/** The widest whole-number scale that is labelled one step at a time. */
const SHORT_SCALE_SPAN = 6;

/**
 * The y domain, its ticks, and whether it lies about starting at zero.
 *
 * `zeroBaseline: true` extends the domain to include zero. `false` fits the
 * data and sets `isTruncated`, which is the only way to get a truncated axis
 * out of this function — there is deliberately no third option that truncates
 * quietly.
 */
export function resolveYDomain(series: readonly Series[], axis: AxisConfig, tickCount = 4): YDomain {
  const extent = dataExtent(series) ?? { min: 0, max: 1 };

  // A reading past a given bound still has to be drawn, so the data wins.
  let min = Math.min(axis.min ?? extent.min, extent.min);
  let max = Math.max(axis.max ?? extent.max, extent.max);

  if (axis.zeroBaseline) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }

  // A flat series has no range, and dividing by it produces a chart of NaN.
  // Padding by a unit puts the line in the middle of a legible axis.
  if (min === max) {
    min -= 1;
    max += 1;
  }

  /*
   * A bound the caller gave is the scale itself: mood is 1 to 5, and an axis
   * that rounds it out to 6 offers a reading nobody can record. Only bounds
   * taken from the data are rounded. A short whole-number scale counts in ones.
   */
  const fixedMin = axis.min !== undefined && axis.min === min;
  const fixedMax = axis.max !== undefined && axis.max === max;
  const isShortScale =
    fixedMax && Number.isInteger(min) && Number.isInteger(max) && max - min <= SHORT_SCALE_SPAN;

  const step = isShortScale ? 1 : niceStep((max - min) / Math.max(1, tickCount));
  const niceMin = fixedMin ? min : Math.floor(min / step) * step;
  const niceMax = fixedMax ? max : Math.ceil(max / step) * step;

  return {
    min: niceMin,
    max: niceMax,
    // Truncated when the axis genuinely excludes zero. A domain that happens to
    // contain zero is not a truncation however it was configured, and badging it
    // as one would make the warning meaningless through repetition.
    isTruncated: niceMin > 0 || niceMax < 0,
    ticks: ticksBetween(niceMin, niceMax, step),
    step,
  };
}

/**
 * Round a raw step up to something a person reads without effort.
 *
 * 1, 2, 2.5, 5 or 10 times a power of ten. `2.5` is included because weight in
 * kilograms and plate maths both land on it constantly, and without it a 74–76
 * axis gets steps of 2 and shows two labels.
 */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;

  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalised = raw / magnitude;

  const step = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 2.5 ? 2.5 : normalised <= 5 ? 5 : 10;
  return step * magnitude;
}

function ticksBetween(min: number, max: number, step: number): readonly number[] {
  const ticks: number[] = [];
  // Integer counting rather than repeated addition: `0.1 + 0.1 + 0.1` drifts,
  // and a drifted tick renders as `0.30000000000000004`.
  // `floor`, not `round`: a fixed bound need not be a whole number of steps
  // away, and a tick past it would sit outside the plot.
  const count = Math.floor((max - min) / step + 1e-9);
  for (let index = 0; index <= count; index += 1) {
    ticks.push(round(min + index * step, step));
  }
  return ticks;
}

/** Round to the step's own precision, so a tick never shows float noise. */
function round(value: number, step: number): number {
  const places = Math.max(0, Math.ceil(-Math.log10(step)) + 1);
  return Number(value.toFixed(Math.min(places, 10)));
}

/**
 * Decimal places the step itself carries.
 *
 * Derived from the step's digits rather than from its magnitude, and the
 * difference is a real defect rather than a nicety: a step of `2.5` is `>= 1`,
 * so a magnitude test gives it zero decimal places — and the axis then labels
 * 72.5, 75, 77.5 as **73, 75, 78**. Three ticks, two of them wrong, on a
 * bodyweight chart. `2.5` is the step a 74–79 kg axis actually picks.
 */
function stepDecimals(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;

  let text = step.toPrecision(12);
  // Exponential form only happens far outside any axis this system draws;
  // falling back to zero places is safer than parsing it.
  if (text.includes('e')) return 0;
  if (text.includes('.')) text = text.replace(/0+$/, '').replace(/\.$/, '');

  const dot = text.indexOf('.');
  return dot === -1 ? 0 : Math.min(6, text.length - dot - 1);
}

/** A tick label at the axis's own precision, with thousands separated. */
export function formatTick(value: number, step: number): string {
  const places = stepDecimals(step);
  return value.toLocaleString('en-GB', { minimumFractionDigits: places, maximumFractionDigits: places });
}

/* -------------------------------------------------------------------------
 * The x axis — day keys, never instants
 * ---------------------------------------------------------------------- */

export type XDomain = {
  readonly min: number;
  readonly max: number;
  /** Day indices to label. */
  readonly ticks: readonly number[];
  /** True when the range crosses a year, so labels must carry one. */
  readonly spansYears: boolean;
};

/**
 * How many intervals between x labels fit in a plot this wide.
 *
 * The first label is start-aligned and the last end-aligned, so their
 * neighbours need one and a half label widths, plus air. Without this, five
 * dates were drawn at every width and ran into each other on a phone.
 */
export function xTickBudget(plotWidth: number, spansYears: boolean): number {
  const label = tickTextWidth(spansYears ? '28 Sep 26' : '28 Sep');
  return Math.max(1, Math.min(4, Math.floor(plotWidth / (label * 1.5 + 10))));
}

/**
 * The day range the series occupy.
 *
 * Every `at` is a day key resolved in the observer's zone by `core` — see
 * `calendar.ts` for why the renderer must never do that resolution itself.
 * Points whose key is not a real date are ignored rather than placed at zero,
 * which would drag the axis back to 1970.
 */
export function resolveXDomain(series: readonly Series[], maxTicks = 4): XDomain {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (const one of series) {
    for (const point of one.points) {
      const index = dayIndex(point.at);
      if (index === null) continue;
      if (index < min) min = index;
      if (index > max) max = index;
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [], spansYears: false };
  if (min === max) max = min + 1;

  const span = max - min;
  const count = Math.max(1, Math.min(maxTicks, span));
  const ticks: number[] = [];
  for (let index = 0; index <= count; index += 1) {
    ticks.push(Math.round(min + (span * index) / count));
  }

  return {
    min,
    max,
    ticks: [...new Set(ticks)],
    // Crossing a year is the one case where `17 Aug` is genuinely ambiguous.
    spansYears: dayKeyOf(min).slice(0, 4) !== dayKeyOf(max).slice(0, 4),
  };
}

/* -------------------------------------------------------------------------
 * Scales and paths
 * ---------------------------------------------------------------------- */

export type Scale = (value: number) => number;

export function linearScale(domain: Extent, from: number, to: number): Scale {
  const span = domain.max - domain.min;
  if (span === 0) return () => (from + to) / 2;
  return (value) => from + ((value - domain.min) / span) * (to - from);
}

/** One resolved point, ready to draw. */
export type PlacedPoint = {
  readonly x: number;
  readonly y: number;
  readonly point: SeriesPoint;
};

export function placePoints(
  points: readonly SeriesPoint[],
  x: Scale,
  y: Scale,
): readonly (PlacedPoint | null)[] {
  return points.map((point) => {
    const index = dayIndex(point.at);
    if (index === null || point.value === null || !Number.isFinite(point.value)) return null;
    return { x: x(index), y: y(point.value), point };
  });
}

/**
 * An SVG path for a line, **broken at every gap**.
 *
 * §8.9(3): "Missing data is shown as missing. Gaps are gaps. Lines break.
 * Interpolation across a week of no data is fabrication." A `null` value starts
 * a new subpath rather than being skipped over, which is the difference between
 * a line that stops and a line that quietly draws through a fortnight nobody
 * weighed themselves in.
 */
export function linePath(placed: readonly (PlacedPoint | null)[]): string {
  let path = '';
  let pen: 'up' | 'down' = 'up';

  for (const item of placed) {
    if (item === null) {
      pen = 'up';
      continue;
    }
    path += `${pen === 'up' ? 'M' : 'L'}${item.x.toFixed(2)} ${item.y.toFixed(2)} `;
    pen = 'down';
  }

  return path.trim();
}

/** Contiguous runs of placed points. A gap ends one run and starts the next. */
function runsOf(placed: readonly (PlacedPoint | null)[]): readonly (readonly PlacedPoint[])[] {
  const runs: PlacedPoint[][] = [];
  let current: PlacedPoint[] = [];
  for (const item of placed) {
    if (item === null) {
      if (current.length > 0) runs.push(current);
      current = [];
    } else {
      current.push(item);
    }
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

/**
 * Tangents for a monotone cubic through one run (Fritsch and Carlson, 1980).
 *
 * The property that matters is that the curve never goes past the readings on
 * either side of it. An ordinary smooth spline overshoots, which would draw a
 * weight nobody recorded.
 */
function monotoneTangents(run: readonly PlacedPoint[]): readonly number[] {
  const slopes: number[] = [];
  for (let index = 0; index < run.length - 1; index += 1) {
    const a = run[index] as PlacedPoint;
    const b = run[index + 1] as PlacedPoint;
    slopes.push(b.x === a.x ? 0 : (b.y - a.y) / (b.x - a.x));
  }
  return run.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined) return after ?? 0;
    if (after === undefined) return before;
    // A turning point is flat, which is what stops the curve passing it.
    if (before * after <= 0) return 0;
    const mean = (before + after) / 2;
    const limit = 3 * Math.min(Math.abs(before), Math.abs(after));
    return Math.sign(mean) * Math.min(Math.abs(mean), limit);
  });
}

function smoothRun(run: readonly PlacedPoint[]): string {
  const first = run[0];
  if (first === undefined) return '';
  const tangents = monotoneTangents(run);
  let path = `M${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (let index = 0; index < run.length - 1; index += 1) {
    const a = run[index] as PlacedPoint;
    const b = run[index + 1] as PlacedPoint;
    const third = (b.x - a.x) / 3;
    const c1 = a.y + (tangents[index] ?? 0) * third;
    const c2 = b.y - (tangents[index + 1] ?? 0) * third;
    path += ` C${(a.x + third).toFixed(2)} ${c1.toFixed(2)} ${(b.x - third).toFixed(2)} ${c2.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }
  return path;
}

/** {@link linePath} with a curve that never overshoots. Also broken at every gap. */
export function smoothLinePath(placed: readonly (PlacedPoint | null)[]): string {
  return runsOf(placed).map(smoothRun).join(' ');
}

/** The area under {@link smoothLinePath}, one closed shape per run. */
export function smoothAreaPath(placed: readonly (PlacedPoint | null)[], floor: number): string {
  return runsOf(placed)
    .filter((run) => run.length > 1)
    .map((run) => {
      const first = run[0] as PlacedPoint;
      const last = run[run.length - 1] as PlacedPoint;
      return `${smoothRun(run)} L${last.x.toFixed(2)} ${floor.toFixed(2)} L${first.x.toFixed(2)} ${floor.toFixed(2)} Z`;
    })
    .join(' ');
}

/**
 * A filled band between `lower` and `upper`, also broken at every gap.
 *
 * Each contiguous run becomes its own closed shape. One polygon spanning a gap
 * would render as a solid block across the missing fortnight — the same lie as
 * an interpolated line, drawn larger.
 */
export function bandPath(
  points: readonly SeriesPoint[],
  x: Scale,
  y: Scale,
): string {
  const runs: { readonly x: number; readonly lower: number; readonly upper: number }[][] = [];
  let current: { x: number; lower: number; upper: number }[] = [];

  for (const point of points) {
    const index = dayIndex(point.at);
    const hasBand =
      index !== null &&
      point.lower !== undefined &&
      point.upper !== undefined &&
      Number.isFinite(point.lower) &&
      Number.isFinite(point.upper);

    if (!hasBand) {
      if (current.length > 0) runs.push(current);
      current = [];
      continue;
    }

    current.push({ x: x(index), lower: y(point.lower ?? 0), upper: y(point.upper ?? 0) });
  }
  if (current.length > 0) runs.push(current);

  return runs
    .filter((run) => run.length > 1)
    .map((run) => {
      const top = run.map((item, position) => `${position === 0 ? 'M' : 'L'}${item.x.toFixed(2)} ${item.upper.toFixed(2)}`);
      const bottom = [...run]
        .reverse()
        .map((item) => `L${item.x.toFixed(2)} ${item.lower.toFixed(2)}`);
      return `${top.join(' ')} ${bottom.join(' ')} Z`;
    })
    .join(' ');
}
