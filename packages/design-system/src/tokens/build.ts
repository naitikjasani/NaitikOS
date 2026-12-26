/**
 * Design-token generator.
 *
 * Blueprint §8.1:
 *
 *   "Tokens are authored as JSON and generated into CSS custom properties,
 *    TypeScript constants, and the Tailwind preset. One source, three
 *    consumers, no drift. Under P2 the JSON is the portable artifact —
 *    readable by whatever styling technology exists in 2038."
 *
 * Inputs   src/tokens/{primitives,semantic,component}.json
 * Outputs  src/tokens/generated/tokens.css   — custom properties
 *          src/tokens/generated/tokens.ts    — typed constants
 *
 * The generated directory is gitignored: it is derived, and a derived file in
 * version control is a second source of truth waiting to drift.
 *
 * ## Reference validation
 *
 * Every `{a.b.c}` reference is resolved against the set of emitted variables,
 * and an unresolvable reference **fails the build**. A dangling token would
 * otherwise emit `var(--typo)` and render as an invisible or default-coloured
 * element — a bug that looks like a design choice and can survive to
 * production. Failing loudly at build time costs seconds; failing quietly
 * costs an afternoon.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, 'generated');

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

/** One emitted CSS custom property. */
type Variable = { readonly name: string; readonly value: string };

/** Grouped by the selector the variables are emitted under. */
type Block = { readonly selector: string; readonly comment: string; readonly variables: Variable[] };

const REFERENCE = /^\{([a-zA-Z0-9_.-]+)\}$/;

/* ------------------------------------------------------------------ *
 * Helpers                                                             *
 * ------------------------------------------------------------------ */

