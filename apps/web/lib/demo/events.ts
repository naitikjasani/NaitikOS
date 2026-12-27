/**
 * The demo person's timeline.
 *
 * The timeline is a projection of domain events (ADR 0005), and those are
 * published by the API routes, which the seed does not go through. So the seed
 * collects the same drafts the routes would have built and publishes them
 * through the real event bus at the end: oldest first, because the timeline
 * pages by sequence.
 *
 * One difference from a request: the entries are gathered and written in one
 * statement, so a cold start does not pay for hundreds of small ones.
 */

import type { Database } from '@naitikos/db';
import { createEventStore, createTimelineRepository } from '@naitikos/db';
import { DEMO_PERSON } from '@naitikos/db/demo';
import {
  EVENT_TYPES,
  createEventBus,
  projectEvent,
  systemClock,
  type EventDraft,
  type Observation,
  type TimelineEntry,
} from '@naitikos/core';
import { ok } from '@naitikos/shared';

import {
  draftForClose,
  draftForSetLogged,
  draftForWorkoutCompleted,
  draftForWorkoutStarted,
  draftsForObservations,
} from '../platform/capture-events';
import type { CloseResult } from '../platform/capture';
import type { CloseSessionResult, LogSetResult } from '../platform/gym';
import { ZONE, must } from './kit';

const ACTOR = DEMO_PERSON.subjectId;

export type EventLog = {
  readonly drafts: readonly EventDraft[];
  observations(rows: readonly Observation[]): void;
  close(result: CloseResult): void;
  workoutStarted(session: { readonly id: string; readonly startedAt: string; readonly programId: string | null }): void;
  setLogged(result: LogSetResult): void;
  workoutCompleted(result: CloseSessionResult, endedAt: string): void;
};

/** Collects drafts, each built by the function the matching route uses. */
export function createEventLog(): EventLog {
  const drafts: EventDraft[] = [];
  return {
    drafts,
    observations(rows) {
      drafts.push(...draftsForObservations(rows, ACTOR));
    },
    close({ plan, committedObservations, fieldsAvailable }) {
      drafts.push(...draftsForObservations(committedObservations, ACTOR));
      const answered =
        plan.observations.filter((row) => row.metricKey !== 'system.daily_close.completed').length +
        plan.unchanged.length;
      drafts.push(
        draftForClose(plan.dayKey, plan.observedAt, plan.completionObservationId, answered, fieldsAvailable, ACTOR),
      );
    },
    workoutStarted(session) {
      drafts.push(draftForWorkoutStarted(session.id, session.startedAt, ACTOR, session.programId));
    },
    setLogged({ set, exercise }) {
      drafts.push(draftForSetLogged(set, exercise.name, ACTOR));
    },
    workoutCompleted(result, endedAt) {
      drafts.push(
        draftForWorkoutCompleted(
          result.session.id,
          endedAt,
          result.setCount,
          result.exerciseCount,
          result.durationMinutes,
          ACTOR,
        ),
      );
    },
  };
}

/** Publish what was collected, from `since` on. */
export async function publishTimeline(db: Database, log: EventLog, since: string): Promise<void> {
  const entries: TimelineEntry[] = [];
  const bus = createEventBus({
    store: createEventStore(db),
    ledger: { wasHandled: () => Promise.resolve(false), markHandled: () => Promise.resolve() },
    deadLetter: {
      record: (failure) => Promise.reject(new Error(`Demo seed: ${failure.eventType} could not be projected.`)),
    },
    clock: systemClock,
    newId: () => crypto.randomUUID(),
  });
  bus.register({
    name: 'demo.timeline',
    handles: EVENT_TYPES,
    isIdempotent: true,
    handle: (event) => {
      entries.push(projectEvent(event, ZONE));
      return Promise.resolve(ok(undefined));
    },
  });

  const drafts = log.drafts
    .filter((draft) => draft.occurredAt >= since)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  must(await bus.publish(drafts), 'timeline events');
  must(await createTimelineRepository(db).upsert(entries), 'timeline');
}
