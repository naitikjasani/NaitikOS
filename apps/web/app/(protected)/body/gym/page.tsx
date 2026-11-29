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
import { Button, Card, CardBody, Grid, Inline, Stack, Text } from '@naitikos/design-system';

import { PageColumns, PageSections } from '@/components/page';
import { PageContainer } from '@/components/shell';
import { ProgramCard } from '@/features/gym';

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

export default function GymPage(): ReactNode {
  return (
    <PageContainer title="Gym" description="Am I getting stronger, and is my training actually progressing?">
      <PageSections>
        {/*
          The logger and the program, side by side once there is room for both
          (§8.4). They were stacked, which on a laptop made a full-bleed button
          the widest object on the page and left the program card alone on the
          next row. `PageColumns` wraps to one column below ~42rem, so the
          phone layout — where §4.1 wants a full-width target with a barbell
          waiting — is unchanged.
        */}
        <PageColumns
          primary={
            <Button asChild variant="primary" size="lg" fullWidth iconStart="nav.body">
              <Link href="/body/gym/log">Start logging</Link>
            </Button>
          }
          /* Renders nothing when no program is active — see the component. */
          companion={<ProgramCard />}
        />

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
