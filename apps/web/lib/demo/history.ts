/**
 * The demo person's history: a few months of plausible, entirely fictional use.
 *
 * Written through the same services the API routes call (`captureObservations`,
 * `recordDailyClose`, the gym and mind services, the medication register), so
 * events, rollups and timelines come out exactly as real use would leave them.
 * Nothing here is copied from a real record.
 *
 * Deterministic: a seeded generator, and every date relative to `now`. Every
 * serverless instance therefore builds the same story, ending today.
 */

import type { Database } from '@naitikos/db';
import { createExerciseRepository, registerMedication } from '@naitikos/db';
import { uuidV7 } from '@naitikos/shared';
import type { ObservationInput } from '@naitikos/core';
import { isoFromMillis, systemClock } from '@naitikos/core';

import { captureObservations, recordDailyClose, type OfflineEnvelope } from '../platform/capture';
import { closeWorkoutSession, logWorkoutSet, startWorkoutSession } from '../platform/gym';
import { logPracticeSession, writeJournal } from '../platform/mind';

const ZONE = 'Asia/Kolkata';
const ZONE_OFFSET_MINUTES = 330; // IST has no daylight saving.
const DAY_MS = 86_400_000;
const ENVELOPE: OfflineEnvelope = { deviceId: 'demo-phone' };

/* ------------------------------------------------------------------ */
/* Deterministic helpers                                               */
/* ------------------------------------------------------------------ */

/** mulberry32: small, fast, and the same sequence on every instance. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Clock = {
  /** The instant `daysAgo` days before today, at hh:mm IST. Null if in the future. */
  at(daysAgo: number, hour: number, minute?: number): number | null;
  /** The IST calendar day `daysAgo` days before today, as YYYY-MM-DD. */
  dayKey(daysAgo: number): string;
  /** The IST ISO weekday (Monday = 1 … Sunday = 7) `daysAgo` days before today. */
  weekday(daysAgo: number): number;
};

function clockFrom(now: Date): Clock {
  const offset = ZONE_OFFSET_MINUTES * 60_000;
  const todayStartUtc = Math.floor((now.getTime() + offset) / DAY_MS) * DAY_MS - offset;
  return {
    at(daysAgo, hour, minute = 0) {
      const instant = todayStartUtc - daysAgo * DAY_MS + (hour * 60 + minute) * 60_000;
      return instant <= now.getTime() ? instant : null;
    },
    dayKey(daysAgo) {
      return isoFromMillis(todayStartUtc - daysAgo * DAY_MS + offset).slice(0, 10);
    },
    weekday(daysAgo) {
      // 1970-01-01 was a Thursday (ISO 4).
      const epochDay = Math.floor((todayStartUtc - daysAgo * DAY_MS + offset) / DAY_MS);
      return ((epochDay + 3) % 7) + 1;
    },
  };
}

function must<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }, what: string): T {
  if (!result.ok) throw new Error(`Demo seed failed at ${what}: ${result.error.message}`);
  return result.value;
}

const id = (): string => uuidV7(systemClock.nowMillis());
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const fixed = (value: number, digits = 1): string => value.toFixed(digits);

/* ------------------------------------------------------------------ */
/* The story                                                           */
/* ------------------------------------------------------------------ */

export async function seedDemoHistory(db: Database, now: Date): Promise<void> {
  const random = generator(20_261_226);
  const clock = clockFrom(now);

  await seedBodyMetrics(db, clock, random);
  const supplementId = await seedMedication(db, clock);
  await seedDailyCloses(db, clock, random, supplementId);
  await seedGym(db, clock, random);
  await seedMind(db, clock, random);
}

