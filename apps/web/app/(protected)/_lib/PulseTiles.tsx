'use client';

/**
 * Live tiles: the latest reading from a module that records one, and the way
 * into it. Body shows its own modules; Today shows one from each pillar.
 *
 * Each tile wears its own section colour (ADR-0022), so on this page Gym is
 * ember and Sleep violet even though the page itself is Body aqua. A tile
 * with no reading says so ("not enough yet") rather than disappearing, so the
 * row keeps its shape while a new record fills in.
 *
 * Read-only; every figure is rolled up by `core` with the metric definition
 * the server supplied, the same as the module pages do.
 */

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  dailyRollup,
  isoFromMillis,
  shiftDayKey,
  systemClock,
  type MetricDefinition,
  type Observation,
} from '@naitikos/core';
import {
  ColumnChart,
  Grid,
  LiveTile,
  SectionHeader,
  Stack,
  TrendChart,
  type SeriesPoint,
} from '@naitikos/design-system';

import { fetchSessions } from '@/features/gym/services/gymClient';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { queryKeys } from '@/lib/query/QueryProvider';

const WEIGHT = 'body.weight';
const SLEEP = 'body.sleep.duration';
const MOOD = 'mind.mood';

export type PulseTile = 'gym' | 'weight' | 'sleep' | 'mood';
const WINDOW_DAYS = 30;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type ObservationsResponse = {
  readonly observations: readonly Observation[];
  readonly metrics: Readonly<Record<string, Pick<MetricDefinition, 'key' | 'aggregation'>>>;
};

function seriesFor(response: ObservationsResponse | undefined, key: string): readonly number[] {
  const metric = response?.metrics[key];
  if (response === undefined || metric === undefined) return [];
  const own = response.observations.filter((observation) => observation.metricKey === key);
  return [...dailyRollup(own, metric)]
    .sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0))
    .map((day) => day.value);
}

