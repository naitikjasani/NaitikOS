/** `/insights/:id` — §3.2, §4.13's audit view. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadInsightDetail } from '@/lib/platform/insights';
import { InsightDetailScreen } from '@/features/insights';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Insight · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function InsightDetailPage({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Insight" permission="observation:read" />;

  const { id } = await params;
  const db = await getDb();

  return (
    <PageContainer title="Insight" description="The method, the sample, and the rows behind it.">
      <Suspense fallback={<LoadingState rows={5} label="Loading the insight" />}>
        <BudgetedRead
          label="insights.detail"
          read={() => loadInsightDetail(db, id)}
          title="Could not read this insight"
          description="The finding, the method behind it and the rows it cites are all still stored. Opening this page recomputes nothing, so nothing has changed — this is the read that failed."
        >
          {(detail) => {
            /* A missing insight is a 404 and not an error: an id that is not
               there is a stale link, not a broken system. `notFound` still
               works from inside the boundary — it throws, and the nearest
               `not-found` catches it. */
            if (detail === null) notFound();
            return (
              <InsightDetailScreen insight={detail.insight} evidence={detail.evidence} />
            );
          }}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