/** `fontSize` → `font-size`; `card-padding` stays as-is. */
function kebab(segment: string): string {
  return segment.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/** `['color','neutral','950']` → `--color-neutral-950` */
function varName(path: readonly string[]): string {
  return `--${path.map(kebab).join('-')}`;
}

/** Keys beginning with `$` are documentation, not tokens. */
function isCommentKey(key: string): boolean {
  return key.startsWith('$');
}

/** Accepts `unknown` because `noUncheckedIndexedAccess` widens every lookup
 * to `Json | undefined`, and a guard that cannot be handed one is useless. */
function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(fileName: string): JsonObject {
  const raw = readFileSync(join(HERE, fileName), 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (!isObject(parsed as Json)) {
    throw new Error(`${fileName} must contain a JSON object at its root.`);
  }
  return parsed as JsonObject;
}

/**
 * Walk a nested object, emitting one variable per leaf.
 *
 * @param prefix - path segments prepended to every emitted name.
 */
function flatten(node: JsonObject, prefix: readonly string[], into: Variable[]): void {
  for (const [key, value] of Object.entries(node)) {
    if (isCommentKey(key)) continue;
    const path = [...prefix, key];

    if (isObject(value)) {
      flatten(value, path, into);
    } else if (typeof value === 'string' || typeof value === 'number') {
      into.push({ name: varName(path), value: String(value) });
    } else {
      throw new Error(`Token "${path.join('.')}" must be a string or number.`);
    }
  }
}

/* ------------------------------------------------------------------ *
 * Build                                                               *
 * ------------------------------------------------------------------ */

const primitives = readJson('primitives.json');
const semantic = readJson('semantic.json');
const component = readJson('component.json');

const blocks: Block[] = [];

/* --- Tier 1 ------------------------------------------------------- */
const primitiveVars: Variable[] = [];
flatten(primitives, [], primitiveVars);

/* --- Tier 2: theme-dependent colour ------------------------------- */
function themeColorVars(themeKey: 'dark' | 'light'): Variable[] {
  const theme = semantic[themeKey];
  if (!isObject(theme)) throw new Error(`semantic.json is missing the "${themeKey}" theme.`);
  const out: Variable[] = [];
  flatten(theme, [], out);
  return out;
}

const darkVars = themeColorVars('dark');
const lightVars = themeColorVars('light');

/* --- Tier 2: shared typography ------------------------------------ */
const sharedRaw = semantic['shared'];
if (!isObject(sharedRaw)) throw new Error('semantic.json is missing the "shared" block.');
// Re-bound: narrowing on the original does not survive into `densityVars`.
const shared: JsonObject = sharedRaw;

const typographyVars: Variable[] = [];
const typography = shared['typography'];
if (isObject(typography)) flatten(typography, ['typography'], typographyVars);

/* --- Tier 2: density ---------------------------------------------- *
 * `layout.comfortable.gutter` collapses to `--layout-gutter`, emitted
 * once per density selector. Density is a runtime attribute (§8.4), so
 * the variable name must be stable across both. */
function densityVars(density: 'comfortable' | 'compact'): Variable[] {
  const layout = shared['layout'];
  if (!isObject(layout)) throw new Error('semantic.json is missing "shared.layout".');
  const scale = layout[density];
  if (!isObject(scale)) throw new Error(`semantic.json is missing "shared.layout.${density}".`);

  const out: Variable[] = [];
  for (const [key, value] of Object.entries(scale)) {
    if (isCommentKey(key)) continue;
    out.push({ name: varName(['layout', key]), value: String(value) });
  }
  return out;
}

const comfortableVars = densityVars('comfortable');
const compactVars = densityVars('compact');

/* --- Tier 2: pillar themes (ADR-0022) ------------------------------ */
type PillarTheme = { readonly pillar: string; readonly dark: Variable[]; readonly light: Variable[] };

function pillarThemes(): PillarTheme[] {
  const root = semantic['pillars'];
  if (!isObject(root)) throw new Error('semantic.json is missing the "pillars" block.');
  const dark = root['dark'];
  const light = root['light'];
  if (!isObject(dark) || !isObject(light)) {
    throw new Error('semantic.json "pillars" needs both a "dark" and a "light" block.');
  }
  const names = Object.keys(dark).filter((key) => !isCommentKey(key));
  return names.map((pillar) => {
    const darkTheme = dark[pillar];
    const lightTheme = light[pillar];
    if (!isObject(darkTheme) || !isObject(lightTheme)) {
      throw new Error(`Pillar "${pillar}" must be declared in both dark and light.`);
    }
    const darkOut: Variable[] = [];
    const lightOut: Variable[] = [];
    flatten(darkTheme, [], darkOut);
    flatten(lightTheme, [], lightOut);
    return { pillar, dark: darkOut, light: lightOut };
  });
}

const pillars = pillarThemes();

/*
 * A pillar may only remap tokens the base theme already has. A new name here
 * would exist inside a section and be undefined everywhere else, so a component
 * using it would render correctly in Gym and invisibly on Today.
 */
{
  const baseNames = new Set(darkVars.map((v) => v.name));
  const strays = pillars.flatMap(({ pillar, dark, light }) =>
    [...dark, ...light].filter((v) => !baseNames.has(v.name)).map((v) => `${pillar}: ${v.name}`),
  );
  if (strays.length > 0) {
    throw new Error(
      `Pillar themes declare ${String(strays.length)} token(s) the base theme does not have:\n` +
        strays.map((line) => `  • ${line}`).join('\n'),
    );
  }
}

/* --- Tier 3 ------------------------------------------------------- */
const componentVars: Variable[] = [];
const componentRoot = component['component'];
if (!isObject(componentRoot)) throw new Error('component.json is missing the "component" block.');
flatten(componentRoot, [], componentVars);

/* ------------------------------------------------------------------ *
 * Reference resolution + validation                                   *
 * ------------------------------------------------------------------ */

/** Every variable name that will exist at runtime. */
const declared = new Set<string>([
  ...primitiveVars.map((v) => v.name),
  ...darkVars.map((v) => v.name),
  ...lightVars.map((v) => v.name),
  ...typographyVars.map((v) => v.name),
  ...comfortableVars.map((v) => v.name),
  ...componentVars.map((v) => v.name),
]);

const danglingReferences: string[] = [];

function resolve(variable: Variable): Variable {
  const match = REFERENCE.exec(variable.value);
  if (!match) return variable;

  const target = varName((match[1] ?? '').split('.'));
  if (!declared.has(target)) {
    danglingReferences.push(`${variable.name}: ${variable.value} → ${target} (not declared)`);
  }
  return { name: variable.name, value: `var(${target})` };
}

const resolved = {
  primitives: primitiveVars, // tier 1 holds raw values only
  dark: darkVars.map(resolve),
  light: lightVars.map(resolve),
  typography: typographyVars.map(resolve),
  comfortable: comfortableVars.map(resolve),
  compact: compactVars.map(resolve),
  component: componentVars.map(resolve),
  pillars: pillars.map(({ pillar, dark, light }) => ({
    pillar,
    dark: dark.map(resolve),
    light: light.map(resolve),
  })),
};

if (danglingReferences.length > 0) {
  const detail = danglingReferences.map((line) => `  • ${line}`).join('\n');
  throw new Error(
    `Design tokens reference ${String(danglingReferences.length)} variable(s) that do not exist:\n${detail}\n\n` +
      'A dangling reference emits var(--typo) and renders as an invisible or default-coloured\n' +
      'element — a bug that looks like a design choice. Fix the reference or add the token.',
  );
}

/*
 * A token may not resolve to itself.
 *
 * This check exists because the absence of it shipped. Tier 1 declared
 * `color.data.1` and tier 2 declared `color.data-1`; the flattener turns both
 * into `--color-data-1`, both were emitted into `:root`, and the tier-2 one won
 * — reading `var(--color-data-1)`. A custom property that references itself is
 * a cycle, which CSS treats as invalid at computed-value time, so **every chart
 * series in the dark theme rendered with no colour at all**.
 *
 * Nothing caught it. The dangling-reference check above passed, because the
 * name it pointed at genuinely existed — it was simply the same name. The
 * stylesheet audit passed for the same reason. And no test asserts what colour
 * a chart line is, because that is exactly the kind of thing you verify by
 * looking, and looking is what nobody had done in dark mode.
 *
 * A collision between two tiers is the only way to produce this, so checking
 * self-reference is sufficient and cheap.
 */
const selfReferential = [
  resolved.primitives,
  resolved.dark,
  resolved.light,
  resolved.typography,
  resolved.comfortable,
  resolved.compact,
  resolved.component,
  ...resolved.pillars.flatMap(({ dark, light }) => [dark, light]),
]
  .flat()
  .filter((v) => v.value === `var(${v.name})`);

if (selfReferential.length > 0) {
  const detail = selfReferential.map((v) => `  • ${v.name}`).join('\n');
  throw new Error(
    `${String(selfReferential.length)} token(s) resolve to themselves:\n${detail}\n\n` +
      'Two tiers declared names that flatten to the same variable, so one overwrote the\n' +
      'other with a reference to itself. A self-referential custom property is a cycle and\n' +
      'is invalid at computed-value time — the element renders with no value, silently.\n' +
      'Rename one of the colliding groups.',
  );
}

/* ------------------------------------------------------------------ *
 * Emit CSS                                                            *
 * ------------------------------------------------------------------ */

blocks.push(
  {
    selector: ':root',
    comment: 'TIER 1 — primitives, plus TIER 2 dark semantics (light is remapped below)',
    variables: [...resolved.primitives, ...resolved.dark, ...resolved.typography],
  },
  {
    selector: "[data-theme='light']",
    comment: 'TIER 2 — light semantic overrides',
    variables: resolved.light,
  },
  {
    /*
     * Both selectors, and the attribute one is load-bearing.
     *
     * This was `:root` alone, which made `[data-density='comfortable']` a
     * selector that did not exist — only the compact scale had an attribute
     * form. Anything that tried to pin comfortable density on a subtree
     * therefore declared nothing, and the compact values on `<html>` inherited
     * straight through it.
     *
     * That is not hypothetical. The gym session logger pins comfortable
     * (`SessionLoggerScreen.tsx`) specifically to hold controls at 44px,
     * because compact drops `--layout-control-height` to 40px and §8.13 calls
     * 44px non-negotiable for gym use. The pin was inert, so under compact the
     * screen shipped exactly the violation its own comment said it prevented.
     *
     * A scale that can be set globally but not locally is half a feature.
     */
    selector: ":root, [data-density='comfortable']",
    comment: 'TIER 2 — density: comfortable (default, §8.4)',
    variables: resolved.comfortable,
  },
  {
    selector: "[data-density='compact']",
    comment: 'TIER 2 — density: compact',
    variables: resolved.compact,
  },
  {
    selector: ':root',
    comment: 'TIER 3 — component contracts. The only tier a component may reference.',
    variables: resolved.component,
  },
);

/*
 * Pillar themes: each section remaps the accent on the element that carries
 * `data-pillar` (the page's <main>, a tile, a nav dot).
 *
 * `:root:not([data-pillar-themes='off'])` is Calm mode — one attribute on
 * <html> turns every section theme off, in CSS, before any script runs.
 * The light selectors carry one more attribute than the dark ones, so light
 * wins whenever both match.
 */
for (const { pillar, dark, light } of resolved.pillars) {
  blocks.push(
    {
      selector: `:root:not([data-pillar-themes='off']) [data-pillar='${pillar}']`,
      comment: `TIER 2 — pillar theme: ${pillar} (dark)`,
      variables: dark,
    },
    {
      selector: `:root[data-theme='light']:not([data-pillar-themes='off']) [data-pillar='${pillar}']`,
      comment: `TIER 2 — pillar theme: ${pillar} (light)`,
      variables: light,
    },
  );
}

/*
 * Tier 3 again, on every themed subtree. A custom property's `var()` is
 * resolved on the element that declares it, so the component contracts above
 * are fixed to the root accent by the time they inherit into <main>. Declaring
 * them again here makes them resolve against the section's accent instead.
 */
blocks.push({
  selector: '[data-pillar]',
  comment: 'TIER 3 — component contracts, re-resolved inside a pillar theme',
  variables: resolved.component,
});

function renderCss(): string {
  const header = [
    '/*',
    ' * GENERATED FILE — DO NOT EDIT.',
    ' *',
    ' * Source: src/tokens/{primitives,semantic,component}.json',
    ' * Regenerate: pnpm tokens:build',
    ' *',
    ' * Blueprint §8.1 — three-tier token architecture.',
    ' * A component may only reference TIER 3.',
    ' */',
    '',
  ].join('\n');

  const body = blocks
    .map((block) => {
      const lines = block.variables.map((v) => `  ${v.name}: ${v.value};`).join('\n');
      return `/* ${block.comment} */\n${block.selector} {\n${lines}\n}`;
    })
    .join('\n\n');

  /*
   * The server renders `data-theme="system"` and a script in <head> replaces it
   * with the resolved theme before the first paint. Where that script cannot run
   * (the pre-cached offline page has no nonce) this still follows the device.
   */
  const light = resolved.light.map((v) => `    ${v.name}: ${v.value};`).join('\n');
  const system = `/* TIER 2 — the device's theme, before or without the script */\n@media (prefers-color-scheme: light) {\n  [data-theme='system'] {\n${light}\n  }\n}`;

  return `${header}\n${body}\n\n${system}\n`;
}

/* ------------------------------------------------------------------ *
 * Emit TypeScript                                                     *
 * ------------------------------------------------------------------ */

function renderTs(): string {
  const names = [...declared].sort();
  const union = names.map((name) => `  | '${name}'`).join('\n');

  const cssVarEntries = names.map((name) => `  '${name}': 'var(${name})',`).join('\n');

  return [
    '/**',
    ' * GENERATED FILE — DO NOT EDIT.',
    ' *',
    ' * Source: src/tokens/{primitives,semantic,component}.json',
    ' * Regenerate: pnpm tokens:build',
    ' */',
    '',
    '/** Every design token that exists at runtime. */',
    'export type TokenName =',
    union,
    '  ;',
    '',
    '/** Token name → `var(--token)`, for inline styles and chart configuration. */',
    'export const cssVar = {',
    cssVarEntries,
    '} as const satisfies Record<TokenName, string>;',
    '',
    '/** Theme identifiers. The device chooses by default (ADR-0023). */',
    "export const THEMES = ['dark', 'light'] as const;",
    'export type Theme = (typeof THEMES)[number];',
    '',
    '/** Density identifiers. Comfortable is the default (§8.4). */',
    "export const DENSITIES = ['comfortable', 'compact'] as const;",
    'export type Density = (typeof DENSITIES)[number];',
    '',
    '/** Section themes, applied with `data-pillar` (ADR-0022). */',
    `export const PILLARS = [${resolved.pillars.map(({ pillar }) => `'${pillar}'`).join(', ')}] as const;`,
    'export type Pillar = (typeof PILLARS)[number];',
    '',
    '/** Chart series tokens, in the order a categorical scale should consume them. */',
    'export const DATA_SERIES_TOKENS = [',
    "  '--color-data-1',",
    "  '--color-data-2',",
    "  '--color-data-3',",
    "  '--color-data-4',",
    "  '--color-data-5',",
    "  '--color-data-6',",
    '] as const satisfies readonly TokenName[];',
    '',
  ].join('\n');
}

/* ------------------------------------------------------------------ *
 * Write                                                               *
 * ------------------------------------------------------------------ */

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'tokens.css'), renderCss(), 'utf8');
writeFileSync(join(OUT_DIR, 'tokens.ts'), renderTs(), 'utf8');

