import type { ReactNode } from 'react';

import { cn } from '../lib/cn';
import { Sparkline } from './Sparkline';
import { Text, type TextRole } from '../primitives/Text';

/**
 * Metric — a measured value, rendered honestly.
 *
 * ## Why this component exists
 *
 * Thirteen screens had each grown a local `Figure` / `Vital` / `Metric`
 * function: a caption, a `metric-m` value, sometimes a hint. They had already
 * begun to diverge — one printed `not enough yet` for an absent reading, the
 * next printed an em dash, a third printed `0`, which is a different claim
 * entirely. Thirteen copies of a component is a style guide; thirteen copies
 * that disagree about what "no data" looks like is a correctness problem.
 *
 * The tier-3 tokens for this component (`--metric-value-color`,
 * `--metric-label-color`, `--metric-unit-color`, `--metric-delta-color`) were
 * defined before any of those copies existed and had no consumer. This is it.
 *
 * ## The type is the §8.2 enforcement
 *
 * §8.2 is binding and medical, not stylistic:
 *
 *   "**The rule: health data is never coloured by valence.** A mood of 2 is
 *    not red. A missed medication dose is not red. Body-fat percentage is not
 *    red. […] Colour-as-judgement turns a tool into a critic, and a critic is
 *    not something you open every day."
 *
 * Up to now that rule lived in a comment in `component.json`, which is to say
 * it lived nowhere a compiler could see it. Here it is structural:
 *
 * - There is **no `tone`, `status`, `valence`, `direction`, or `variant`**
 *   prop. Not a restricted one — none.
 * - `value`, `unit`, `label`, and `hint` are **primitives, never `ReactNode`**.
 *   A `ReactNode` value is the loophole that matters: it lets a caller pass
 *   `<Text tone="critical">2</Text>` and colour the reading from outside,
 *   which is exactly the thing §8.2 forbids and exactly the thing that looks
 *   reasonable in a pull request.
 * - The value element sets `color` from `--metric-value-color` at the element
 *   itself, so a colour inherited from an ancestor cannot reach it either.
 *
 * What remains possible is writing a new CSS rule targeting
 * `.nos-metric__value` from outside this package. That is a deliberate act
 * against a documented medical constraint rather than an easy mistake, which
 * is as far as a type system reaches.
 *
 * ## The prescribed alternative, implemented
 *
 * §8.2 does not merely forbid; it prescribes: "deviation is communicated
 * through *position relative to a baseline*, not through alarm colour." That
 * is what `baseline` and `target` are — a neutral track, a line at the
 * baseline, a tick at the target, and a dot where the reading actually sits.
 * Three different *shapes* in three different positions, no hue difference
 * between them, because §8.13 forbids information carried by colour alone and
 * because there is no colour here to carry it.
 *
 * ## Type scale
 *
 * §8.3 assigns `display` (36px) to "hero metric on a pillar overview" and it
 * had zero uses in the application. `size="lg"` is that role. `md` is
 * `metric-l`, `sm` is `metric-m` — the size every hand-rolled copy used,
 * because it was the only one anybody reached for.
 */

/* =========================================================================
 * Pure helpers — the testable half
 * ====================================================================== */

/**
 * What an absent reading says by default.
 *
 * Not an em dash, and not a zero. §10.6: "the detector reports *insufficient
 * data* — which is itself displayed, because 'not enough data yet' is honest
 * and builds trust." An em dash is ambiguous between "no reading" and "the
 * reading is nothing"; a zero is a lie about the body.
 */
export const METRIC_ABSENT = 'not enough yet';

/**
 * Render a number without consulting a locale.
 *
 * `toLocaleString` would be prettier and would also produce a different string
 * on the server than in the browser whenever the two disagree about ICU data,
 * which is a hydration mismatch on a number the operator is reading. A caller
 * that wants grouped thousands formats it itself and passes a string.
 */
export function formatMetricNumber(value: number, precision?: number): string {
  if (!Number.isFinite(value)) return METRIC_ABSENT;
  return precision === undefined ? String(value) : value.toFixed(precision);
}

/** Where each mark sits on the deviation track, as a percentage of its width. */
export type MetricTrackPositions = {
  readonly value: number;
  readonly baseline: number;
  readonly target: number | null;
};

/**
 * Place the reading, the baseline, and the target on a shared 0–100 track.
 *
 * The domain is the marks themselves plus a third of their span at each end,
 * which puts the outermost mark at 20% or 80% rather than hard against the
 * edge — a dot clipped by the end of its own track reads as "off the scale",
 * which is an alarm, which is the thing §8.2 is trying to avoid.
 *
 * Returns `null` when there is nothing to place. A track with one mark on it
 * communicates nothing, and a track drawn from non-finite numbers communicates
 * something false.
 */
export function metricTrack(
  value: number,
  baseline: number,
  target?: number,
): MetricTrackPositions | null {
  const marks = [value, baseline, ...(target === undefined ? [] : [target])];
  if (!marks.every((mark) => Number.isFinite(mark))) return null;

  const min = Math.min(...marks);
  const max = Math.max(...marks);
  const span = max - min;

  // Every mark coincides. Centre them rather than dividing by zero; the
  // reading *is* the baseline, and the honest picture of that is one stack of
  // marks in the middle, not a full-width bar.
  if (span === 0) {
    return { value: 50, baseline: 50, target: target === undefined ? null : 50 };
  }

  const pad = span / 3;
  const lo = min - pad;
  const hi = max + pad;
  const place = (mark: number): number => Math.round(((mark - lo) / (hi - lo)) * 10000) / 100;

  return {
    value: place(value),
    baseline: place(baseline),
    target: target === undefined ? null : place(target),
  };
}