/** Ninety mornings of weight, plus steps and resting heart rate. */
async function seedBodyMetrics(db: Database, clock: Clock, random: () => number): Promise<void> {
  const inputs: ObservationInput[] = [];
  for (let daysAgo = 89; daysAgo >= 0; daysAgo -= 1) {
    const morning = clock.at(daysAgo, 7, 10 + Math.floor(random() * 30));
    const evening = clock.at(daysAgo, 21, 30);

    if (morning !== null && random() > 0.12) {
      // A slow, believable cut: 77.2 kg to about 74.6 kg, with daily water noise.
      const trend = 77.2 - (2.6 * (89 - daysAgo)) / 89;
      inputs.push({
        id: id(),
        metricKey: 'body.weight',
        value: { kind: 'number', value: fixed(trend + (random() - 0.5) * 0.8) },
        observedAt: isoFromMillis(morning),
        observedZone: ZONE,
      });
      inputs.push({
        id: id(),
        metricKey: 'body.vitals.heart_rate_resting',
        value: { kind: 'integer', value: Math.round(64 - (5 * (89 - daysAgo)) / 89 + (random() - 0.5) * 4) },
        observedAt: isoFromMillis(morning),
        observedZone: ZONE,
      });
    }

    if (evening !== null) {
      const weekend = [6, 7].includes(clock.weekday(daysAgo));
      inputs.push({
        id: id(),
        metricKey: 'body.steps',
        value: { kind: 'integer', value: Math.round((weekend ? 10_500 : 7_400) + (random() - 0.5) * 4_000) },
        observedAt: isoFromMillis(evening),
        observedZone: ZONE,
      });
    }
  }
  must(await captureObservations(db, inputs, ENVELOPE), 'body metrics');
}

/** One daily supplement, so the medication register and adherence have something to show. */
async function seedMedication(db: Database, clock: Clock): Promise<string> {
  const startedAt = clock.at(95, 9);
  if (startedAt === null) throw new Error('Demo seed: 95 days ago should be in the past.');
  const medication = must(
    await registerMedication(db, {
      id: id(),
      medicalEventId: id(),
      scheduleId: id(),
      substance: 'Cholecalciferol',
      brandName: 'Vitamin D3 1000 IU',
      form: 'tablet',
      strength: null,
      strengthUnit: null,
      indication: 'Low vitamin D on last blood test',
      prescriber: null,
      startedAt: isoFromMillis(startedAt),
      isPsychiatric: false,
      zone: ZONE,
      dose: '1',
      doseUnit: 'tablet',
      frequency: 'daily',
      times: ['09:00'],
    }),
    'medication register',
  );
  return medication.id;
}

/** Sixty evenings of the Daily Close, with a few honest gaps. */
async function seedDailyCloses(
  db: Database,
  clock: Clock,
  random: () => number,
  supplementId: string,
): Promise<void> {
  const notes = new Map<number, string>([
    [2, 'Long day at work, but the evening walk helped.'],
    [9, 'Slept badly before the presentation. Went fine in the end.'],
    [17, 'Great leg session. Knees felt solid.'],
    [31, 'Weekend trip, no gym. Lots of walking instead.'],
    [44, 'Started the vitamin D routine properly this week.'],
  ]);

  for (let daysAgo = 60; daysAgo >= 1; daysAgo -= 1) {
    if (random() < 0.08) continue; // Missed evenings happen.

    const rough = daysAgo === 9 || random() < 0.12;
    const sleepHours = clamp((rough ? 5.6 : 7.3) + (random() - 0.5) * 1.2, 4.5, 9);
    const mood = clamp(Math.round((rough ? 2.6 : 3.7) + (random() - 0.5) * 1.6), 1, 5);
    const note = notes.get(daysAgo);

    const answers = [
      { kind: 'metric' as const, metricKey: 'body.sleep.duration', value: { kind: 'number' as const, value: fixed(sleepHours, 2) } },
      { kind: 'metric' as const, metricKey: 'body.sleep.quality', value: { kind: 'integer' as const, value: clamp(Math.round(sleepHours - 3.2), 1, 5) } },
      { kind: 'metric' as const, metricKey: 'mind.mood', value: { kind: 'integer' as const, value: mood } },
      { kind: 'metric' as const, metricKey: 'mind.energy', value: { kind: 'integer' as const, value: clamp(mood + (random() > 0.6 ? -1 : 0), 1, 5) } },
      { kind: 'metric' as const, metricKey: 'mind.anxiety', value: { kind: 'integer' as const, value: clamp(Math.round((rough ? 3.4 : 2.0) + (random() - 0.5)), 1, 5) } },
      { kind: 'medication' as const, medicationId: supplementId, taken: random() > 0.1 },
      ...(note === undefined ? [] : [{ kind: 'note' as const, text: note }]),
    ];

    must(
      await recordDailyClose(db, { dayKey: clock.dayKey(daysAgo), zone: ZONE, answers }, ENVELOPE),
      `close ${clock.dayKey(daysAgo)}`,
    );
  }
}

