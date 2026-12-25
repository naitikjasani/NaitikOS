'use client';

/**
 * Shown on every page of the demo deployment (lib/demo/mode.ts), above the
 * page and beside the sync banner, so nobody mistakes the sample record for a
 * real one or wonders why their changes are gone tomorrow.
 *
 * One line, because it repeats on every page, and dismissible for the rest of
 * the visit: someone who has read it once does not need it above every chart.
 */

import { useSyncExternalStore, type ReactNode } from 'react';
import { Badge, IconButton, Text } from '@naitikos/design-system';

const SOURCE_URL = 'https://github.com/naitikjasani/NaitikOS';
const DISMISSED_KEY = 'ekayu.demo-banner.dismissed';

const CHANGED_EVENT = 'ekayu:demo-banner';

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    // Storage can be unavailable (private mode); the banner simply stays.
    return false;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

function dismiss(): void {
  try {
    window.sessionStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // As above: without storage there is nowhere to remember the choice.
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

export function DemoBanner(): ReactNode {
  // The server cannot see sessionStorage, so it always renders the banner and
  // the client hides it after hydration if it was dismissed earlier.
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => false);

  if (dismissed) return null;

  return (
    <div className="demo-banner" role="note" aria-label="Demo">
      <Badge tone="neutral">Demo</Badge>
      <Text role="body-sm" tone="secondary" className="demo-banner__text">
        Sample data for a fictional person. Try anything; nothing is kept.{' '}
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="nos-inline-link">
          See how it&apos;s built
        </a>
      </Text>
      <IconButton icon="nav.close" label="Hide this notice" size="sm" onClick={dismiss} />
    </div>
  );
}
