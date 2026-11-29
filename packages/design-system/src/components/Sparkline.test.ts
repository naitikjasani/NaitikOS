/**
 * §8.9(3), at sparkline scale: "Missing data is shown as missing. Gaps are
 * gaps. Lines break. Interpolation across a week of no data is fabrication."
 *
 * This is the invariant worth a test, because it is the one that is invisible
 * when it breaks. A sparkline that quietly joins two readings across a
 * fortnight of silence looks *better* than the honest one — smoother, more
 * complete — and it is a picture of data that does not exist.
 *
 * The assertion is on the path string rather than on rendered SVG, because
 * this package has no DOM environment (see `Field.test.ts`) and because the
 * path string is where the lie would actually live: a second `M` command is
 * the break.
 */

import { describe, expect, it } from 'vitest';

import { sparklinePath } from './Sparkline';

const W = 64;
const H = 20;
const S = 1.5;

describe('sparklinePath', () => {
  it('draws one unbroken subpath through consecutive readings', () => {
    const { path, segments } = sparklinePath([1, 2, 3, 4], W, H, S);
    expect(segments).toBe(1);
    expect(path.startsWith('M ')).toBe(true);
    expect(path.split('M').length - 1).toBe(1);
  });

  it('breaks the line at a gap instead of interpolating across it', () => {
    const { path, segments } = sparklinePath([1, 2, null, 4, 5], W, H, S);
    expect(segments).toBe(2);
    // Two movetos: the second run starts fresh rather than continuing from
    // the last reading before the gap.
    expect(path.split('M').length - 1).toBe(2);
  });

  it('breaks once per gap, however long the gap is', () => {
    const { segments } = sparklinePath([1, null, null, null, 5, 6], W, H, S);
    expect(segments).toBe(2);
  });

  it('renders an isolated reading as a dot rather than as nothing', () => {
    // One reading between two gaps is a real observation. A bare moveto draws
    // nothing at all, so the screen would say "no history" while holding some.
    const { path, segments } = sparklinePath([null, 3, null], W, H, S);
    expect(segments).toBe(1);
    // A zero-length line, rounded off by `stroke-linecap: round`.
    expect(path).toMatch(/^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/);
    const [, mx, my, , lx, ly] = path.split(' ');
    expect(mx).toBe(lx);
    expect(my).toBe(ly);
  });

  it('draws nothing at all when there is nothing to draw', () => {
    expect(sparklinePath([], W, H, S)).toEqual({ path: '', segments: 0 });
    expect(sparklinePath([null, null], W, H, S)).toEqual({ path: '', segments: 0 });
  });

  it('puts a flat series on the centre line, not at an extreme', () => {
    // `(value - min) / (max - min)` is 0/0 for a flat series. Left alone it
    // produces NaN; "fixed" by clamping to zero it draws a week of identical
    // readings along the floor of the box, which looks like a collapse.
    const { path } = sparklinePath([5, 5, 5], W, H, S);
    expect(path).not.toContain('NaN');
    const ys = [...path.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map((match) => Number(match[1]));
    expect(new Set(ys)).toEqual(new Set([H / 2]));
  });

  it('puts the highest reading at the top', () => {
    // SVG's y axis grows downward and a chart's does not. Getting this
    // backwards is the classic plot bug and it inverts the whole story.
    const { path } = sparklinePath([1, 9], W, H, S);
    const ys = [...path.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map((match) => Number(match[1]));
    expect(ys[0]).toBeGreaterThan(ys[1] ?? 0);
  });

  it('emits coordinates that are byte-stable', () => {
    // Rounded to two decimals so the server and the browser produce identical
    // markup. Float noise in a `d` attribute is a hydration warning with no
    // discoverable cause.
    const { path } = sparklinePath([1, 2, 3, 4, 5, 6, 7], W, H, S);
    for (const match of path.matchAll(/[\d.]+/g)) {
      const decimals = (match[0].split('.')[1] ?? '').length;
      expect(decimals).toBeLessThanOrEqual(2);
    }
  });
});
