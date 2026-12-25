# ADR-0022: Each pillar remaps the accent to its own hue

**Status:** Implemented, 26 December 2026
**Date:** 26 December 2026
**Decision owner:** Product owner

## Context

Every page used the same indigo accent, the same card and the same header.
Body, Gym, Mind and Money looked identical, so the colour gave no help with
finding your way around, and the app read as one long settings screen.

The constraints in `docs/BLUEPRINT.md` §8 still apply:

- §8.2: the accent is for interactive elements, and health data is never
  coloured by valence.
- §8.1: components reference semantic tokens only, never primitives.
- §8.13: every text and non-text pair passes contrast in both themes.

Any section colour has to work inside those rules, not around them.

## Decision

Each pillar gets its own accent hue. A `data-pillar` attribute on the app
shell remaps the accent tokens for everything inside it. Components keep
referencing `--color-accent*`, so buttons, tabs, focus rings, the quick-add
button and the navigation marker change colour without any component knowing
which section it is in.

| Pillar | Routes | Hue (OKLCH) |
|---|---|---|
| Body | `/body` and the body pages without their own pillar | aqua 200 |
| Gym | `/body/gym`, `/library/exercises` | ember 50 |
| Nutrition | `/body/nutrition`, `/library/foods` | lime 125 |
| Sleep | `/body/sleep` | violet 290 |
| Mind | `/mind` | orchid 320 |
| Life | `/life` | rose 355 |
| Work | `/work` | cobalt-cyan 232 |
| Money | `/money` | jade 180 |

Today, Timeline, Ask, Insights, Library and Settings have no pillar. They keep
the indigo brand accent.

### How it is built

- `primitives.json` holds a 300–800 ramp for each pillar hue.
- `semantic.json` has a `pillars` block. For each pillar and theme it remaps
  `accent`, `accent-hover`, `accent-active`, `accent-subtle` and `focus-ring`,
  and adds `pillar`, `pillar-subtle` and `pillar-strong` for section markers.
  Dark uses step 400, light uses step 600.
- `build.ts` emits a `[data-pillar='x']` block per pillar and theme. It also
  re-declares the tier-3 component variables under `[data-pillar]`, because a
  `var()` inside a custom property resolves on the element that declares it.
  Without the re-declaration, the component tokens would keep the root's
  indigo.
- The generator refuses a pillar entry that does not remap an existing base
  token. A pillar can therefore only change colours, never add new meanings.
- `pillarForPath()` in `apps/web/lib/theme/pillar.ts` resolves the pillar by
  longest route prefix, so `/body/gym/...` is Gym, not Body.

### Calm mode

Settings → Appearance → Section colours offers Vivid (the default) and Calm.
Calm sets `data-pillar-themes="off"` on `<html>`, and every pillar block is
scoped with `:not([data-pillar-themes='off'])`, so the whole app returns to the
single indigo accent. The setting is stored with the other appearance choices
and applied before paint by `ThemeScript`, so there is no flash of the wrong
colour.

## Rules this keeps

1. **The accent is still only for interactive elements.** A pillar hue colours
   buttons, selected tabs, focus rings, links and navigation markers. It never
   colours a reading.
2. **Health data is still never coloured by valence.** A pillar hue says which
   section you are in, never whether a value is good or bad.
3. **Pillar hues stay away from status hues.** Every pillar hue is at least 25°
   from positive (152), caution (76) and critical (25). This keeps a section
   colour from being read as a status. `contrast.test.ts` checks the distance.
4. **Contrast is tested, not reviewed.** For every pillar in both themes, the
   suite checks that accent, focus ring and pillar marker meet the non-text
   ratio on the surface, that text on the accent meets 4.5:1, and that every
   colour is inside the sRGB gamut.

Money may use separate income and expense series hues in its charts. That is
a direction of cash flow, not a judgement about a person, so §8.2 does not
forbid it.

## Consequences

- A new pillar needs a ramp, a `pillars` entry for both themes, and a route in
  `pillarForPath()`. The generator and the contrast suite catch a missing or
  failing entry.
- Chart series colours are unchanged. Charts still use the validated data
  palette, which the pillar themes do not touch.
- Anyone who finds the colour shifts distracting can turn them off in one
  place, and that also turns off any celebratory motion added later.
