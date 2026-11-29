/** `/settings/data/audit` — §9.4's permanent log. */

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { LoadingState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { AuditScreen } from '@/features/settings';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadAudit } from '@/lib/platform/audit';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { BudgetedRead } from '@/app/(protected)/_lib/BudgetedRead';

export const metadata = { title: 'Audit log · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function AuditPage(): Promise<ReactNode> {
  /* `audit:read`. §5.4 gives the log its own permission because it names every
   * entity that has ever been touched, which is a wider read than any single
   * domain surface. */
  const authorized = await requireServerPermission('audit:read');
  if (!authorized.ok) return <PermissionRevoked title="Audit log" permission="audit:read" />;

  const db = await getDb();

  return (
    <PageContainer
      title="Audit log"
      description="Every deletion, revision and restore. Kept forever, and nothing can amend it."
    >
      {/* Retained forever and never pruned, so this is the one table whose read
          cost only goes up. Budgeted for that reason. */}
      <Suspense fallback={<LoadingState rows={8} label="Loading the audit log" />}>
        <BudgetedRead
          label="settings.data.audit"
          read={() => loadAudit(db)}
          title="Could not read the audit log"
          description="The log is append-only and retained forever (§9.4) — a failed read cannot remove an entry from it, and nothing was written by this attempt. Reloading usually returns the entries."
        >
          {(board) => <AuditScreen board={board} />}
        </BudgetedRead>
      </Suspense>
    </PageContainer>
  );
}
