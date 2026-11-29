/** `/life/goals` — §3.2, §4.10. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { GoalsScreen } from '@/features/goals';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadGoals } from '@/lib/platform/goals';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Goals · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function GoalsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Goals" permission="observation:read" />;

  const overview = await loadGoals(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Goals" description="Am I moving toward what I said mattered?">
      {overview.ok ? <GoalsScreen overview={overview.value} /> : <ErrorState title="Could not read your goals" description="Every goal, its target and its history are unchanged, and nothing is recalculated by opening this page. This is the read that failed." />}
    </PageContainer>
  );
}
