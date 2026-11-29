/** `/money/budgets` — §3.2, §4.9. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { BudgetsScreen } from '@/features/money';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadBudgets } from '@/lib/platform/money';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Budgets · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function BudgetsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Budgets" permission="observation:read" />;

  const board = await loadBudgets(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Budgets"
      description="A budget owns no spending. What was spent is summed from transactions, every time."
    >
      {board.ok ? (
        <BudgetsScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read your budgets" description="No budget was changed and nothing was reset for the period. This is the read that failed, not the budget behind it." />
      )}
    </PageContainer>
  );
}
