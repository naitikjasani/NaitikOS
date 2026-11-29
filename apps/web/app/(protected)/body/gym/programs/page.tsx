/** `/body/gym/programs` — §4.1's program definition and adherence. */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { ProgramsScreen } from '@/features/gym';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadPrograms } from '@/lib/platform/programs';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Programs · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ProgramsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Programs" permission="observation:read" />;

  const board = await loadPrograms(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Programs"
      description="A plan your training is measured against — never a schedule that decides you missed something."
    >
      {board.ok ?
        <ProgramsScreen board={board.value} />
      : <ErrorState title="Could not read the programs" description="Nothing starts, advances or resets by opening this page. Your programs and every set logged against them are unchanged — this is a read that failed." />}
    </PageContainer>
  );
}
