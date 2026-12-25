import type { ReactNode } from 'react';
import { PageContainer } from '@/components/shell';
import { GuideScreen } from '@/features/guide';
import { getProfileGreeting } from '@/lib/auth/session';

export const metadata = { title: 'Getting started · Ekayu' };

export default async function GuidePage(): Promise<ReactNode> {
  const greeting = await getProfileGreeting();

  return (
    <PageContainer
      title="Getting started"
      description={
        greeting?.name == null
          ? 'A short guide to the main parts of your personal record.'
          : `${greeting.name}, here is a short guide to the main parts of your record.`
      }
    >
      <GuideScreen name={greeting?.name ?? null} />
    </PageContainer>
  );
}
