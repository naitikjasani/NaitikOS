import type { ReactNode } from 'react';
import { PageContainer } from '@/components/shell';
import { GuideScreen } from '@/features/guide';

export const metadata = { title: 'Getting started · Ekayu' };

export default function GuidePage(): ReactNode {
  return (
    <PageContainer
      title="Getting started"
      description="A short guide to the main parts of your personal record."
    >
      <GuideScreen />
    </PageContainer>
  );
}
