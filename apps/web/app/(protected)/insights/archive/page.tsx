/** `/insights/archive` — §3.2's "dismissed & acted-on history". */

import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadInsightArchive } from '@/lib/platform/insights';
import { InsightArchiveScreen } from '@/features/insights';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Insight history · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function InsightArchivePage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Insight history" permission="observation:read" />;

  const db = await getDb();

  return (
    <PageContainer
      title="Insight history"
      description="Everything ever surfaced, including what you dismissed. A surface that hid its own misses would report a hit rate of 100%."
    >
      <Suspense fallback={<LoadingState rows={5} label="Loading the insight history" />}>
        <BudgetedRead
          label="insights.archive"
          read={() => loadInsightArchive(db)}
          title="Could not read the insight history"
          description="The archive records what was already shown, kept or dismissed, and none of it is recomputed here. The rows are intact and reloading usually returns them."
        >
          {(insights) => <InsightArchiveScreen insights={insights} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
