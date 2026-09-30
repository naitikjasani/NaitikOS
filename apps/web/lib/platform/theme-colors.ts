/**
 * The two surface colours that have to exist as literal hex.
 *
 * Everything the browser paints reads `--color-surface` and never needs a
 * literal. These two are the exception: the `theme-color` meta and the web-app
 * manifest are consumed *before* any stylesheet is parsed — by the OS, to paint
 * the status bar and the launch splash — so a `var()` is not available and a
 * hex value is the only thing that can be supplied.
 *
 * They live here, together, because they were previously written out three
 * times in two files and one of the three was wrong. `manifest.ts` used
 * `#0b0f14` while claiming in a comment to match the dark surface token; it
 * matched nothing, so the PWA splash and the Android status bar were off
 * palette against every other surface in the app. The comment asserting the
 * match is exactly what stopped anyone checking it.
 *
 * ## Keeping them true
 *
 * Both are the sRGB rendering of a token, and `theme-colors.test.ts` asserts
 * that by running the same OKLCH conversion the contrast suite uses. Change the
 * ramp and the test fails with the value it expected — which is the whole point,
 * because the failure mode otherwise is a flash of the wrong colour at launch,
 * on the one screen the operator has nothing else to look at.
 */

/**
 * `--color-surface` in the dark theme — `oklch(16.8% 0.017 255)`.
 *
 * Both constants moved when the neutral ramp was regraded onto hue 255 with
 * rising chroma. The test below is what made that a two-line edit rather than
 * a launch splash left behind in the old palette.
 */
export const THEME_COLOR_DARK = '#0a0f16';

/** `--color-surface` in the light theme — `oklch(98.2% 0.004 255)`. */
export const THEME_COLOR_LIGHT = '#f7f9fc';

/** The OKLCH each constant is derived from, so the test has something to check. */
export const THEME_COLOR_SOURCE = {
  dark: 'oklch(16.8% 0.017 255)',
  light: 'oklch(98.2% 0.004 255)',
} as const;