/** Eight weeks of a push / pull / legs split, three mornings a week, slowly progressing. */
async function seedGym(db: Database, clock: Clock, random: () => number): Promise<void> {
  const exercises = must(await createExerciseRepository(db).all(), 'exercise library');
  const byName = new Map(exercises.map((exercise) => [exercise.name, exercise.id]));
  const exercise = (name: string): string => {
    const found = byName.get(name);
    if (found === undefined) throw new Error(`Demo seed: no exercise named ${name}`);
    return found;
  };

  const days = [
    { title: 'Push', lifts: [['Barbell Bench Press', 52.5], ['Overhead Press', 32.5], ['Cable Triceps Pushdown', 22.5]] },
    { title: 'Pull', lifts: [['Deadlift', 85], ['Lat Pulldown', 47.5], ['Barbell Curl', 22.5]] },
    { title: 'Legs', lifts: [['Back Squat', 70], ['Romanian Deadlift', 60], ['Standing Calf Raise', 40]] },
  ] as const;

  let sessionIndex = 0;
  for (let daysAgo = 56; daysAgo >= 0; daysAgo -= 1) {
    if (![1, 3, 5].includes(clock.weekday(daysAgo))) continue; // Mon, Wed, Fri.
    const startedAt = clock.at(daysAgo, 6, 45);
    if (startedAt === null) continue;

    const day = days[sessionIndex % days.length];
    if (day === undefined) continue;
    const week = Math.floor(sessionIndex / days.length);
    sessionIndex += 1;

    const session = must(
      await startWorkoutSession(db, { id: id(), startedAt: isoFromMillis(startedAt), zone: ZONE, title: day.title }),
      'gym session',
    );

    let order = 0;
    for (const [name, base] of day.lifts) {
      const load = base + week * 2.5;
      for (let set = 0; set < 3; set += 1) {
        const performedAt = isoFromMillis(startedAt + (order + 1) * 4 * 60_000);
        must(
          await logWorkoutSet(db, {
            sessionId: session.id,
            performedAt,
            zone: ZONE,
            set: {
              id: id(),
              exerciseId: exercise(name),
              orderIndex: order,
              kind: 'working',
              load: fixed(load, 1),
              loadUnit: 'kg',
              reps: 8 - set + (random() > 0.7 ? 1 : 0),
              rpe: fixed(7 + set * 0.5, 1),
            },
          }, ENVELOPE),
          'gym set',
        );
        order += 1;
      }
    }

    must(
      await closeWorkoutSession(db, {
        sessionId: session.id,
        endedAt: isoFromMillis(startedAt + 55 * 60_000),
        perceivedEffort: 7 + Math.round(random()),
      }, ENVELOPE),
      'gym session close',
    );
  }
}

/** A handful of journal entries and short evening meditations. */
async function seedMind(db: Database, clock: Clock, random: () => number): Promise<void> {
  const entries = [
    [38, 'Starting again', 'Decided to actually track things this time instead of guessing. Weight, sleep, the gym. Mostly I want to know whether the bad weeks have a pattern.', 3],
    [25, 'Three weeks in', 'Sleep is the thing that moves everything else. On the nights I get seven hours, the morning session feels easy and I am nicer to people.', 4],
    [12, 'Presentation week', 'Anxious before the review on Tuesday. Wrote down what I would say if it went badly. It did not go badly.', 3],
    [4, 'Small wins', 'Squat moved up again. The weekly trend for weight is finally clearly down, even though the daily numbers jump around.', 4],
  ] as const;

  for (const [daysAgo, title, content, mood] of entries) {
    const writtenAt = clock.at(daysAgo, 22, 10);
    if (writtenAt === null) continue;
    must(
      await writeJournal(db, { id: id(), writtenAt: isoFromMillis(writtenAt), zone: ZONE, title, content, moodAtWriting: mood }),
      'journal',
    );
  }

  for (let daysAgo = 30; daysAgo >= 1; daysAgo -= 1) {
    if (random() < 0.55) continue;
    const startedAt = clock.at(daysAgo, 22, 30);
    if (startedAt === null) continue;
    const before = 2 + Math.floor(random() * 2);
    must(
      await logPracticeSession(
        db,
        ENVELOPE,
        {
          id: id(),
          kind: random() > 0.3 ? 'meditation' : 'breathwork',
          startedAt: isoFromMillis(startedAt),
          zone: ZONE,
          durationMinutes: 8 + Math.floor(random() * 8),
          stateBefore: before,
          stateAfter: Math.min(5, before + 1),
        },
        id,
      ),
      'practice',
    );
  }
}
