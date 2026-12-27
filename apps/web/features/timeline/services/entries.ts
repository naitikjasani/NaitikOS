/**
 * How a timeline entry reads on a screen.
 *
 * The stored entry says which kind of event it was and carries no values
 * (ADR 0005), so everything here is a name, a glyph or a grouping.
 */

import type { IconName } from '@naitikos/design-system';

import { metricName } from '@/lib/format/metric';

type Entry = { readonly eventType: string; readonly occurredAt: string; readonly title: string; readonly detail: string | null };

/** `Observation.Recorded` stores the metric's key as its title; a person reads its name. */
export function entryTitle(entry: Pick<Entry, 'eventType' | 'title'>): string {
  return entry.eventType === 'Observation.Recorded' ? metricName(entry.title) : entry.title;
}

const GLYPHS: Readonly<Record<string, { readonly icon: IconName; readonly pillar?: string }>> = {
  Mood: { icon: 'domain.mood', pillar: 'mind' },
  Journal: { icon: 'domain.journal', pillar: 'mind' },
  Practice: { icon: 'domain.practice', pillar: 'mind' },
  AnxietyEpisode: { icon: 'domain.mood', pillar: 'mind' },
  Sleep: { icon: 'domain.sleep', pillar: 'sleep' },
  Workout: { icon: 'domain.gym', pillar: 'gym' },
  Weight: { icon: 'domain.composition', pillar: 'body' },
  BodyMeasurement: { icon: 'domain.composition', pillar: 'body' },
  SkinRoutine: { icon: 'domain.skin', pillar: 'body' },
  SkinState: { icon: 'domain.skin', pillar: 'body' },
  Medication: { icon: 'domain.medication', pillar: 'body' },
  Supplement: { icon: 'domain.medication', pillar: 'body' },
  Appointment: { icon: 'domain.appointment', pillar: 'body' },
  Meal: { icon: 'domain.nutrition', pillar: 'nutrition' },
  Goal: { icon: 'domain.goal', pillar: 'life' },
  Task: { icon: 'domain.task', pillar: 'work' },
};

/** The glyph for an event type, by its domain: the part before the dot. */
export function entryGlyph(eventType: string): { readonly icon: IconName; readonly pillar?: string } {
  return GLYPHS[eventType.split('.')[0] ?? ''] ?? { icon: 'nav.timeline' };
}

/**
 * One row for what was recorded in one go.
 *
 * A Daily Close writes mood, energy and anxiety as three events that all read
 * "Mood recorded", at the same moment. The overview shows that once; the day's
 * own page still lists every entry.
 */
export function withoutRepeats<T extends Entry>(entries: readonly T[]): readonly T[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = `${entry.occurredAt}|${entryTitle(entry)}|${entry.detail ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
