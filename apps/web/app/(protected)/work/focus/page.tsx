/** `/work/focus` — §3.2, §4.8. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { FocusScreen } from '@/features/work';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadFocus } from '@/lib/platform/learning';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Focus · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function FocusPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Focus" permission="observation:read" />;

  const board = await loadFocus(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Focus"
      description="Deep-work sessions, and when in the day they actually happen."
    >
      {board.ok ? (
        <FocusScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read your focus sessions" description="Every session already recorded is still recorded, including one left running. This failed while reading them back, not while writing them." />
      )}
    </PageContainer>
  );
}
