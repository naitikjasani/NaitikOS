/**
 * The launch colours really are the surface token, read from the token files.
 *
 * `theme-color` and the manifest are read by the OS before any stylesheet
 * exists, so they must be literal hex — which means they can drift from the
 * token they are supposed to mirror, and they did. `manifest.ts` carried
 * `#0b0f14` under a comment asserting it matched the dark surface. It matched
 * nothing.
 *
 * This converts the source OKLCH with the same maths the contrast suite uses
 * and asserts the hex. When the ramp is regraded, this fails and prints the
 * value to write — rather than the app shipping a launch splash in the old
 * palette, which nobody would notice because it flashes for 200ms.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { oklchToRgb, parseOklch } from '@naitikos/design-system/tokens';

import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from './theme-colors';

function tokenFile(name: string): unknown {
  const path = `../../../../packages/design-system/src/tokens/${name}.json`;
  return JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')) as unknown;
}

function lookup(root: unknown, path: string): string {
  let node: unknown = root;
  for (const key of path.split('.')) node = (node as Record<string, unknown>)[key];
  if (typeof node !== 'string') throw new Error(`no token at ${path}`);
  return node;
}

/** `--color-surface` as authored: a semantic reference into the primitives. */
function surface(theme: 'dark' | 'light'): string {
  const reference = lookup(tokenFile('semantic'), `${theme}.color.surface`);
  return lookup(tokenFile('primitives'), reference.replace(/[{}]/g, ''));
}

function toHex(oklch: string): string {
  const parsed = parseOklch(oklch);
  if (parsed === null) throw new Error(`unparseable OKLCH: ${oklch}`);

  const { r, g, b } = oklchToRgb(parsed);
  const channel = (n: number): string =>
    Math.min(255, Math.max(0, n))
      .toString(16)
      .padStart(2, '0');

  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

describe('the launch colours', () => {
  it('renders the dark surface token', () => {
    expect(THEME_COLOR_DARK).toBe(toHex(surface('dark')));
  });

  it('renders the light surface token', () => {
    expect(THEME_COLOR_LIGHT).toBe(toHex(surface('light')));
  });

  it('keeps the dark launch colour off pure black (§8.7)', () => {
    // §8.7: "never pure black — pure black causes OLED smearing on scroll and
    // excessive contrast fatigue." The splash is a full-screen fill, so this is
    // the largest expanse of it the operator ever sees.
    expect(THEME_COLOR_DARK).not.toBe('#000000');
  });
});
