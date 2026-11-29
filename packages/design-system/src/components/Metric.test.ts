/**
 * The deviation track — §8.2's prescribed alternative to valence colour.
 *
 * ## What this can and cannot assert
 *
 * Same constraint as `Field.test.ts`: this package has no DOM environment, so
 * the thing under test is the *rule*, not the rendering of it. `metricTrack`
 * is the rule — where a reading sits relative to its baseline — and it is a
 * pure function precisely so that it can be pinned here.
 *
 * What the compiler holds instead of a test: `MetricProps` has no `tone`,
 * `status`, or `valence` prop and types `value` as `number | string | null`
 * rather than `ReactNode`, so "colour this reading red" does not typecheck.
 * That is not something a unit test can express — the absence of a prop is
 * asserted by the build failing, not by an expectation passing.
 */

import { describe, expect, it } from 'vitest';

import { METRIC_ABSENT, formatMetricNumber, metricTrack } from './Metric';

describe('formatMetricNumber', () => {
  it('leaves a number alone when no precision is asked for', () => {
    expect(formatMetricNumber(7.5)).toBe('7.5');
  });

  it('fixes the decimals when precision is given', () => {
    expect(formatMetricNumber(74.23456, 1)).toBe('74.2');
  });

  it('reports a non-finite value as absent rather than printing NaN', () => {
    // A division by zero upstream must not surface as "NaN kg" on a screen the
    // operator reads about their own body.
    expect(formatMetricNumber(Number.NaN)).toBe(METRIC_ABSENT);
    expect(formatMetricNumber(Number.POSITIVE_INFINITY)).toBe(METRIC_ABSENT);
  });
});

describe('metricTrack', () => {
  it('places the baseline and the reading apart, both off the edges', () => {
    const track = metricTrack(8, 6);
    expect(track).not.toBeNull();
    // A third of the span as padding at each end: the extremes land at 20 and
    // 80, never against the edge. A dot clipped by the end of its own track reads
    // as "off the scale", which is an alarm, which is what §8.2 forbids.
    expect(track?.baseline).toBe(20);
    expect(track?.value).toBe(80);
  });

  it('is symmetric — above and below the baseline are the same picture', () => {
    // The point of the whole component. A reading two units above its baseline
    // and a reading two units below produce mirror-image geometry, because
    // neither direction is "bad" (§8.2: "a mood of 2 is not red").
    const above = metricTrack(8, 6);
    const below = metricTrack(4, 6);
    expect(above?.value).toBe(below?.baseline);
    expect(above?.baseline).toBe(below?.value);
  });

  it('centres everything when the reading is exactly the baseline', () => {
    // Rather than dividing by a zero span and emitting NaN% into a style
    // attribute, which renders as a mark parked at the origin.
    expect(metricTrack(6, 6)).toEqual({ value: 50, baseline: 50, target: null });
  });

  it('includes the target in the domain', () => {
    const track = metricTrack(7, 7.5, 8);
    expect(track?.value).toBe(20);
    expect(track?.target).toBe(80);
    // The baseline sits between them, which is the whole reason a third mark
    // is worth drawing: the target rescales the domain rather than being
    // clamped onto a track the other two already fixed.
    expect(track?.baseline).toBe(50);
  });

  it('returns null rather than a track built from non-finite numbers', () => {
    expect(metricTrack(Number.NaN, 6)).toBeNull();
    expect(metricTrack(6, Number.POSITIVE_INFINITY)).toBeNull();
    expect(metricTrack(6, 7, Number.NaN)).toBeNull();
  });

  it('keeps every mark inside the track', () => {
    for (const [value, baseline, target] of [
      [0, 100, 50],
      [-20, -5, -12.5],
      [0.001, 0.002, 0.0015],
    ] as const) {
      const track = metricTrack(value, baseline, target);
      expect(track).not.toBeNull();
      for (const position of [track?.value, track?.baseline, track?.target]) {
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThanOrEqual(100);
      }
    }
  });
});
