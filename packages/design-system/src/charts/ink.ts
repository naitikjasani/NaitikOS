/**
 * The mark hierarchy — how heavy and how loud every line in a plot is.
 *
 * ## Why this is one table rather than a number at each call site
 *
 * Before this file existed every stroke in the chart layer was `1`, except the
 * series line at `2` and the axis-break glyph at `1.5`. Grid, crosshair,
 * annotation rule and axis were therefore *identical marks*, and a reader had
 * no way to tell scaffolding from a reference line except by guessing from
 * position. Hierarchy was intended — `TrendChart` says "recessive: the data is
 * the foreground" — but nothing implemented it.
 *
 * The tone half was worse, and it was a dark-mode defect specifically:
 *
 * | Mark | Token | Contrast on `--color-surface-raised` (dark) |
 * |---|---|---|
 * | grid | `--chart-grid` (`neutral-850`) | **1.10:1** — invisible |
 * | crosshair | `--chart-axis` (`neutral-600`) | 3.26:1 |
 * | annotation | `--chart-annotation` (`neutral-400`) | 8.82:1 — shouting |
 *
 * So the grid vanished, the crosshair that crossed it read as the strongest
 * thing on the plot bar the data, and the annotation rules were louder than
 * the series they annotate. That is not a hierarchy, it is three unrelated
 * decisions.
 *
 * ## The hierarchy settled on
 *
 * Four tiers, ordered by how much of the reader's attention each has earned:
 *
 * | Tier | Marks | Width | Tone | Dark | Light |
 * |---|---|---|---|---|---|
 * | Scaffolding | grid lines | 1 | `--chart-axis` @ 50% | 1.7:1 | 1.4:1 |
 * | Frame | axis baseline, truncation glyph | 1.25 | `--chart-axis` @ 90% | 2.9:1 | 1.9:1 |
 * | Reference | crosshair, annotation rule | 1.5 | `--chart-axis` / `--chart-annotation` @ 70% | 3.3:1 / 4.9:1 | 2.0:1 / 2.1:1 |
 * | Data | series line, marks | 2.5 | `--color-data-N` | — | — |
 *
 * Each tier is roughly a 1.25× step in width and a visible step in tone, which
 * is what makes the order readable without measuring it.
 *
 * ## Why the grid does not use `--chart-grid`
 *
 * Because at 1.10:1 in dark it cannot be rescued by weight — a 3px line at
 * 1.10:1 is a 3px invisible line. `--chart-grid` is a tier-3 token owned by
 * `tokens/`, and its dark value is the actual defect; until that is fixed the
 * chart layer composites the axis tone down instead, which lands the grid at
 * 1.7:1 in dark and 1.4:1 in light — present, subordinate, and the same
 * *relationship* to the reference marks in both themes.
 *
 * §8.2 governs all of this from above: every value here is a neutral or a
 * fixed categorical slot. **Nothing in this table can encode valence**, which
 * is why there is no "good" or "bad" tier and no state-coloured stroke.
 */

/** One mark's ink: which token, how wide, how loud. */
export type Ink = {
  readonly stroke: string;
  readonly width: number;
  readonly opacity: number;
};

export const INK: Readonly<Record<'grid' | 'axis' | 'crosshair' | 'annotation', Ink>> =
  Object.freeze({
    /** Tier 1. The measuring paper the data sits on. */
    grid: Object.freeze({ stroke: 'var(--chart-axis)', width: 1, opacity: 0.5 }),
    /** Tier 2. The edge of the plot, and the §8.9(1) truncation glyph on it. */
    axis: Object.freeze({ stroke: 'var(--chart-axis)', width: 1.25, opacity: 0.9 }),
    /** Tier 3, transient: summoned by a pointer, gone when it leaves. */
    crosshair: Object.freeze({ stroke: 'var(--chart-axis)', width: 1.5, opacity: 1 }),
    /**
     * Tier 3, permanent. §8.9(2) — "a mood chart without the 'started
     * Escitalopram' marker is actively misleading" — so this is the one piece
     * of scaffolding allowed to be as strong as a reference mark. Damped to
     * 70% because at full strength in dark it out-shouts the series.
     */
    annotation: Object.freeze({ stroke: 'var(--chart-annotation)', width: 1.25, opacity: 0.7 }),
  });

/** Spread onto an SVG `line`/`path`. Keeps the three attributes inseparable. */
export function inkProps(ink: Ink): {
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly strokeOpacity: number;
} {
  return { stroke: ink.stroke, strokeWidth: ink.width, strokeOpacity: ink.opacity };
}

/**
 * Tier 4 — the data.
 *
 * 2.5 rather than 2, because the tiers below it moved up and a series that is
 * only 1.67× the crosshair no longer dominates. Everything here is geometry in
 * pixels; the colour comes from the series' fixed slot (§8.9(5)).
 */
export const SERIES = Object.freeze({
  /** Measured line. */
  width: 2.5,
  /** A dot on a sparse series, ringed in the surface so overlaps stay countable. */
  dotRadius: 4,
  dotRing: 2,
  /** The confidence band (§8.9(4)) — a fill, so it is toned rather than weighted. */
  bandOpacity: 0.16,
  /** A shaded intervention range (§8.9(2)). Lower again: it spans, it does not mark. */
  rangeOpacity: 0.1,
});

/**
 * The scrubbed point.
 *
 * §8.6 forbids load animation and permits a response to direct input, so this
 * is a *state*, not a transition: nothing eases, the mark is simply different
 * while the pointer is on it. It is drawn even when the dots are suppressed
 * for density, which is the case that matters — on a ninety-day line there are
 * no dots at all, and before this the reader had a crosshair and a number
 * strip with nothing tying them to a place on the line.
 */
export const ACTIVE_POINT = Object.freeze({
  /** A soft disc in the series' own colour. Position, not judgement (§8.2). */
  haloRadius: 9,
  haloOpacity: 0.22,
  dotRadius: 5,
  /** Ringed in the surface, so the halo reads as a halo and not as a blur. */
  ring: 2,
});
