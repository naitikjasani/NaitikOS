/** `/body/health/labs/:analyte` — one analyte over time (§3.2, §4.4). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { AnalyteScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadAnalyteHistory } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Analyte · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function AnalytePage({
  params,
}: {
  readonly params: Promise<{ readonly analyte: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Analyte" permission="observation:read" />;

  const { analyte } = await params;
  const history = await loadAnalyteHistory(await getDb(), analyte);

  return (
    <PageContainer
      title={history.ok ? history.value.displayName : 'Analyte'}
      description="Every result, with the reference range each report printed."
    >
      {history.ok ? <AnalyteScreen history={history.value} /> : <ErrorState title="Could not read this analyte" description="Every result for it is still on record, each with the range its own report carried. The history failed to read; it did not change." />}
    </PageContainer>
  );
}
