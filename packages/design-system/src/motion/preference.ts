'use client';

/**
 * Motion preference, for the few things CSS cannot gate.
 *
 * Durations and travel are already collapsed in `base.css` under
 * `[data-motion='reduced']` and `prefers-reduced-motion`, and a component that
 * only transitions CSS properties needs nothing from here. This module is for
 * motion started from script — a navigation transition, a celebration burst, a
 * vibration — where the question "may I move?" has to be asked in JavaScript.
 *
 * It reads the same root attributes `AppearanceProvider` writes, so there is
 * still one source of truth:
 *
 * - `data-motion`: `reduced` | `full` | absent (follow the system).
 * - `data-pillar-themes`: `off` is the Calm setting, which also turns off
 *   celebrations (ADR-0022).
 */

import { useSyncExternalStore } from 'react';

export type MotionPreference = {
  /** Transforms and timed animation are allowed. */
  readonly motion: boolean;
  /** Celebratory flourishes are allowed: motion is on and Calm is off. */
  readonly celebrations: boolean;
};

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

/** The answer when there is no DOM to ask: assume the quieter option. */
export const SERVER_MOTION_PREFERENCE: MotionPreference = { motion: false, celebrations: false };

/**
 * Pure resolution, so it can be tested without a browser.
 *
 * An explicit app setting wins over the system query in both directions,
 * matching the CSS in `base.css`.
 */
export function resolveMotionPreference(
  motionSetting: string | undefined,
  pillarThemes: string | undefined,
  systemPrefersReduced: boolean,
): MotionPreference {
  const motion =
    motionSetting === 'reduced' ? false : motionSetting === 'full' ? true : !systemPrefersReduced;
  return { motion, celebrations: motion && pillarThemes !== 'off' };
}

export function readMotionPreference(): MotionPreference {
  if (typeof document === 'undefined') return SERVER_MOTION_PREFERENCE;
  const root = document.documentElement;
  return resolveMotionPreference(
    root.dataset['motion'],
    root.dataset['pillarThemes'],
    window.matchMedia(REDUCED_QUERY).matches,
  );
}

/* useSyncExternalStore needs a stable snapshot, so cache by the two flags. */
let cached: MotionPreference = SERVER_MOTION_PREFERENCE;
function snapshot(): MotionPreference {
  const next = readMotionPreference();
  if (next.motion !== cached.motion || next.celebrations !== cached.celebrations) cached = next;
  return cached;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_QUERY);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion', 'data-pillar-themes'],
  });
  query.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    query.removeEventListener('change', onChange);
  };
}

/** The current preference, updating when the setting or the system changes. */
export function useMotionPreference(): MotionPreference {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER_MOTION_PREFERENCE);
}

/**
 * A short vibration on devices that support it, and only when motion is
 * allowed. A tap that buzzes is motion too; someone who has asked for less
 * movement has not asked for a phone that shakes.
 */
export function haptic(pattern: number | readonly number[] = 12): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!readMotionPreference().motion) return;
  navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern]);
}
