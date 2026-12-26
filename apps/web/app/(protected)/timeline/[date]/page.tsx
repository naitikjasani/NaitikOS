/** `/timeline/:date` — §3.2's "a single day, fully expanded". */

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { LoadingState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { TimelineDayScreen } from '@/features/timeline';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTimelineDay } from '@/lib/platform/timeline-day';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';
import { displayDay } from '@/lib/format/day';

export const metadata = { title: 'Day · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TimelineDayPage({
  params,
}: {
  readonly params: Promise<{ readonly date: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Day" permission="observation:read" />;

  const { date } = await params;
  const db = await getDb();

  return (
    <PageContainer
      title={displayDay(date)}
      description="Everything recorded on this day, including the detail the main timeline collapses."
    >
      <Suspense fallback={<LoadingState rows={6} label="Loading the day" />}>
        <BudgetedRead
          label="timeline.day"
          read={() => loadTimelineDay(db, date, DEFAULT_PROFILE_ZONE)}
          title="Could not read this day"
          description="Everything recorded on this date is still recorded. The day view gathers from every pillar at read time, and one of those reads did not return — nothing was written."
        >
          {(day) => {
            /* An unreadable date is a 404, not an error page.
               `/timeline/yesterday` is a thing a person types, and "that is not
               a date" is the honest answer where a 500 would say the system
               broke. The title above now shows the raw segment while the read
               is in flight, which is what it would have shown anyway. */
            if (day === null) notFound();
            return <TimelineDayScreen day={day} />;
          }}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
