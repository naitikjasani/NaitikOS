/**
 * `/body` — the pillar overview.
 *
 * §7.5: "`/body` is served by a thin composition in `apps/web/components` that
 * renders summaries the pillar features export." Thin is the operative word —
 * this page owns no data and no logic; it is a set of doors.
 *
 * Only the modules that exist are listed. §3.3 R6: "`[V2]` and `[V3]` routes do
 * not exist in the shipped MVP. Not hidden, not disabled, not greyed out —
 * **absent**. A visible-but-empty module teaches the user that the system is a
 * graveyard."
 *
 * ## A hub page: the doors band, and nothing else
 *
 * `features/health/screens/HealthOverviewScreen.tsx` settles the five-band
 * shape every content-bearing overview follows — act, attend, state, record,
 * doors. This page is the doors band on its own, because it owns no data and
 * therefore has nothing to act on, attend to, or record. Four empty bands here
 * would buy a symmetry with four blank rectangles, which is the exact thing
 * §8.8 rules out.
 */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardBody, Grid, Stack, Text } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { pillarForPath } from '@/lib/theme/pillar';
import { dayKeyInZone, isoFromMillis, systemClock } from '@naitikos/core';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';

import { PulseTiles } from '../_lib/PulseTiles';

export const metadata = { title: 'Body · Ekayu' };

const MODULES = [
  {
    href: '/body/gym',
    title: 'Gym',
    description: 'Sessions, exercises, progression, volume.',
  },
  {
    href: '/body/skin',
    title: 'Skin',
    description: 'Daily state per region, routine adherence, the product register, photography.',
  },
  {
    href: '/body/nutrition',
    title: 'Nutrition',
    description: 'Meals in ten seconds, macros against a target, and what the protein is made of.',
  },
  {
    href: '/body/sleep',
    title: 'Sleep',
    description:
      'Duration, quality, timing and consistency: the one habit that moves almost everything else.',
  },
  {
    href: '/body/composition',
    title: 'Composition',
    description: 'Bodyweight and the seven-day trend.',
  },
  {
    href: '/body/appearance',
    title: 'Appearance',
    description:
      'Skin and physique over the same window — two figures next to each other, and no number combining them.',
  },
  {
    href: '/body/devices',
    title: 'Devices',
    description:
      'What a wearable has put in the record — heart rate, steps, energy, HRV — and where to import more of it.',
  },
  {
    href: '/body/health',
    title: 'Health',
    description: 'Vitals, labs, conditions, symptoms, appointments — and the questions worth taking to one.',
  },
  {
    href: '/body/teeth',
    title: 'Teeth',
    description: 'Per-tooth history, the hygiene routine, and how long since the last appointment.',
  },
] as const;

export const dynamic = 'force-dynamic';

export default function BodyPage(): ReactNode {
  const today = dayKeyInZone(isoFromMillis(systemClock.nowMillis()), DEFAULT_PROFILE_ZONE);
  return (
    <PageContainer title="Body" description="Am I getting stronger, and is what I am doing working?">
      <Stack gap="8">
        {/* The latest reading from each module that records one (ADR-0022:
          each tile in its own section colour). */}
        <PulseTiles todayDayKey={today} tiles={['gym', 'weight', 'sleep']} />
        {/*
        A grid, not a column (§8.4).

        Nine doors stacked one per row made each card a 992px rectangle holding
        a 300px sentence at 1440, and pushed the ninth module below the fold on
        a laptop. `Grid` is intrinsically responsive — `minmax(min(18rem,
        100%), 1fr)` is one column at 360px and three at 1440 with no media
        query — so the phone layout is unchanged and the desktop one is the
        progressive enhancement §8.4 asks for. Nothing here is data, so §8.2
        does not arise: these are navigation targets.
      */}
        <Grid gap="4" minColumnWidth="18rem">
          {MODULES.map((module) => (
            <Card
              key={module.href}
              variant="interactive"
              data-pillar={pillarForPath(module.href) ?? undefined}
            >
              <CardBody>
                <Link href={module.href} className="nos-card__link">
                  {/* A `Stack`, not the `Inline justify="between"` that wrapped a
                    single child here: a flex row with one item distributes
                    nothing, and at 360px it added a wrap opportunity the title
                    and description do not want. §8.4's primitives are the
                    layout, so the layout should be the one that is meant. */}
                  <Stack gap="1">
                    <Text role="title-3" as="h2">
                      {module.title}
                    </Text>
                    <Text role="body-sm" tone="secondary">
                      {module.description}
                    </Text>
                  </Stack>
                </Link>
              </CardBody>
            </Card>
          ))}
        </Grid>
      </Stack>
    </PageContainer>
  );
}
