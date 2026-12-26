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
 * `theme-colors.test.ts` reads `--color-surface` out of the token files, runs
 * the same OKLCH conversion the contrast suite uses, and compares. An earlier
 * version compared against a copy of the value kept in this file, so when the
 * ramp moved the test still passed and the splash stayed in the old palette.
 */

/** `--color-surface` in the dark theme. */
export const THEME_COLOR_DARK = '#0b0c0f';

/** `--color-surface` in the light theme. */
export const THEME_COLOR_LIGHT = '#f2f3f5';
