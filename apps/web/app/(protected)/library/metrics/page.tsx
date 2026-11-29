/** `/library/metrics` — the metric registry (§3.2, §9.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { MetricRegistryScreen } from '@/features/library';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadMetricRegistry } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Metric registry · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function MetricRegistryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Metrics" permission="observation:read" />;

  const board = await loadMetricRegistry(await getDb());

  return (
    <PageContainer
      title="Metrics"
      description="Units, ranges, aggregation and meaning. What every number in this system is a number of."
    >
      {board.ok ? (
        <MetricRegistryScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read the metric registry" description="The registry is reference data and this page does not write to it — no definition was added, renamed or retired. Reloading usually resolves it." />
      )}
    </PageContainer>
  );
}
