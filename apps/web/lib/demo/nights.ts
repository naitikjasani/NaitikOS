/**
 * What the nightly job would have left behind.
 *
 * The demo has no scheduler, so the parts of the app that only fill in
 * overnight are run once here: the detectors, the predictions and the goal
 * snapshots. They are the real functions over the demo record, asked what they
 * would have said on earlier nights. No finding or forecast is written by hand.
 */

import type { Database } from '@naitikos/db';
import {
  createAiInteractionRepository,
  createGoalRepository,
  createInsightRepository,
  createJobRunRecorder,
  createMetricRepository,
  createObservationRepository,
  createPredictionRepository,
} from '@naitikos/db';
import {
  DEFAULT_AI_PREFERENCES,
  dailyRollup,
  deriveProgress,
  isoFromMillis,
  makePrediction,
  planSnapshot,
  shiftDayKey,
  type DailyValue,
} from '@naitikos/core';

import { loadInsights, recordInsightNight } from '../platform/insights';
import { PREDICTION_HORIZON_DAYS, generatePredictions, resolveDuePredictions } from '../platform/predictions';
import { saveAiPreferences } from '../platform/settings';
import { ZONE, id, must, type Clock } from './kit';

export async function seedNights(db: Database, clock: Clock): Promise<void> {
  const insights = await seedInsights(db, clock);
  const series = await dailySeries(db, clock, ['body.weight', 'gym.session.volume', 'body.sleep.duration', 'nutrition.protein', 'body.steps']);
  const predictions = await seedPredictions(db, clock, series);
  await seedGoalSnapshots(db, clock, series);
  await seedJobRun(db, clock, { ...insights, ...predictions });
  await seedAiUse(db);
}

/**
 * Two pairs of nights. A pattern has to hold on a second night before it is
 * shown, so each pair is one detection and its confirmation.
 */
async function seedInsights(db: Database, clock: Clock): Promise<{ readonly surfaced: number; readonly held: number }> {
  const night = async (daysAgo: number): Promise<{ readonly surfaced: number; readonly held: number }> => {
    const outcome = must(await loadInsights(db, { toDayKey: clock.dayKey(daysAgo), zone: ZONE }), 'detectors');
    return must(await recordInsightNight(db, outcome, clock.on(daysAgo - 1, 2)), 'insights');
  };

  await night(37);
  await night(36);
  /* The older finding was read and acted on; it lives in the archive now. */
  const repository = createInsightRepository(db);
  for (const row of must(await repository.inbox(), 'inbox')) {
    must(
      await repository.setDisposition({ id: row.id, disposition: 'acted_on', reason: null, nowIso: clock.on(34, 21) }),
      'insight handled',
    );
  }

  await night(2);
  return night(1);
}

/** Each metric as one value a day, oldest first. */
async function dailySeries(db: Database, clock: Clock, keys: readonly string[]): Promise<ReadonlyMap<string, readonly DailyValue[]>> {
  const registry = must(await createMetricRepository(db).registry(), 'metrics');
  const rows = must(
    await createObservationRepository(db).query({
      metricKeys: keys,
      from: clock.on(180, 0),
      until: clock.on(0, 0),
      currentOnly: true,
      limit: 5000,
    }),
    'daily series',
  );
  const series = new Map<string, readonly DailyValue[]>();
  for (const key of keys) {
    const definition = registry.get(key);
    if (definition === null) continue;
    series.set(key, dailyRollup(rows.filter((row) => row.metricKey === key), definition, { zone: ZONE }));
  }
  return series;
}

/** Forecasts made on past gym days, scored against what happened, plus tonight's. */
async function seedPredictions(
  db: Database,
  clock: Clock,
  series: ReadonlyMap<string, readonly DailyValue[]>,
): Promise<{ readonly predicted: number; readonly scored: number }> {
  const predictions = createPredictionRepository(db);
  const registry = must(await createMetricRepository(db).registry(), 'metrics');

  for (let daysAgo = 60; daysAgo > PREDICTION_HORIZON_DAYS; daysAgo -= 1) {
    if (![1, 5].includes(clock.weekday(daysAgo))) continue;
    const madeOn = clock.dayKey(daysAgo);
    for (const [kind, metricKey] of [['bodyweight_projection', 'body.weight'], ['load_progression', 'gym.session.volume']] as const) {
      const definition = registry.get(metricKey);
      if (definition === null) continue;
      const outcome = must(
        makePrediction(
          {
            id: id(),
            kind,
            metricKey,
            horizonDayKey: clock.dayKey(daysAgo - PREDICTION_HORIZON_DAYS),
            madeAt: clock.on(daysAgo, 23),
            unit: definition.canonicalUnit,
          },
          (series.get(metricKey) ?? []).filter((day) => day.dayKey <= madeOn),
          madeOn,
        ),
        'past forecast',
      );
      if (outcome.status === 'predicted') must(await predictions.record(outcome.prediction), 'past forecast');
    }
  }

  const { scored } = must(await resolveDuePredictions(db, ZONE), 'forecast scores');
  const { predicted } = must(await generatePredictions(db, ZONE), 'forecasts');
  return { predicted, scored };
}

