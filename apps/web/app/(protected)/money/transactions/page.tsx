/** `/money/transactions` — §3.2, §4.9. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageContainer } from '@/components/shell';
import { TransactionsScreen } from '@/features/money';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTransactions } from '@/lib/platform/money';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Transactions · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TransactionsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Transactions" permission="observation:read" />;

  const db = await getDb();

  return (
    <PageContainer
      title="Transactions"
      description="Import a statement instead of typing rows. Re-importing a statement is a no-op, not a double count."
    >
      <Suspense fallback={<LoadingState rows={8} label="Loading transactions" />}>
        <BudgetedRead
          label="money.transactions"
          read={() => loadTransactions(db, DEFAULT_PROFILE_ZONE)}
          title="Could not read your transactions"
          description="Every transaction is still recorded, unchanged. Nothing is imported, matched or recategorised by loading this page — the read is what failed."
        >
          {(board) => <TransactionsScreen board={board} zone={DEFAULT_PROFILE_ZONE} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
