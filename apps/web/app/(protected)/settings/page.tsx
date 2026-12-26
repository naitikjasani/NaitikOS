/**
 * `/settings` — the index.
 *
 * There is a settings *drawer* reachable from anywhere, and this page is not a
 * second copy of it. The drawer holds the three controls that take effect
 * instantly and are worth changing without leaving what you are doing — theme,
 * density, motion. This page is the map: every settings surface, with a line
 * saying what it decides.
 *
 * §3.3 R6's logic applied to a settings index: a surface that repeats a working
 * one is worse than a link to it. So nothing here is interactive.
 */

import type { ReactNode } from 'react';
import { SectionLinks } from '@/components/page';

import { PageContainer } from '@/components/shell';
import { requireServerPermission } from '@/lib/auth/session';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Settings · Ekayu' };

const SECTIONS = [
  {
    href: '/settings/profile',
    title: 'Profile',
    description: 'Name, time zone and clinical context.',
  },
  {
    href: '/settings/appearance',
    title: 'Appearance',
    description: 'Theme, density, motion and section colours.',
  },
  {
    href: '/settings/capture',
    title: 'Capture',
    description: 'Quick capture and its keyboard shortcuts.',
  },
  {
    href: '/settings/notifications',
    title: 'Notifications',
    description: 'Opt-in only. Nothing is on by default.',
  },
  {
    href: '/settings/integrations',
    title: 'Integrations',
    description: 'What can be imported, and from where.',
  },
  {
    href: '/settings/ai',
    title: 'AI',
    description: 'What may be sent, what it may cost, and the off switch.',
  },
  {
    href: '/settings/privacy',
    title: 'Privacy',
    description: 'What is encrypted, and what leaves this device.',
  },
  {
    href: '/settings/data',
    title: 'Data',
    description: 'Export the whole record, and read the audit log.',
  },
  {
    href: '/settings/users',
    title: 'People and access',
    description: 'Invite someone to their own private record.',
  },
  {
    href: '/settings/developer',
    title: 'Developer',
    description: 'Feature flags, the nightly run and diagnostics.',
  },
] as const;

export default async function SettingsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('settings:read');
  if (!authorized.ok) return <PermissionRevoked title="Settings" permission="settings:read" />;

  return (
    <PageContainer title="Settings">
      {/* A grid rather than a column — see `/body/page.tsx` (§8.4). Nine
          sections in one column is the same 992px-rectangle problem. */}
      <SectionLinks label="Settings pages" items={SECTIONS} />
    </PageContainer>
  );
}
