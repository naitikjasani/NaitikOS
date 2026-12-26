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
import { Stack } from '@naitikos/design-system';
import { SectionLinks } from '@/components/page';

import { PageContainer } from '@/components/shell';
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
    description: 'Daily log, routine, products and photos.',
  },
  {
    href: '/body/nutrition',
    title: 'Nutrition',
    description: 'Meals, macros and targets.',
  },
  {
    href: '/body/sleep',
    title: 'Sleep',
    description: 'Duration, quality, timing and consistency.',
  },
  {
    href: '/body/composition',
    title: 'Composition',
    description: 'Bodyweight and its seven-day trend.',
  },
  {
    href: '/body/appearance',
    title: 'Appearance',
    description: 'Skin and physique over the same window.',
  },
  {
    href: '/body/devices',
    title: 'Devices',
    description: 'Heart rate, steps, energy and HRV from a wearable.',
  },
  {
    href: '/body/health',
    title: 'Health',
    description: 'Vitals, labs, conditions, symptoms and appointments.',
  },
  {
    href: '/body/teeth',
    title: 'Teeth',
    description: 'Procedures, hygiene and appointments.',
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
        <SectionLinks title="Browse Body" items={MODULES} />
      </Stack>
    </PageContainer>
  );
}