auditStylesheets();

const total = declared.size;
process.stdout.write(
  `✓ design tokens — ${String(total)} variables across 3 tiers → src/tokens/generated/\n`,
);

/* ------------------------------------------------------------------ *
 * Stylesheet audit                                                    *
 * ------------------------------------------------------------------ */

/**
 * Fail the build on a `var(--name)` in a stylesheet that no token declares.
 *
 * The reference validation above only ever saw JSON → JSON. That covered the
 * tokens referring to each other and left the far larger surface — the ~270
 * `var()` calls in the stylesheets that actually consume them — unchecked. Five
 * dangling references survived in that blind spot, and the symptoms are exactly
 * what the header warns about: `.nos-protocol__dot--unknown` resolved its
 * background to nothing and rendered invisible, and the sign-in shell's
 * background referenced `--color-bg-base`, a token that has never existed in
 * any tier, so the auth page had no background at all.
 *
 * Neither looked like a bug. They looked like a design choice.
 *
 * A locally-scoped custom property is legitimate — `shell.css` defines
 * `--hairline` on a selector and consumes it three rules later — so anything
 * the file declares itself counts as declared. What cannot be legitimate is a
 * name that appears in no token and in no stylesheet.
 */
function auditStylesheets(): void {
  const files = ['base.css', 'components.css'];
  const sources = files.map((file) => ({
    file,
    css: readFileSync(join(HERE, '..', 'styles', file), 'utf8'),
  }));

  /* `var(--name` — the opening is enough; the fallback and close do not matter. */
  const USAGE = /var\(\s*(--[a-zA-Z0-9_-]+)/g;
  /* `--name:` at the start of a declaration, i.e. a local definition. */
  const DEFINITION = /(?:^|[;{]\s*)(--[a-zA-Z0-9_-]+)\s*:/g;

  /*
   * Definitions are pooled across the package, not scoped per file.
   *
   * `base.css` owns the motion layer — it maps `--duration-*` onto
   * `--motion-duration-*` so that reduced motion is implemented once (§8.6) —
   * and `components.css` is its main consumer. Checking each file in isolation
   * would report that indirection as broken, which would make the audit
   * something to silence rather than something to trust.
   */
  const locals = new Set<string>();
  for (const { css } of sources) {
    for (const [, name = ''] of css.matchAll(DEFINITION)) locals.add(name);
  }

  /**
   * Variables supplied at runtime by something outside this package.
   *
   * Each is set by a real owner, just not by the token build, so the audit
   * cannot see the definition. Listing them explicitly keeps the check strict:
   * a typo in one of these names still fails, because the typo will not match.
   */
  const EXTERNAL = new Set<string>([
    /* Radix Toast writes this during a swipe gesture. */
    '--radix-toast-swipe-move-x',
    /* The app shell owns its own geometry; `shell.css` declares this one. */
    '--app-bottom-nav-height',
    /* Set per element by the caller, from `seriesColorVar()`. */
    '--life-span-colour',
  ]);

  const unknown: string[] = [];

  for (const { file, css } of sources) {
    const seen = new Set<string>();
    for (const [, name = ''] of css.matchAll(USAGE)) {
      if (declared.has(name) || locals.has(name) || EXTERNAL.has(name) || seen.has(name)) continue;
      seen.add(name);
      unknown.push(`${file}: var(${name})`);
    }
  }

  if (unknown.length === 0) return;

  const detail = unknown.map((line) => `  • ${line}`).join('\n');
  throw new Error(
    `${String(unknown.length)} stylesheet reference(s) point at variables that do not exist:\n${detail}\n\n` +
      'An undefined custom property makes the whole declaration invalid at computed-value\n' +
      'time, so the element renders transparent, unstyled, or inherits — silently.',
  );
}
