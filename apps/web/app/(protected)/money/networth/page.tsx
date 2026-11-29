/** `/money/networth` — §3.2, §4.9. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageContainer } from '@/components/shell';
import { NetWorthScreen } from '@/features/money';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadNetWorth } from '@/lib/platform/money';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Net worth · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function NetWorthPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Net worth" permission="observation:read" />;

  const db = await getDb();

  return (
    <PageContainer
      title="Net worth"
      description="Built from balances that were read, never from balances that were computed."
    >
      <Suspense fallback={<LoadingState rows={5} label="Loading net worth" />}>
        <BudgetedRead
          label="money.networth"
          read={() => loadNetWorth(db, DEFAULT_PROFILE_ZONE)}
          title="Could not read your net worth"
          description="Every balance this is built from was read rather than computed, and all of them are still stored. §8.9 holds: a figure that could not be read is shown as missing rather than estimated from the last one."
        >
          {(board) => <NetWorthScreen board={board} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
