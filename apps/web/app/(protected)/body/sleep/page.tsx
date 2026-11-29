/** `/body/sleep` — §3.2, §4.6. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { SleepScreen } from '@/features/sleep';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadSleep } from '@/lib/platform/sleep';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Sleep · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function SleepPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Sleep" permission="observation:read" />;

  const board = await loadSleep(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Sleep"
      description="Am I recovering? Duration, quality, timing, consistency and disturbances — and nothing about why."
    >
      {board.ok ? (
        <SleepScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read your sleep record" description="Every night already recorded is still recorded — duration, timing, quality and disturbances are untouched. This is a read that failed, and reloading usually resolves it." />
      )}
    </PageContainer>
  );
}
