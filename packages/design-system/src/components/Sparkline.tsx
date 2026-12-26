import type { ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * Sparkline — the rung between a bare number and a chart.
 *
 * ## Why it is not a chart
 *
 * `ChartFrame` is 240px tall and carries a title, a legend, a truncation
 * badge, and a data table (§8.9(6)). All of that is correct for a chart
 * somebody went to a screen to read, and all of it is far too much beside a
 * metric on an overview. The absence of anything in between is why overviews
 * currently show a number and nothing else: the only alternative on offer was
 * forty times the size.
 *
 * So this is deliberately *not* a chart. It has no axes, no ticks, no
 * tooltip, no readout, and it is not exempt from §8.9 — it is outside its
 * scope, because it makes no quantitative claim a reader could misread. It
 * shows shape. Anyone who wants a number taps through to the chart, which is
 * the one place §8.9's invariants (labelled truncation, annotations, the data
 * table) can actually be satisfied.
 *
 * Two of those invariants do still bind here and are implemented:
 *
 * - **(3) Missing data is shown as missing.** A `null` breaks the line. The
 *   path is a sequence of subpaths, so a gap is a gap and nothing is drawn
 *   across it. Interpolating a week of no data is fabrication, at any size.
 * - **(5) Colour never encodes valence.** The stroke is a text token, not a
 *   series colour and certainly not a valence one. It is one line; it needs no
 *   categorical hue, and giving it `--color-data-1` would imply it belongs to
 *   a palette where the next line means something different.
 *
 * ## Even spacing is the caller's contract
 *
 * `values` is positional: index 0 is the oldest period, and each entry is one
 * period. A caller that drops the periods with no reading instead of passing
 * `null` produces a line whose horizontal axis silently compresses time —
 * which is the same lie as interpolation, wearing a different hat. The type
 * cannot enforce this; the doc comment and the `null` in the union are the
 * strongest signal available.
 */

/** Geometry, separated so it can be asserted without a DOM. */
export type SparklineGeometry = {
  /** One subpath per run of consecutive readings. Empty when nothing is drawable. */
  readonly path: string;
  /** How many separate runs the line broke into. 0 means nothing to draw. */
  readonly segments: number;
};

/**
 * Turn a series of readings into an SVG path at a fixed pixel size.
 *
 * Coordinates are rounded to two decimals so the same input produces
 * byte-identical markup on the server and in the browser. Float noise in a
 * path attribute is a hydration warning nobody can debug.
 *
 * An isolated reading — one with no neighbour on either side — is emitted as a
 * zero-length subpath, which `stroke-linecap: round` renders as a dot. Without
 * that it would draw as nothing at all, and a screen showing "one reading, and
 * an empty sparkline" claims there is no data when there is some.
 */
export function sparklinePath(
  values: readonly (number | null)[],
  width: number,
  height: number,
  strokeWidth: number,
): SparklineGeometry {
  const finite = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (finite.length === 0 || values.length === 0) return { path: '', segments: 0 };

  const min = Math.min(...finite);
  const max = Math.max(...finite);

  // Inset by half the stroke, top and bottom, so the extreme readings are not
  // shaved in half by the edge of the box.
  const inset = strokeWidth / 2;
  const usableHeight = Math.max(0, height - strokeWidth);

  const step = values.length === 1 ? 0 : (width - strokeWidth) / (values.length - 1);
  const round = (n: number): number => Math.round(n * 100) / 100;

  const x = (index: number): number => round(inset + index * step);
  const y = (value: number): number =>
    // A flat series sits on the centre line. Mapping it to the top or the
    // bottom would turn "nothing changed" into a picture of an extreme.
    round(max === min ? height / 2 : inset + usableHeight - ((value - min) / (max - min)) * usableHeight);

  let path = '';
  let segments = 0;
  let open = false;

  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      open = false;
      return;
    }
    const px = x(index);
    const py = y(value);
    if (open) {
      path += ` L ${String(px)} ${String(py)}`;
    } else {
      path += `${path === '' ? '' : ' '}M ${String(px)} ${String(py)}`;
      segments += 1;
      open = true;
    }
  });

  // Close out isolated readings: a subpath that is only a moveto draws
  // nothing, so give each one a zero-length line to round off into a dot.
  const repaired = values
    .map((value, index) => {
      if (value === null || !Number.isFinite(value)) return null;
      const before = index === 0 ? null : (values[index - 1] ?? null);
      const after = index === values.length - 1 ? null : (values[index + 1] ?? null);
      return before === null && after === null ? index : null;
    })
    .filter((index): index is number => index !== null);

  for (const index of repaired) {
    const value = values[index];
    if (value === null || value === undefined) continue;
    path += ` L ${String(x(index))} ${String(y(value))}`;
  }

  return { path, segments };
}

export type SparklineProps = {
  /** Oldest first, one entry per period, `null` for a period with no reading. */
  readonly values: readonly (number | null)[];
  /**
   * Required accessible name.
   *
   * §8.5: an icon — and this is closer to an icon than to a chart — "never
   * [appears] as the sole carrier of meaning". The line has no axes, so
   * without a name it is a decorative squiggle to anyone not looking at it.
   */
  readonly label: string;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
};

/*
 * Sized to sit on the same optical line as a `metric-m` value (20/24), which
 * is where it will spend almost all of its life. Both are overridable, and
 * neither is a token because they are geometry: a viewBox is not a spacing
 * decision and expressing it as one would only obscure it.
 */
const DEFAULT_WIDTH = 64;
const DEFAULT_HEIGHT = 20;
const STROKE_WIDTH = 2;

export function Sparkline({
  values,
  label,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  className,
}: SparklineProps): ReactNode {
  const { path } = sparklinePath(values, width, height, STROKE_WIDTH);

  // Nothing to draw. Rendering an empty box beside a metric implies a chart
  // that failed to load; rendering nothing says there is no history yet, which
  // is true.
  if (path === '') return null;

  return (
    <svg
      className={cn('nos-sparkline', className)}
      width={width}
      height={height}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      // A tile stretches it. The stroke keeps its width; only the shape widens.
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      // No animation on data load (§8.6): the line is simply there.
      focusable="false"
    >
      <path
        className="nos-sparkline__line"
        d={path}
        fill="none"
        strokeWidth={STROKE_WIDTH}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