/** Where each goal stood, week by week, worked out from the record as it was. */
async function seedGoalSnapshots(db: Database, clock: Clock, series: ReadonlyMap<string, readonly DailyValue[]>): Promise<void> {
  const goals = createGoalRepository(db);
  const [all, targets] = [must(await goals.all(), 'goals'), must(await goals.targets(), 'goal targets')];
  const rows = [];

  for (const goal of all) {
    if (goal.status !== 'active') continue;
    for (const target of targets.filter((entry) => entry.goalId === goal.id)) {
      for (let daysAgo = 42; daysAgo >= 1; daysAgo -= 7) {
        const takenAt = clock.on(daysAgo, 23);
        if (goal.startedAt !== null && takenAt < goal.startedAt) continue;
        const todayDayKey = clock.dayKey(daysAgo);
        const from = shiftDayKey(todayDayKey, -90) ?? todayDayKey;
        const progress = deriveProgress({
          target,
          series: (series.get(target.metricKey) ?? []).filter((day) => day.dayKey <= todayDayKey && day.dayKey >= from),
          horizonDayKey: goal.horizonAt === null ? null : goal.horizonAt.slice(0, 10),
          todayDayKey,
        });
        const row = planSnapshot(id(), goal.id, target, progress, takenAt);
        if (row !== null) rows.push(row);
      }
    }
  }
  must(await goals.recordSnapshots(rows), 'goal history');
}

/** Last night's run, for the Developer page. */
async function seedJobRun(
  db: Database,
  clock: Clock,
  found: { readonly surfaced: number; readonly held: number; readonly predicted: number; readonly scored: number },
): Promise<void> {
  const recorder = createJobRunRecorder(db);
  const runId = id();
  const startedAt = clock.on(0, 0, 10);
  if (clock.at(0, 0, 15) === null) return; // Not that late yet.

  await recorder.start(runId, false, startedAt);
  await recorder.finish({
    runId,
    startedAt,
    finishedAt: isoFromMillis(Date.parse(startedAt) + 4_200),
    durationMs: 4_200,
    status: 'succeeded',
    steps: [
      { name: 'resolve-predictions', status: 'succeeded', durationMs: 900, rowsAffected: found.scored, note: `${String(found.scored)} scored` },
      { name: 'make-predictions', status: 'succeeded', durationMs: 1_100, rowsAffected: found.predicted, note: `${String(found.predicted)} written` },
      {
        name: 'run-detectors',
        status: 'succeeded',
        durationMs: 2_200,
        rowsAffected: found.surfaced + found.held,
        note: `${String(found.surfaced)} surfaced, ${String(found.held)} held for confirmation`,
      },
    ],
  });
}

/** AI switched on for figures only, with a little use behind it. Journal and photos stay off. */
async function seedAiUse(db: Database): Promise<void> {
  must(
    await saveAiPreferences(db, {
      ...DEFAULT_AI_PREFERENCES,
      enabled: true,
      consent: { ...DEFAULT_AI_PREFERENCES.consent, metrics: true },
    }),
    'AI settings',
  );
  const interactions = createAiInteractionRepository(db);
  for (const [purpose, inputTokens, outputTokens, costMinor] of [
    ['ask', 3_900, 420, 2],
    ['ask', 4_300, 510, 2],
    ['review_draft', 6_100, 900, 3],
  ] as const) {
    must(
      await interactions.record({
        id: id(),
        purpose,
        model: 'claude-sonnet-5',
        inputTokens,
        outputTokens,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costMinor,
        latencyMs: 2_400,
        consentScope: 'aggregates_only',
        succeeded: true,
        blockedReason: null,
        errorCode: null,
        outputHash: null,
      }),
      'AI use',
    );
  }
}
