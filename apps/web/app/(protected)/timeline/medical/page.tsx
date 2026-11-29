/** `/timeline/medical` — §3.2, §10.7, §9.5. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadMedicalTimeline } from '@/lib/platform/medical-timeline';
import { MedicalTimelineScreen } from '@/features/timeline';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Medical timeline · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function MedicalTimelinePage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('medical:read');
  if (!authorized.ok) return <PermissionRevoked title="Medical timeline" permission="medical:read" />;

  const params = await searchParams;
  const raw = params['asOf'];
  const asOfIso = typeof raw === 'string' && raw !== '' ? raw : undefined;

  const db = await getDb();

  return (
    <PageContainer
      title="Medical timeline"
      description="Every clinical fact on one axis, and a date control that shows what the record said at the time."
    >
      <Suspense fallback={<LoadingState rows={6} label="Assembling the medical timeline" />}>
        <BudgetedRead
          label="timeline.medical"
          read={() => loadMedicalTimeline(db, asOfIso === undefined ? {} : { asOfIso })}
          title="Could not assemble the medical timeline"
          description="Conditions, medications, labs, procedures and appointments are all unchanged. This view merges them at read time and the merge failed; nothing clinical was altered."
        >
          {(timeline) => <MedicalTimelineScreen timeline={timeline} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
