/**
 * `/body/gym` — the module overview (§3.2).
 *
 * Four doors, and the first one is the only one that matters mid-session. The
 * logger is a full-width primary action rather than a card in a list, because
 * §4.1's exit criterion is about what happens when the operator opens this on a
 * phone with a barbell waiting.
 */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardBody, Grid, Inline, Stack, Text } from '@naitikos/design-system';

import { PageSections } from '@/components/page';
import { PageContainer } from '@/components/shell';
import { dayKeyInZone, isoFromMillis, systemClock } from '@naitikos/core';
import { GymOverview } from '@/features/gym';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';

export const metadata = { title: 'Gym · Ekayu' };

const VIEWS = [
  { href: '/body/gym/history', title: 'History', description: 'Past sessions and training days.' },
  { href: '/body/gym/exercises', title: 'Exercises', description: 'The library, and per-movement progression.' },
  { href: '/body/gym/volume', title: 'Volume', description: 'Work done, by muscle group.' },
  {
    href: '/body/gym/programs',
    title: 'Programs',
    description: 'The plan your training is measured against — and how the fortnight went against it.',
  },
] as const;

export const dynamic = 'force-dynamic';

export default function GymPage(): ReactNode {
  const today = dayKeyInZone(isoFromMillis(systemClock.nowMillis()), DEFAULT_PROFILE_ZONE);
  return (
    <PageContainer title="Gym" description="Am I getting stronger, and is my training actually progressing?">
      <PageSections>
        {/*
          The hero leads with this week's training and the one action the page
          exists for. It replaced a full-width button beside the program card:
          the program target now sits in the hero as a meter, so the figure and
          the plan it is measured against are read together.
        */}
        <GymOverview todayDayKey={today} />

        {/* A grid rather than a column — see `app/(protected)/body/page.tsx`. */}
        <Grid gap="4" minColumnWidth="18rem">
          {VIEWS.map((view) => (
            <Card key={view.href} variant="interactive">
              <CardBody>
                <Link href={view.href} className="nos-card__link">
                  <Inline justify="between" align="center">
                    <Stack gap="1">
                      <Text role="title-3" as="h2">
                        {view.title}
                      </Text>
                      <Text role="body-sm" tone="secondary">
                        {view.description}
                      </Text>
                    </Stack>
                  </Inline>
                </Link>
              </CardBody>
            </Card>
          ))}
        </Grid>
      </PageSections>
    </PageContainer>
  );
}
