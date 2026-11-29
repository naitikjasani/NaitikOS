/** `/work/tasks` — §3.2, §4.8. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { TaskBoardScreen } from '@/features/work';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTaskBoard } from '@/lib/platform/work';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Tasks · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TasksPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Tasks" permission="observation:read" />;

  const board = await loadTaskBoard(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Tasks" description="Deliberately minimal. Here for linkage, not for management.">
      {board.ok ? (
        <TaskBoardScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read your tasks" description="No task was created, completed or dropped. The board failed to load; the tasks behind it are unchanged." />
      )}
    </PageContainer>
  );
}
