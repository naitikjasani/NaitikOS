/**
 * The demo story, seeded into the real schema.
 *
 * The seed runs on every cold start of the public demo, so a change to any
 * contract it writes through would otherwise first show up as a dead site.
 */

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { systemClock } from '@naitikos/core';
import { createDemoDatabase, seedDemoData } from '@naitikos/db/demo';
import { createInsightRepository, type Database } from '@naitikos/db';

vi.mock('server-only', () => ({}));

let db: Database;

beforeAll(async () => {
  const { seedDemoHistory } = await import('./history');
  const demo = createDemoDatabase();
  await demo.migrated;
  await seedDemoData(demo.db, systemClock.now(), seedDemoHistory);
  db = demo.db;
}, 60_000);

/** Every table a screen reads and a visitor would otherwise find empty. */
const FILLED = [
  'anxiety_episode',
  'appointment',
  'ask_turn',
  'calendar_event',
  'career_entry',
  'condition',
  'crisis_plan',
  'document',
  'focus_session',
  'goal',
  'goal_progress_snapshot',
  'interaction',
  'lab_result',
  'learning_item',
  'life_event',
  'life_span',
  'meal',
  'meal_template',
  'media_object',
  'medication',
  'note',
  'nutrition_target',
  'person',
  'place',
  'prediction',
  'procedure',
  'product_event',
  'program_block',
  'review',
  'routine_log',
  'sample',
  'shopping_item',
  'side_effect',
  'skin_state',
  'skincare_product',
  'symptom',
  'therapy_session',
  'timeline_entry',
  'treatment_course',
  'trip',
  'visit',
];

describe('the demo story', () => {
  it.each(FILLED)('has something in %s', async (table) => {
    const rows = await db.execute<{ n: number }>(`select count(*)::int as n from "${table}"`);
    expect(rows[0]?.n).toBeGreaterThan(0);
  });

  it('has a confirmed insight in the inbox and an older one in the archive', async () => {
    const insights = createInsightRepository(db);
    const [inbox, all] = [await insights.inbox(), await insights.all()];
    if (!inbox.ok || !all.ok) throw new Error('the insights could not be read');
    expect(inbox.value.length).toBeGreaterThan(0);
    expect(all.value.some((row) => row.disposition === 'acted_on')).toBe(true);
  });
});
