/** `/insights` — §3.2's V2 inbox, §10.6's surface. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { dayKeyInZone, isoFromMillis, systemClock } from '@naitikos/core';
import { ErrorState, LoadingState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadInsightInbox, loadInsights } from '@/lib/platform/insights';
import { InsightInboxScreen } from '@/features/insights';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { withinBudget } from '@/app/(protected)/_lib/read-budget';

export const metadata = { title: 'Insights · Ekayu' };
export const dynamic = 'force-dynamic';

/**
 * The two reads, budgeted separately and below a Suspense boundary.
 *
 * Both run the detector battery's neighbourhood, which is the most expensive
 * thing this application does on a read path — so this is the page where
 * awaiting in the page body cost the most, and where a hung query used to hold
 * the shell as well as the content.
 */
async function InsightInbox(): Promise<ReactNode> {
  const db = await getDb();
  const todayDayKey = dayKeyInZone(isoFromMillis(systemClock.nowMillis()), DEFAULT_PROFILE_ZONE);

  /*
   * Two reads, and they answer different questions. The inbox is what was
   * surfaced and not yet dealt with; the battery run supplies the baseline
   * message and tonight's comparison count, both of which are context about the
   * *bar* rather than about any one finding.
   */
  const [inbox, outcome] = await Promise.all([
    withinBudget('insights.inbox', loadInsightInbox(db)),
    withinBudget(
      'insights.battery',
      loadInsights(db, { toDayKey: todayDayKey, zone: DEFAULT_PROFILE_ZONE }),
    ),
  ]);

  if (inbox === null || !inbox.ok || outcome === null || !outcome.ok) {
    /*
      Distinct from the inbox's own empty state, and the distinction is the
      whole point: "nothing was found last night" and "we could not look" are
      different sentences, and §8.9(3) will not let the second be rendered as
      the first. An insight surface that showed a read failure as silence
      would be the one lie it cannot afford.
    */
    return (
      <ErrorState
        title="Could not load the inbox"
        description="This is a read that failed, not an empty night. Nothing has been dismissed and nothing has been missed — reloading usually resolves it."
      />
    );
  }

  return (
    <InsightInboxScreen
      insights={inbox.value}
      baselineMessage={outcome.value.baseline.message}
      comparisons={outcome.value.comparisons}
    />
  );
}

export default async function InsightInboxPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Insights" permission="observation:read" />;

  return (
    <PageContainer
      title="Insights"
      description="Findings that survived a minimum sample size, a correction across the whole night's tests, a registered hypothesis, and a second independent window."
    >
      <Suspense fallback={<LoadingState rows={5} label="Loading insights" />}>
        <InsightInbox />
      </Suspense>
    </PageContainer>
  );
}
