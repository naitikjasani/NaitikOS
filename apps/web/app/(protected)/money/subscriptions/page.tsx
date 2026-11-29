/** `/money/subscriptions` — §3.2, §4.9. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { SubscriptionsScreen } from '@/features/money';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadSubscriptions } from '@/lib/platform/money';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Subscriptions · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function SubscriptionsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Subscriptions" permission="observation:read" />;

  const board = await loadSubscriptions(await getDb());

  return (
    <PageContainer
      title="Subscriptions"
      description="Recurring commitments. The question is not what you pay for — it is what you have stopped noticing."
    >
      {board.ok ? (
        <SubscriptionsScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read your subscriptions" description="No subscription was renewed, cancelled or repriced by this. The register is unchanged and only this view of it failed." />
      )}
    </PageContainer>
  );
}
