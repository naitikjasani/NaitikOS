import { describe, expect, it } from 'vitest';

import { entryGlyph, entryTitle, withoutRepeats } from './entries';

const entry = (title: string, occurredAt = '2026-12-26T18:29:00.000Z', eventType = 'Mood.Logged') => ({
  title,
  occurredAt,
  eventType,
  detail: null,
});

describe('timeline entries', () => {
  it('names a generic observation by its metric', () => {
    expect(entryTitle({ eventType: 'Observation.Recorded', title: 'body.weight' })).toBe('Bodyweight');
    expect(entryTitle({ eventType: 'Workout.Started', title: 'Training session started' })).toBe('Training session started');
  });

  it('shows entries recorded together once', () => {
    const rows = [entry('Mood recorded'), entry('Mood recorded'), entry('Sleep recorded')];
    expect(withoutRepeats(rows).map((row) => row.title)).toEqual(['Mood recorded', 'Sleep recorded']);
  });

  it('keeps the same thing recorded at another time', () => {
    expect(withoutRepeats([entry('Mood recorded'), entry('Mood recorded', '2026-12-26T06:00:00.000Z')])).toHaveLength(2);
  });

  it('has a glyph for every type, known or not', () => {
    expect(entryGlyph('Sleep.Recorded')).toEqual({ icon: 'domain.sleep', pillar: 'sleep' });
    expect(entryGlyph('Something.New').icon).toBe('nav.timeline');
  });
});
