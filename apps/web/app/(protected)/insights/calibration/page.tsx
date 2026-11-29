/**
 * `/insights/calibration` — §10.9.
 *
 * Filed under Insights rather than under a pillar because a prediction is not
 * about a domain, it is about the engine. §4.13 already puts "its evidence, its
 * method, its confidence, and a plain statement of what it does *not* prove"
 * next to every finding; this is the same obligation for the thing that guesses.
 */

import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageContainer } from '@/components/shell';
import { CalibrationScreen } from '@/features/insights';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadCalibration } from '@/lib/platform/predictions';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { LoadingState } from '@naitikos/design-system';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Calibration · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function CalibrationPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Calibration" permission="observation:read" />;

  const db = await getDb();

  return (
    <PageContainer
      title="Calibration"
      description="What the engine predicted, what actually happened, and how often it was right."
    >
      <Suspense fallback={<LoadingState rows={4} label="Loading the calibration record" />}>
        <BudgetedRead
          label="insights.calibration"
          read={() => loadCalibration(db)}
          title="Could not read the calibration record"
          description="Which past findings proved out is stored alongside the findings themselves, and neither was altered — this is a read that failed. No detector runs from this page, so nothing has been recalculated."
        >
          {(board) => <CalibrationScreen board={board} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
