'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

import { readMotionPreference } from '@naitikos/design-system';

import { useNavigationStore } from '@/lib/stores/navigation.store';
import { QuickCapture, SyncBanner } from '@/features/capture';
import { CommandPalette } from './CommandPalette';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import { SettingsDrawer } from './SettingsDrawer';
import { TopBar } from './TopBar';
import { pillarForPath } from '@/lib/theme/pillar';

/**
 * The application shell.
 *
 * Responsive by layout rather than by branching: the sidebar and the mobile tab
 * bar are both always rendered, and CSS decides which is visible. Two
 * consequences worth stating.
 *
 * Rendering both means no layout shift when the viewport crosses a breakpoint,
 * and no JavaScript-measured width — which would be wrong on first paint and
 * would break with the viewport resized before hydration.
 *
 * §8.4's "mobile-first without qualification" is honoured the other way round
 * from how it usually is: the mobile layout is the unqualified default and
 * everything else is progressive enhancement. Three bands — a phone with a
 * bottom tab bar, a tablet with an icon rail from `md`, a desktop with a
 * labelled rail from `lg`. Exactly one of the two navigation regions is
 * displayed at any width, so the two `aria-label="Primary"` landmarks are never
 * both in the accessibility tree. There is no `max-width` query anywhere in the
 * shell.
 */

export type AppShellProps = {
  readonly children: ReactNode;
  /** Rendered in the top bar and the profile menu. */
  readonly account: { readonly email: string; readonly role: string; readonly name: string | null };
  /** The profile's IANA zone — what a captured observation is stamped with (§5.3). */
  readonly zone: string;
  /** Shown above every page. The demo deployment's notice; absent otherwise. */
  readonly banner?: ReactNode;
};

export function AppShell({ children, account, zone, banner }: AppShellProps): ReactNode {
  const pathname = usePathname();
  const closeAllOverlays = useNavigationStore((state) => state.closeAllOverlays);
  const toggleCommandPalette = useNavigationStore((state) => state.toggleCommandPalette);
  const endNavigation = useNavigationStore((state) => state.endNavigation);
  const recordVisit = useNavigationStore((state) => state.recordVisit);

  const mainRef = useRef<HTMLElement>(null);

  /**
   * Everything that happens when the route changes.
   *
   * ## Closing transient surfaces
   *
   * Without this, opening the palette, navigating, and landing on a new page
   * leaves the palette open over unrelated content. It is the most common shell
   * bug and it only appears once routing actually works, which is late.
   *
   * The first run is skipped. Nothing can be open on mount, so the call was
   * always a no-op — except in the one case where it was not: a deep link
   * arriving at `/today?capture=mood` has the sheet opened by a child effect,
   * and child effects run before the parent's. Clearing overlays on mount would
   * therefore close the sheet the URL asked for, before the first paint, and
   * leave the operator on `/today` with no explanation.
   *
   * ## Focus
   *
   * §8.13 wants a logical tab order, and after a client-side navigation there
   * is no such thing by default: focus stays on the link that was clicked, so
   * the next Tab continues *through the navigation* rather than into the page
   * that just arrived. Moving focus to `#main` is the fix, and it is guarded —
   * focus is only taken when it currently sits in a navigation region or
   * nowhere, so a route change triggered while the operator is typing in a form
   * or working inside a sheet does not yank them out of it.
   *
   * `preventScroll` because Next has already restored the scroll position by
   * this point and refocusing must not undo that.
   *
   * ## The arrival
   *
   * The new page settles in: a short fade and a 6px rise, over
   * `--motion-duration-normal`. It answers the click, so it runs only after a
   * navigation, never on first load, and not at all when motion is reduced.
   * It moves the page, never the data in it (§8.6).
   */
  const navigated = useRef(false);
  useEffect(() => {
    recordVisit(pathname);
    endNavigation();

    if (!navigated.current) {
      navigated.current = true;
      return;
    }
    closeAllOverlays();

    const focused = document.activeElement;
    const isSpentFocus =
      focused === null || focused === document.body || focused.closest('[data-shell-nav]') !== null;
    if (isSpentFocus) mainRef.current?.focus({ preventScroll: true });

    const main = mainRef.current;
    if (main !== null && typeof main.animate === 'function' && readMotionPreference().motion) {
      const style = getComputedStyle(main);
      const duration = Number.parseFloat(style.getPropertyValue('--motion-duration-normal')) || 250;
      main.animate(
        [
          { opacity: 0.4, translate: '0 6px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration, easing: style.getPropertyValue('--motion-ease-out').trim() || 'ease-out' },
      );
    }
  }, [pathname, closeAllOverlays, endNavigation, recordVisit]);

  /**
   * ⌘K / Ctrl+K.
   *
   * Registered once here rather than inside the palette, because the palette is
   * unmounted while closed and cannot listen for the key that opens it.
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleCommandPalette();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [toggleCommandPalette]);

  return (
    // `data-pillar` puts the whole shell in the page's section theme
    // (ADR-0022): the page, the search field's focus ring and the capture
    // button all take the section's accent. Each sidebar link carries its own.
    <div className="app-shell" data-pillar={pillarForPath(pathname) ?? undefined}>
      {/* First tab stop on every page (§8.13). */}
      <a className="nos-skip-link" href="#main">
        Skip to content
      </a>

      <Sidebar />

      <div className="app-shell__main">
        <TopBar account={account} />

        {/*
          `id="main"` is the skip-link target and `tabIndex={-1}` makes it
          focusable programmatically — without it, the skip link moves the
          viewport but not focus, and a keyboard user's next Tab returns them to
          the navigation they were trying to skip.
        */}
        <main id="main" ref={mainRef} className="app-shell__content" tabIndex={-1}>
          {/*
            The unsynced banner sits above the page rather than inside it, and
            that placement is the requirement rather than a layout choice: §5.7
            wants the state "visible", which means visible on whatever route the
            operator happens to be on when a drain starts failing.
          */}
          {banner}
          <SyncBanner />
          {children}
        </main>
      </div>

      <MobileNav />

      {/* Overlays live at the shell level so they are not unmounted by a route
          change mid-transition, and so their portals sit above everything. */}
      <CommandPalette />
      <SettingsDrawer />

      {/*
        §3.3(4): "Quick capture is global... Capture must never require
        navigation." Mounted at the shell so its keyboard chord is live on every
        route and its sheet opens over whatever is already on screen.
      */}
      <QuickCapture zone={zone} />
    </div>
  );
}
