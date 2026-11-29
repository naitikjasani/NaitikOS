'use client';

/** Browser-side namespace for content that belongs to the signed-in account. */
let currentAccountScope = 'legacy';

export function setLocalAccountScope(subjectId: string): void {
  if (!subjectId.trim()) throw new Error('A local account scope requires a subject id.');
  currentAccountScope = subjectId;
}

export function getLocalAccountScope(): string {
  return currentAccountScope;
}

/** Keep the original owner keys so their existing local data remains available. */
export function accountStorageKey(base: string): string {
  return currentAccountScope === 'legacy' ? base : `${base}.${encodeURIComponent(currentAccountScope)}`;
}
