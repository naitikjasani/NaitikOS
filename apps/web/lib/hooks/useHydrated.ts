'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = (): (() => void) => () => undefined;

/**
 * False during server render and hydration, true after.
 *
 * The query cache is restored from storage before Suspense boundaries hydrate,
 * so a component that renders cached query data on its first client pass can
 * disagree with the HTML the server sent (which had no data) — React error
 * #418. Render the loading state until this is true.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
