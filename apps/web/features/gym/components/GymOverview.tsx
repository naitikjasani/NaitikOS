'use client';

/**
 * The Gym overview's hero: this week's training at a glance, and the way in.
 *
 * The figure is training days in the last seven days, counted the way
 * `programAdherence` counts them — two sessions on one day are one training
 * day. A program target, when the active program sets one, is shown as a
 * meter beside it; when it sets none, no target is invented (the meter is
 * simply absent).
 */

import { type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { ProgramAdherence } from '@naitikos/core';
import { shiftDayKey } from '@naitikos/core';
import { Button, Meter, Metric, PageHero, Skeleton } from '@naitikos/design-system';

import { useHydrated } from '@/lib/hooks/useHydrated';
import { queryKeys } from '@/lib/query/QueryProvider';
import { fetchSessions } from '../services/gymClient';

type ProgramResponse = {
  readonly adherence: ProgramAdherence | null;
};

const WEEK_DAYS = 7;
const SPARK_SESSIONS = 10;

async function fetchProgram(): Promise<ProgramResponse> {
  const response = await fetch('/api/gym/program', {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Could not load the program (${String(response.status)}).`);
  return (await response.json()) as ProgramResponse;
}

function lastSessionText(dayKey: string | undefined, todayDayKey: string): string {
  if (dayKey === undefined) return 'No sessions yet';
  if (dayKey === todayDayKey) return 'Today';
  if (dayKey === shiftDayKey(todayDayKey, -1)) return 'Yesterday';
  for (let back = 2; back <= 13; back += 1) {
    if (dayKey === shiftDayKey(todayDayKey, -back)) return `${String(back)} days ago`;
  }
  return dayKey;
}

export function GymOverview({ todayDayKey }: { readonly todayDayKey: string }): ReactNode {
  const sessions = useQuery({ queryKey: queryKeys.gymSessions(), queryFn: fetchSessions });
  // Same key as `ProgramCard`, so the two share one request.
  const program = useQuery({ queryKey: ['gym', 'program'], queryFn: fetchProgram });

  const active = sessions.data?.active ?? null;
  const action = (
    <Button asChild variant="primary" size="lg" iconStart="nav.body">
      <Link href="/body/gym/log">{active === null ? 'Start a session' : 'Resume session'}</Link>
    </Button>
  );

  const hydrated = useHydrated();
  if (!hydrated || sessions.isLoading) {
    return <Skeleton height="12rem" />;
  }

  const recent = sessions.data?.recent ?? [];
  const weekStart = shiftDayKey(todayDayKey, -(WEEK_DAYS - 1)) ?? todayDayKey;
  const thisWeek = recent.filter((summary) => summary.dayKey >= weekStart && summary.dayKey <= todayDayKey);
  const weekDays = new Set(thisWeek.map((summary) => summary.dayKey));
  const weekSets = thisWeek.reduce((total, summary) => total + summary.setCount, 0);

  // `recent` is newest first; the sparkline wants oldest first.
  const setSeries = recent
    .slice(0, SPARK_SESSIONS)
    .map((summary) => summary.setCount)
    .reverse();

  const adherence = program.data?.adherence ?? null;
  const intended = adherence?.sessionsIntended ?? null;

  return (
    <PageHero
      label="Training days, last 7 days"
      figure={String(weekDays.size)}
      context={weekDays.size === 1 ? 'day trained' : 'days trained'}
      action={action}
    >
      {adherence !== null && intended !== null && (
        <Meter
          label={`Program, last ${String(adherence.windowDays)} days`}
          value={adherence.sessionsPerformed}
          max={Math.round(intended)}
          figure={`${String(adherence.sessionsPerformed)} of ${intended.toFixed(0)} days`}
        />
      )}
      <Metric label="Sets this week" value={weekSets} size="sm" />
      <Metric
        label={`Sets per session, last ${String(Math.min(SPARK_SESSIONS, setSeries.length))}`}
        value={setSeries.at(-1) ?? null}
        hint="most recent session"
        {...(setSeries.length > 1 ? { series: setSeries } : {})}
        size="sm"
      />
      <Metric label="Last session" value={lastSessionText(recent[0]?.dayKey, todayDayKey)} size="sm" />
    </PageHero>
  );
}