/* =========================================================================
 * Metric
 * ====================================================================== */

export type MetricSize = 'sm' | 'md' | 'lg';

/** §8.3's roles, by size. `display` is the pillar-overview hero. */
const VALUE_ROLE: Record<MetricSize, TextRole> = {
  sm: 'metric-m',
  md: 'metric-l',
  lg: 'display',
};

export type MetricProps = {
  /**
   * What is being measured. Always visible — §8.10's "every input has a
   * visible label" applies just as much to an output.
   */
  readonly label: string;
  /**
   * The reading.
   *
   * A `number` when the value is one (and then `baseline` and `target` can
   * position it); a pre-formatted `string` when the caller owns the
   * presentation — currency, a duration, a ratio; `null` when there is no
   * reading, which renders `absent` rather than a zero.
   *
   * Deliberately **not** `ReactNode`. See the §8.2 note above: a node-typed
   * value is how colour gets back in.
   */
  readonly value: number | string | null;
  /**
   * The unit, displayed always (§8.10: "Units are displayed, always, and are a
   * display concern — values are stored canonically").
   */
  readonly unit?: string;
  /** Decimal places for a numeric `value`. Omitted means "as given". */
  readonly precision?: number;
  /**
   * The established normal this reading is being read against — a personal
   * baseline, a rolling mean, a reference midpoint. §8.2's prescribed
   * alternative to colour. Positions the track; ignored when `value` is not a
   * number, because there is no defensible way to place `"₹12,340"` on an axis.
   */
  readonly baseline?: number;
  /** A target the operator set. Drawn as a tick, never as a pass/fail colour. */
  readonly target?: number;
  /**
   * Recent history, oldest first, one entry per period — `null` for a period
   * with no reading (§8.9(3): gaps are gaps).
   */
  readonly series?: readonly (number | null)[];
  /** A short clarifier under the value: "over 14 nights", "excludes today". */
  readonly hint?: string;
  /** What to print when `value` is `null`. */
  readonly absent?: string;
  readonly size?: MetricSize;
  /**
   * Layout only — grid placement, width. It lands on the container, never on
   * the value.
   */
  readonly className?: string;
};

export function Metric({
  label,
  value,
  unit,
  precision,
  baseline,
  target,
  series,
  hint,
  absent = METRIC_ABSENT,
  size = 'sm',
  className,
}: MetricProps): ReactNode {
  const isAbsent = value === null;
  const display =
    value === null
      ? absent
      : typeof value === 'number'
        ? formatMetricNumber(value, precision)
        : value;

  const track =
    typeof value === 'number' && baseline !== undefined
      ? metricTrack(value, baseline, target)
      : null;

  return (
    <div className={cn('nos-metric', `nos-metric--${size}`, className)}>
      <Text role="caption" tone="inherit" as="span" className="nos-metric__label">
        {label}
      </Text>

      <div className="nos-metric__figure">
        <Text
          role={isAbsent ? 'body' : VALUE_ROLE[size]}
          tone="inherit"
          as="span"
          className={cn('nos-metric__value', isAbsent && 'nos-metric__value--absent')}
        >
          {display}
        </Text>
        {/*
          The unit rides with the value rather than sitting in the label,
          because "7.5" and "h" separated by a line break is two facts the
          reader has to join, and at 6am they will not.

          Hidden when there is no reading: "not enough yet kg" is nonsense.
        */}
        {unit !== undefined && !isAbsent && (
          <Text role="caption" tone="inherit" as="span" className="nos-metric__unit">
            {unit}
          </Text>
        )}
        {series !== undefined && series.length > 0 && (
          <Sparkline
            values={series}
            label={`${label} — recent history`}
            className="nos-metric__spark"
          />
        )}
      </div>

      {track !== null && baseline !== undefined && (
        <>
          <div className="nos-metric__track" aria-hidden="true">
            {/* The reading: a filled dot, on the track. */}
            <span
              className="nos-metric__mark nos-metric__mark--value"
              style={{ insetInlineStart: `${String(track.value)}%` }}
            />
            {/* The baseline: a line through the track. */}
            <span
              className="nos-metric__mark nos-metric__mark--baseline"
              style={{ insetInlineStart: `${String(track.baseline)}%` }}
            />
            {/* The target: a tick above the track. A third shape, not a third
                colour (§8.13 — no information by colour alone). */}
            {track.target !== null && (
              <span
                className="nos-metric__mark nos-metric__mark--target"
                style={{ insetInlineStart: `${String(track.target)}%` }}
              />
            )}
          </div>
          {/*
            The track is decorative on its own; this line is the actual
            statement, and it is visible rather than screen-reader-only. A
            sighted reader needs to know what the line is at 40% *means* just
            as much as a screen-reader user does.
          */}
          <Text role="caption" tone="inherit" as="span" className="nos-metric__delta">
            {`Baseline ${formatMetricNumber(baseline, precision)}${unit === undefined ? '' : ` ${unit}`}`}
            {target === undefined
              ? ''
              : ` · Target ${formatMetricNumber(target, precision)}${unit === undefined ? '' : ` ${unit}`}`}
          </Text>
        </>
      )}

      {hint !== undefined && (
        <Text role="caption" tone="inherit" as="span" className="nos-metric__hint">
          {hint}
        </Text>
      )}
    </div>
  );
}