/** The last month of weight, sleep and mood. One request, shared by the tiles and the charts. */
function useReadings() {
  const params = useMemo(
    () => ({
      metricKeys: `${WEIGHT},${SLEEP},${MOOD}`,
      // To the hour, so the tiles and the charts share one cache key.
      from: isoFromMillis(Math.floor(systemClock.nowMillis() / HOUR_MS) * HOUR_MS - WINDOW_DAYS * DAY_MS),
      limit: 500,
    }),
    [],
  );

  return useQuery({
    queryKey: queryKeys.observations(params),
    queryFn: async (): Promise<ObservationsResponse> => {
      const query = new URLSearchParams({
        metricKeys: params.metricKeys,
        from: params.from,
        limit: String(params.limit),
      });
      const response = await fetch(`/api/observations?${query.toString()}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`Could not load readings (${String(response.status)}).`);
      return (await response.json()) as ObservationsResponse;
    },
  });
}

export function PulseTiles({
  todayDayKey,
  tiles,
}: {
  readonly todayDayKey: string;
  readonly tiles: readonly PulseTile[];
}): ReactNode {
  const readings = useReadings();
  const sessions = useQuery({ queryKey: queryKeys.gymSessions(), queryFn: fetchSessions });
  const hydrated = useHydrated();

  const data = hydrated ? readings.data : undefined;
  const weights = seriesFor(data, WEIGHT);
  const nights = seriesFor(data, SLEEP).slice(-14);
  const moods = seriesFor(data, MOOD).slice(-14);

  const recent = (hydrated ? sessions.data?.recent : undefined) ?? [];
  const weekStart = shiftDayKey(todayDayKey, -6) ?? todayDayKey;
  const trainingDays = new Set(
    recent.filter((summary) => summary.dayKey >= weekStart).map((summary) => summary.dayKey),
  ).size;
  const sets = recent
    .slice(0, 10)
    .map((summary) => summary.setCount)
    .reverse();

  const rendered: Record<PulseTile, ReactNode> = {
    gym: (
      <LiveTile
        key="gym"
        href="/body/gym"
        pillar="gym"
        label="Training"
        icon="domain.gym"
        unit="days in 7"
        value={!hydrated || sessions.isLoading ? null : trainingDays}
        {...(sets.length > 1 ? { series: sets } : {})}
        footnote="Sets per session"
      />
    ),
    weight: (
      <LiveTile
        key="weight"
        href="/body/composition"
        pillar="body"
        label="Weight"
        icon="domain.composition"
        value={weights.at(-1) ?? null}
        unit="kg"
        precision={1}
        {...(weights.length > 1 ? { series: weights } : {})}
        footnote={`Last ${String(WINDOW_DAYS)} days`}
      />
    ),
    sleep: (
      <LiveTile
        key="sleep"
        href="/body/sleep"
        pillar="sleep"
        label="Sleep"
        icon="domain.sleep"
        value={nights.at(-1) ?? null}
        unit="h"
        precision={1}
        {...(nights.length > 1 ? { series: nights } : {})}
        footnote="Latest of 14 nights"
      />
    ),
    // Mood is shown as a position on its line, never coloured (§8.2).
    mood: (
      <LiveTile
        key="mood"
        href="/mind/mood"
        pillar="mind"
        label="Mood"
        icon="domain.mood"
        value={moods.at(-1) ?? null}
        unit="of 5"
        precision={1}
        {...(moods.length > 1 ? { series: moods } : {})}
        footnote="Latest of 14 days"
      />
    ),
  };

  return (
    <div className="pulse-tiles">{tiles.map((tile) => rendered[tile])}</div>
  );
}

/** `null` where a day has no record, so a chart shows the gap (§8.9). */
function byDay(
  response: ObservationsResponse | undefined,
  key: string,
  todayDayKey: string,
  days: number,
): readonly SeriesPoint[] {
  const metric = response?.metrics[key];
  if (response === undefined || metric === undefined) return [];
  const own = response.observations.filter((observation) => observation.metricKey === key);
  const values = new Map(dailyRollup(own, metric).map((day) => [day.dayKey, day.value]));
  return Array.from({ length: days }, (_, index) => {
    const at = shiftDayKey(todayDayKey, index - days + 1) ?? todayDayKey;
    return { at, value: values.get(at) ?? null };
  });
}

const TREND_NIGHTS = 14;

/** Too few to be a shape rather than a dot. */
const MIN_TREND_POINTS = 3;

/**
 * Sleep and weight drawn at a readable size, below the tiles that name them.
 *
 * Renders nothing until there is something to draw: it is the last thing on
 * Today, so appearing late moves nothing the person is reading.
 */
export function TodayTrends({ todayDayKey }: { readonly todayDayKey: string }): ReactNode {
  const readings = useReadings();
  const hydrated = useHydrated();
  const data = hydrated ? readings.data : undefined;

  const nights = byDay(data, SLEEP, todayDayKey, TREND_NIGHTS);
  const weights = byDay(data, WEIGHT, todayDayKey, WINDOW_DAYS);
  const recorded = (points: readonly SeriesPoint[]): number =>
    points.filter((point) => point.value !== null).length;
  const hasNights = recorded(nights) >= MIN_TREND_POINTS;
  const hasWeights = recorded(weights) >= MIN_TREND_POINTS;
  if (!hasNights && !hasWeights) return null;

  return (
    <Stack gap="3">
      <SectionHeader title="Trends" />
      <Grid gap="3" minColumnWidth="20rem">
        {hasNights && (
          <div data-pillar="sleep" className="today-trend">
            <ColumnChart
              title="Sleep"
              description={`Hours asleep, last ${String(TREND_NIGHTS)} nights`}
              label="Hours asleep"
              unit="h"
              points={nights}
            />
          </div>
        )}
        {hasWeights && (
          <div data-pillar="body" className="today-trend">
            <TrendChart
              title="Weight"
              description={`Daily reading, last ${String(WINDOW_DAYS)} days`}
              height={200}
              data={{
                series: [{ id: 'weight', label: 'Weight', slot: 1, unit: 'kg', points: weights }],
                yAxis: { zeroBaseline: false, unit: 'kg' },
              }}
            />
          </div>
        )}
      </Grid>
    </Stack>
  );
}
