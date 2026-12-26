# ADR-0023: Calm surfaces, grouped lists, and a theme that follows the device

**Status:** Implemented on `feat/health-redesign`, 26 December 2026
**Date:** 26 December 2026
**Decision owner:** Product owner

## Context

The app had a border around almost everything, charts boxed inside cards, one
card per row where a list belonged, and overviews that listed links but showed
no readings. It read as a web dashboard. The product owner asked for a calm,
native-feeling health app on every screen, with every feature kept.

## Decision

1. **Fill separates, not lines.** The page is a soft grey and cards are white,
   with no border and a barely visible shadow. In dark mode, lightness does the
   same job (§8.7). The four card variants stay; there is no fifth.
2. **Large, bold type.** Page titles are 34px, sections 22px, body 16px.
3. **Records are rows.** Repeated records use `ListGroup` and `ListRow`. Records
   too rich for a row use `CardGroup`, which puts them on one surface.
4. **Overviews lead with readings.** A page starts with a hero or live tiles,
   and links follow.
5. **The theme follows the device.** `DEFAULT_THEME` is `system`. This reverses
   §8.7's dark default: a device that is dark at night already covers the Daily
   Close and the dim gym. A stored choice still wins.
6. **Section colours are quieter.** Sleep is indigo, and Mind and Life have
   lower chroma. The brand accent is blue. This updates ADR-0022's table; its
   rules are unchanged.
7. **A progress ring is allowed for a real target only**, such as days closed
   out of 90 or a nutrition target. A reading with no target never gets one.
8. **Dates are written for people** ("26 Dec"), through `displayDay()`. Inputs,
   URLs, exports and the printed consultation pack keep ISO dates.

## What does not change

- Readings are never coloured good or bad (§8.2). Red is for errors and
  destructive actions.
- Nothing animates on load, and skeletons do not shimmer (§8.6).
- Every chart keeps its table, breaks its line at gaps, and labels a truncated
  axis (§8.9).
- Safety notes, and notes on what a figure does not prove, stay beside it.
- Routes, queries, mutations and permissions are untouched.

## Consequences

- Contrast between a card and the page is low on purpose, so nothing may rely
  on it alone. Controls keep their own fill, and `contrast.test.ts` still runs
  on both themes.
- A device with a stored "dark" choice stays dark until it is changed in
  Settings → Appearance.
- The installed iOS app uses the `default` status bar style. The earlier
  `black-translucent` always draws white text, which cannot be read over a
  light page.
