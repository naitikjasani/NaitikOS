/**
 * `/mind/journal/:id` — one entry.
 *
 * The only route that renders journal prose. `dynamic = 'force-dynamic'` and the
 * route handler's `Cache-Control: no-store` between them keep it out of every
 * cache, which is the point.
 *
 * `journal:read`, which a clinician holding a shared export deliberately does
 * not have (`core/auth/roles.ts`). The API this screen fetches from is the real
 * enforcement — the guard here is the second one, so a reader without the
 * permission gets nothing rather than a page shell that fails a fetch.
 */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { JournalEntryScreen } from '@/features/mind';
import { requireServerPermission } from '@/lib/auth/session';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Entry · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function JournalEntryPage({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('journal:read');
  if (!authorized.ok) return <PermissionRevoked title="Entry" permission="journal:read" />;

  const { id } = await params;
  return (
    /* `reading` caps the measure at ~65ch (§8.3). Prose set in the serif and run
       to the full page width is the layout that makes a journal read like a
       changelog. */
    <PageContainer title="Entry" width="reading">
      <JournalEntryScreen entryId={id} />
    </PageContainer>
  );
}
