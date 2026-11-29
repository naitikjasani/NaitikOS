/** `/work/projects` — §3.2, §4.8. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ProjectsScreen } from '@/features/work';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadProjects } from '@/lib/platform/work';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Projects · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ProjectsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Projects" permission="observation:read" />;

  const board = await loadProjects(await getDb());

  return (
    <PageContainer title="Projects" description="The container above tasks, linked to career artifacts.">
      {board.ok ? <ProjectsScreen board={board.value} /> : <ErrorState title="Could not read your projects" description="Every project and its state is unchanged. This page only reads them, and the read failed — reloading usually resolves it." />}
    </PageContainer>
  );
}
