/** `/work/calendar` — §3.2, §4.8. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { CalendarScreen } from '@/features/work';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadCalendar } from '@/lib/platform/learning';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Calendar · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function CalendarPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Calendar" permission="observation:read" />;

  const board = await loadCalendar(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Calendar"
      description="The load, travel and meeting density that explains a bad week in every other domain."
    >
      {board.ok ? (
        <CalendarScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read the calendar" description="Nothing was scheduled, moved or cancelled. This failed while reading the entries, and reloading usually resolves it." />
      )}
    </PageContainer>
  );
}
