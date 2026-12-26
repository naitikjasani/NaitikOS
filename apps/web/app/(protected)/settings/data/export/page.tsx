/** `/settings/data/export` — §9.10's export builder. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ExportBuilderScreen } from '@/features/settings';
import { requireServerPermission } from '@/lib/auth/session';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Export · Ekayu' };

export default async function ExportPage(): Promise<ReactNode> {
  /* `export:execute`, not `settings:read`. Building an archive of the whole
   * record is the widest read in the system, and §5.4 gives it its own
   * permission for that reason. */
  const authorized = await requireServerPermission('export:execute');
  if (!authorized.ok) return <PermissionRevoked title="Export" permission="export:execute" />;

  return (
    <PageContainer
      title="Export"
      description="Everything, as files you can read without this app."
    >
      <ExportBuilderScreen />
    </PageContainer>
  );
}
