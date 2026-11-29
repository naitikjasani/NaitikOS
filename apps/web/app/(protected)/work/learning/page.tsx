/** `/work/learning` — §3.2, §4.8. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { LearningScreen } from '@/features/work';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadLearning } from '@/lib/platform/learning';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Learning · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function LearningPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Learning" permission="observation:read" />;

  const board = await loadLearning(await getDb());

  return (
    <PageContainer title="Learning" description="Queue, progress, and what actually stuck.">
      {board.ok ? (
        <LearningScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read your learning record" description="What you are reading, what is queued and what you put down are all still recorded. Only this view of them failed." />
      )}
    </PageContainer>
  );
}
