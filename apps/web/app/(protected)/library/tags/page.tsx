/** `/library/tags` — the controlled tag vocabulary (§3.2, §9.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { TagVocabularyScreen } from '@/features/library';
import { requireServerPermission } from '@/lib/auth/session';
import { loadTagVocabulary } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Tags · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TagVocabularyPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Tags" permission="observation:read" />;

  /*
   * No database handle. `loadTagVocabulary` reads nothing — the tag tables have
   * no repository — so passing one would advertise a query that does not
   * happen. `force-dynamic` stays, so that the day the loader does read, this
   * page needs no other change.
   */
  const board = loadTagVocabulary();

  return (
    <PageContainer
      title="Tags"
      description="The controlled vocabulary applied across every domain, so that 'everything tagged travel' is one query."
    >
      {board.ok ? (
        <TagVocabularyScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read the tag vocabulary" description="The vocabulary is unchanged and everything already tagged keeps its tags. Only this view of the list failed to load." />
      )}
    </PageContainer>
  );
}
