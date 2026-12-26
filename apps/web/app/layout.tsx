/**
 * Root layout.
 *
 * §6.2: "`app/` contains routing and nothing else." This is the document, the
 * pre-paint theme stamp, and the two providers that must wrap everything.
 */

import { headers } from 'next/headers';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { ToastProvider, TooltipProvider } from '@naitikos/design-system';

import { AppearanceProvider, ThemeScript } from '@/lib/providers/AppearanceProvider';
import { LinkProvider } from '@/lib/providers/LinkProvider';
import { ServiceWorkerRegistrar } from '@/lib/offline/ServiceWorkerRegistrar';
import { clientEnv } from '@/lib/env';
import { NONCE_HEADER } from '@/proxy';

import '../styles/globals.css';
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from '@/lib/platform/theme-colors';

/**
 * The one font file on the critical path.
 *
 * Named here rather than inlined below so the preload and the `@font-face` in
 * `styles/fonts.css` are obviously the same URL. They must byte-match: a
 * preload the font loader does not then request is a wasted round trip *and* a
 * console warning, and it is exactly the kind of thing a rename breaks
 * silently.
 */
const SANS_LATIN_WOFF2 = '/fonts/inter-latin-wght-normal.woff2';

export const metadata: Metadata = {
  /*
   * Every `metadata` URL — icons, manifest, `openGraph` — is resolved against
   * this. Without it Next emits relative hrefs and logs a warning on each
   * render; more importantly the iOS home-screen installer and the Android
   * install prompt both want absolute icon URLs. `NEXT_PUBLIC_SITE_URL` is
   * already validated as a full origin in `lib/env.ts` and is already the
   * authority for cookie scheme and WebAuthn origin, so taking the base from
   * anywhere else would create a second opinion about where this app lives.
   */
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_SITE_URL),
  /*
   * A title template, because roughly twenty route segments hand-write
   * `'… · Ekayu'` as a literal. Hand-written suffixes are how one page ends up
   * `'Gym - Ekayu'` and the tab strip stops looking like one product; with a
   * template a segment states only its own name and the separator is decided
   * once. Existing pages are untouched by this change — `absolute` is what
   * their full strings resolve to — so the template is available for them to
   * adopt without any of them breaking in the meantime.
   */
  title: { default: 'Ekayu', template: '%s · Ekayu' },
  description: 'A personal operating system. One substrate, many lenses.',
  // P7: never indexed. A crawler confirming the account exists is step one.
  robots: { index: false, follow: false, nocache: true },
  applicationName: 'Ekayu',
  appleWebApp: {
    capable: true,
    title: 'Ekayu',
    /*
     * `black-translucent`, not `default`.
     *
     * `default` paints a light status bar — dark glyphs on white — and §8.7
     * makes dark the default theme, so an installed app opened on iOS showed
     * black-on-white time and battery sitting directly above a near-black
     * surface. Worse in combination with `viewportFit: 'cover'` below: the
     * viewport already extends under the status bar, so the white strip was
     * drawn over the app's own background rather than beside it.
     *
     * `black-translucent` lets the app's surface show through and renders the
     * glyphs light, which is the only value consistent with a dark default and
     * an edge-to-edge viewport.
     */
    statusBarStyle: 'black-translucent',
  },
  /*
   * ## Why `apple-touch-icon` is listed separately from the manifest icons
   *
   * iOS does not read the manifest's `icons` array when adding to the home
   * screen. It looks for `<link rel="apple-touch-icon">`, and failing that it
   * screenshots the page — so before this, installing on iPhone produced a
   * thumbnail of whatever was on screen at the time, usually a half-rendered
   * sign-in form.
   *
   * That is not cosmetic. `manifest.ts` records §5.9: on iOS, Web Push
   * requires the PWA to be installed to the home screen, and the Daily Close
   * reminder is the one notification the ritual depends on. An install that
   * looks like a mis-saved bookmark is an install that gets deleted, and
   * deleting it takes the reminder with it.
   *
   * 180×180 is the size iOS actually wants (@3x for the 60pt home-screen
   * slot); anything else is resampled. Derived from `icon-512.png` and
   * deliberately opaque — iOS composites an alpha channel against black and
   * then applies its own corner mask, so a transparent icon loses its corners
   * twice.
   */
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32', type: 'image/x-icon' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Zoom is NOT disabled. §8.13 requires layout to survive 200% zoom, and
  // `maximumScale: 1` is an accessibility failure that also breaks that.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: THEME_COLOR_DARK },
    { media: '(prefers-color-scheme: light)', color: THEME_COLOR_LIGHT },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }): Promise<ReactNode> {
  // The per-request CSP nonce, set by the proxy. Required on the inline theme
  // script — §5.14's CSP forbids `unsafe-inline`, so an unnonced script is
  // silently blocked and the theme flashes.
  const nonce = (await headers()).get(NONCE_HEADER) ?? '';

  /*
   * The interface font, fetched in parallel with the stylesheet instead of
   * after it.
   *
   * §8.3 names Inter Variable as the interface face and `base.css` puts it on
   * `body`, so first paint is a whole screen of it. Without a preload the
   * browser cannot know the file exists until it has downloaded and parsed
   * `globals.css` and found a rule that needs the face — a serialised second
   * round trip, during which every word on screen is drawn in the system
   * fallback and then re-drawn, with the reflow that implies. `ThemeScript` stamps `data-theme` before paint, so there is
   * no white flash to hide the swap behind: it is the most visible thing on the
   * screen.
   *
   * Exactly one file, not eight. The serif appears only inside journal and
   * review prose, the mono only on IDs and codes; neither is above the fold on
   * any route, and `unicode-range` means the `latin-ext` cuts are usually never
   * requested at all. Preloading the whole family set would put ~370 KB on the
   * critical path in order to make ~47 KB arrive sooner, which is the failure
   * mode `preload` is most often used to cause.
   *
   * `crossOrigin` is required even though the file is same-origin: fonts are
   * always fetched in CORS mode, and a preload without it does not match the
   * font loader's request, so the file is downloaded twice and the preload is
   * worse than none.
   *
   * `preload()` rather than a `<link>` in `<head>`: React 19 hoists link
   * elements into the head *and* leaves them in place, which emitted the tag
   * twice. Harmless — the browser dedupes by href — but two identical preloads
   * in `view-source` is the sort of thing someone later fixes by deleting the
   * wrong one.
   */
  preload(SANS_LATIN_WOFF2, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });

  return (
    // `suppressHydrationWarning` because ThemeScript mutates these attributes
    // before React hydrates. It is scoped to <html> and covers exactly that.
    <html lang="en-GB" data-theme="system" data-density="comfortable" suppressHydrationWarning>
      <head>
        {/* Preloaded above by `preload()`, not by a `<link>` element here. */}
        <ThemeScript nonce={nonce} />
      </head>
      <body>
        <AppearanceProvider>
          <TooltipProvider>
            <LinkProvider>
              <ToastProvider>{children}</ToastProvider>
            </LinkProvider>
            {/*
              Mounted in the root layout rather than the protected one: the
              offline shell has to be cached before sign-in, or a signed-out
              visitor with no signal gets the browser's error page instead of
              this app's.
            */}
            <ServiceWorkerRegistrar />
          </TooltipProvider>
        </AppearanceProvider>
      </body>
    </html>
  );
}
