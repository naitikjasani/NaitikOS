/**
 * The demo person's life outside their body: therapy and hard moments, goals,
 * people, places, reviews, work, learning and shopping.
 *
 * Every name, place of business and event is invented. Therapy sessions go in
 * directly, because the app reads them but has no form for them yet.
 */

import type { Database, ImportEventInput } from '@naitikos/db';
import {
  createEnquiryRepository,
  createGoalRepository,
  createLearningRepository,
  createLifeRepository,
  createMoneyRepository,
  createObservationRepository,
  createReviewRepository,
  createSocialRepository,
  createWorkRepository,
  schema,
  writeCrisisPlan,
} from '@naitikos/db';
import {
  assembleDraft,
  dayKeyInZone,
  draftToMarkdown,
  isPeriodClosed,
  isoFromMillis,
  parseAmount,
  periodContaining,
  validateCareerEntry,
  validateEvent,
  validateFocusSession,
  validateGoal,
  validateInteraction,
  validateLearningItem,
  validatePerson,
  validatePlace,
  validateSpan,
  validateTrip,
  validateVisit,
  zonedDayBounds,
  type CareerEntryKind,
  type InteractionKind,
  type LearningKind,
  type RelationshipKind,
} from '@naitikos/core';

import { logAnxietyEpisode } from '../platform/mind';
import { buildReviewInputs } from '../platform/reviews';
import { ENVELOPE, ZONE, clamp, id, must, tripSaturday, type Clock } from './kit';

/* ------------------------------------------------------------------ */
/* Mind                                                                */
/* ------------------------------------------------------------------ */

export async function seedSupport(db: Database, clock: Clock): Promise<void> {
  must(
    await writeCrisisPlan(db, {
      id: id(),
      warningSigns: 'Two bad nights in a row. Cancelling plans. Checking work messages after midnight.',
      copingStrategies: 'Walk around the block without the phone. Box breathing for five minutes. Call Riya even if there is nothing to say.',
      reasonsToLive: 'Family. The mountains in October. Things I have not learned to cook yet.',
      contacts: [
        { name: 'Riya', relationship: 'Sister', phone: null, notes: 'Any hour' },
        { name: 'Kabir', relationship: 'Friend', phone: null, notes: 'Lives ten minutes away' },
      ],
      professionalContacts: [
        { name: 'Tele-MANAS', relationship: 'National mental health helpline, India', phone: '14416', notes: 'Free, 24 hours' },
      ],
      reviewedAt: clock.on(20, 19),
    }),
    'crisis plan',
  );

  const EPISODES: readonly (readonly [
    daysAgo: number, hour: number, minutes: number, intensity: number, symptoms: string, trigger: string, coping: string, outcome: string,
  ])[] = [
    [81, 23, 40, 4, 'Racing heart, tight chest', 'Work message late at night', 'Breathing, put the phone away', 'Eased after half an hour'],
    [73, 10, 25, 4, 'Shaky hands', 'Stand-up meeting', 'Stepped outside', 'Went back in'],
    [62, 19, 30, 3, 'Restless', 'Crowded metro', 'Music, got off a stop early', 'Fine once walking'],
    [54, 22, 45, 4, 'Tight chest', 'Thinking about the review', 'Wrote it down', 'Slept late'],
    [43, 9, 20, 3, 'Stomach in knots', 'Phone call with the bank', 'Made a list first', 'Call went well'],
    [29, 21, 15, 3, 'Restless', 'No clear reason', 'Walk after dinner', 'Passed quickly'],
    [10, 22, 35, 4, 'Racing thoughts', 'Presentation the next day', 'Box breathing, called Riya', 'Slept five hours'],
    [5, 18, 10, 2, 'Fidgety', 'Long queue', 'Counted breaths', 'Gone in ten minutes'],
  ];
  for (const [daysAgo, hour, minutes, intensity, physicalSymptoms, trigger, copingResponse, outcome] of EPISODES) {
    const startedAt = clock.on(daysAgo, hour, 10);
    must(
      await logAnxietyEpisode(
        db,
        ENVELOPE,
        {
          id: id(),
          startedAt,
          endedAt: isoFromMillis(Date.parse(startedAt) + minutes * 60_000),
          zone: ZONE,
          intensity,
          physicalSymptoms,
          trigger,
          copingResponse,
          outcome,
        },
        id,
      ),
      'anxiety episode',
    );
  }

  const session = (
    daysAgo: number,
    followUp: number,
    themes: string,
    actions: readonly (readonly [text: string, dueDaysAgo: number, doneDaysAgo: number | null])[],
  ): typeof schema.therapySession.$inferInsert => ({
    id: id(),
    occurredAt: clock.on(daysAgo, 18, 30),
    zone: ZONE,
    therapist: 'Meera',
    modality: 'CBT',
    themes,
    actionItems: actions.map(([text, due, done]) => ({
      text,
      dueAt: clock.on(due, 12),
      completedAt: done === null ? null : clock.on(done, 21),
    })),
    followUpAt: clock.on(followUp, 18, 30),
  });
  await db.insert(schema.therapySession).values([
    session(70, 56, 'Work messages at night, and what happens if I do not answer.', [['Mute work apps after nine', 63, 64]]),
    session(56, 42, 'The gap between how a meeting feels and how it goes.', [['Write down one prediction before each review', 45, 44]]),
    session(42, 28, 'Saying no to one thing a week.', [['Decline one meeting', 35, 33], ['Plan a weekend with no laptop', 30, 31]]),
    session(28, 14, 'Sleep, and why the good weeks were good.', [['Lights out by eleven on weekdays', 14, null]]),
    session(14, 0, 'Preparing for the presentation.', [['Rehearse out loud twice', 10, 10], ['Plan something nice for afterwards', 8, 7]]),
    session(1, -13, 'Looking back at the presentation. What helped.', [['Keep the evening walk going', -6, null], ['Talk to manager about on-call hours', -9, null]]),
  ]);
}

/* ------------------------------------------------------------------ */
/* Life                                                                */
/* ------------------------------------------------------------------ */

export async function seedLife(db: Database, clock: Clock): Promise<void> {
  const social = createSocialRepository(db);

  /* People, and when they last spoke. */
  const PEOPLE: readonly {
    name: string;
    relationship: RelationshipKind;
    context: string | null;
    birthday: string | null;
    cadence: number | null;
    spoke: readonly (readonly [daysAgo: number, kind: InteractionKind, note: string | null])[];
  }[] = [
    { name: 'Riya', relationship: 'family', context: 'Sister, in Pune', birthday: clock.dayKey(-12).slice(4).replace(/^-/u, '--'), cadence: 7, spoke: [[2, 'call', 'Planning her birthday.'], [9, 'call', null], [17, 'video', null], [24, 'call', null]] },
    { name: 'Ma', relationship: 'family', context: null, birthday: '--03-08', cadence: 4, spoke: [[1, 'call', null], [4, 'call', null], [8, 'video', 'Recipe for dal.'], [31, 'in_person', 'Weekend at home.']] },
    { name: 'Kabir', relationship: 'friend', context: 'College, now lives nearby', birthday: '--07-19', cadence: 14, spoke: [[6, 'in_person', 'Badminton and dosa.'], [19, 'in_person', null], [33, 'message', null]] },
    { name: 'Tara', relationship: 'friend', context: 'Hiking group', birthday: null, cadence: 21, spoke: [[37, 'in_person', 'The lake walk.'], [58, 'message', null]] },
    { name: 'Dev', relationship: 'friend', context: 'Old flatmate, moved to Berlin', birthday: '--11-02', cadence: 30, spoke: [[55, 'video', 'Long catch-up.']] },
    { name: 'Ananya', relationship: 'colleague', context: 'On the payments team', birthday: null, cadence: null, spoke: [[3, 'in_person', 'Dry run of the talk.']] },
    { name: 'Meera', relationship: 'professional', context: 'Therapist', birthday: null, cadence: 14, spoke: [[1, 'in_person', null], [14, 'in_person', null]] },
  ];
  for (const person of PEOPLE) {
    const saved = must(
      await social.savePerson(
        must(
          validatePerson({
            id: id(),
            name: person.name,
            relationship: person.relationship,
            context: person.context,
            birthday: person.birthday,
            cadenceDays: person.cadence,
          }),
          `person ${person.name}`,
        ),
      ),
      `person ${person.name}`,
    );
    for (const [daysAgo, kind, note] of person.spoke) {
      const occurredAt = clock.on(daysAgo, 19, 30);
      must(
        await social.recordInteraction(
          must(
            validateInteraction({ id: id(), personId: saved.id, kind, occurredAt, zone: ZONE, dayKey: dayKeyInZone(occurredAt, ZONE), note }),
            'interaction',
          ),
        ),
        'interaction',
      );
    }
  }

  /* Places, two trips, and where each day was spent. */
  const place = async (name: string, kind: 'home' | 'city' | 'venue' | 'workplace', notes: string | null): Promise<string> =>
    must(
      await social.savePlace(must(validatePlace({ id: id(), name, kind, countryCode: 'IN', zone: ZONE, notes }), `place ${name}`)),
      `place ${name}`,
    ).id;
  const trip = async (title: string, purpose: 'leisure' | 'family' | 'work', from: number, to: number, notes: string): Promise<string> =>
    must(
      await social.saveTrip(
        must(
          validateTrip({ id: id(), title, purpose, startedOn: clock.dayKey(from), endedOn: clock.dayKey(to), notes }),
          `trip ${title}`,
        ),
      ),
      `trip ${title}`,
    ).id;
  const visit = async (placeId: string, tripId: string | null, from: number, to: number | null, notes: string | null = null): Promise<void> => {
    must(
      await social.saveVisit(
        must(
          validateVisit({
            id: id(),
            placeId,
            tripId,
            arrivedOn: clock.dayKey(from),
            departedOn: to === null ? null : clock.dayKey(to),
            notes,
          }),
          'visit',
        ),
      ),
      'visit',
    );
  };
  const home = await place('Bengaluru', 'home', 'Home since 2023');
  const family = await place('Pune', 'city', 'Family');
  const hills = await place('Coorg', 'city', null);
  await place('Neighbourhood gym', 'venue', 'Quiet before seven');
  await place('Office', 'workplace', 'Tuesdays and Thursdays');
  const away = tripSaturday(clock);
  const weekend = await trip('Weekend in the hills', 'leisure', away, away - 1, 'Rain, coffee, a long walk.');
  const visitHome = await trip('Family visit', 'family', 66, 62, 'Festival week.');
  await visit(home, null, 200, 66);
  await visit(family, visitHome, 66, 62);
  await visit(home, null, 62, away);
  await visit(hills, weekend, away, away - 1);
  await visit(home, null, away - 1, null);

  /* The long view. */
  const life = createLifeRepository(db);
  const span = async (kind: 'era' | 'chapter', title: string, description: string, from: number, to: number | null, parentId: string | null, slot: number): Promise<string> =>
    must(
      await life.saveSpan(
        must(
          validateSpan({ id: id(), kind, title, description, startedAt: clock.on(from, 12), endedAt: to === null ? null : clock.on(to, 12), parentId, slot }),
          `span ${title}`,
        ),
      ),
      `span ${title}`,
    ).id;
  const moment = async (title: string, description: string | null, daysAgo: number, spanId: string, significance: number): Promise<void> => {
    must(
      await life.saveEvent(
        must(validateEvent({ id: id(), title, description, occurredAt: clock.on(daysAgo, 12), spanId, significance }), `event ${title}`),
      ),
      `event ${title}`,
    );
  };
  const study = await span('era', 'University', 'Four years, one good set of friends.', 3_300, 1_850, null, 1);
  const working = await span('era', 'Working life', 'From first job to now.', 1_850, null, null, 2);
  await span('chapter', 'First job', 'Learned to ship, learned to rest too late.', 1_850, 1_100, working, 3);
  const bengaluru = await span('chapter', 'Bengaluru', 'New city, own flat, payments team.', 1_100, null, working, 4);
  await moment('Graduated', null, 1_880, study, 5);
  await moment('Moved to Bengaluru', 'Two suitcases and a bicycle.', 1_100, bengaluru, 5);
  await moment('First half marathon', 'Slow, and finished.', 700, bengaluru, 4);
  await moment('Joined the payments team', null, 420, bengaluru, 4);
  await moment('Gave the big presentation', 'It did not go badly.', 9, bengaluru, 3);
}

/* ------------------------------------------------------------------ */
/* Goals and reviews                                                   */
/* ------------------------------------------------------------------ */

export async function seedGoals(db: Database, clock: Clock): Promise<void> {
  const goals = createGoalRepository(db);
  const goal = async (
    title: string,
    description: string,
    from: number,
    horizon: number,
    targets: readonly (readonly [metricKey: string, comparator: 'at_least' | 'at_most', value: string, unit: string, windowDays: number])[],
  ): Promise<string> => {
    const valid = must(
      validateGoal({
        id: id(),
        title,
        description,
        startedAt: clock.on(from, 9),
        horizonAt: clock.on(-horizon, 9),
        targets: targets.map(([metricKey, comparator, targetValue, unit, windowDays]) => ({
          id: id(),
          metricKey,
          comparator,
          targetValue,
          unit,
          windowDays,
        })),
      }),
      `goal ${title}`,
    );
    return must(await goals.create(valid), `goal ${title}`).id;
  };

  await goal('Reach 74 kg, slowly', 'No crash diets. A steady line down.', 88, 45, [['body.weight', 'at_most', '74', 'kg', 28]]);
  await goal('Sleep seven and a half hours', 'The one that moves everything else.', 60, 60, [['body.sleep.duration', 'at_least', '7.5', 'h', 28]]);
  await goal('Eat enough protein', 'On training days and rest days.', 40, 50, [['nutrition.protein', 'at_least', '120', 'g', 28]]);
  const walking = await goal('Walk more', 'Eight thousand steps on an average day.', 85, 5, [['body.steps', 'at_least', '8000', 'count', 28]]);
  must(
    await goals.close({ id: walking, status: 'achieved', closingNote: 'The evening walk did most of it. Keeping the habit, not the goal.', at: clock.on(7, 20) }),
    'achieved goal',
  );
}

export async function seedReviews(db: Database, clock: Clock): Promise<void> {
  const reviews = createReviewRepository(db);
  const today = clock.dayKey(0);

  const draft = async (kind: 'weekly' | 'monthly', daysAgo: number): Promise<string | null> => {
    const period = periodContaining(kind, clock.dayKey(daysAgo));
    if (period === null || !isPeriodClosed(period, today)) return null;
    const first = zonedDayBounds(period.fromDayKey, ZONE);
    const last = zonedDayBounds(period.toDayKey, ZONE);
    if (first === null || last === null) return null;
    const inputs = must(await buildReviewInputs(db, period, ZONE), 'review inputs');
    return must(
      await reviews.upsertDraft({
        id: id(),
        kind: period.kind,
        periodStart: first.start,
        periodEnd: last.end,
        draftContent: draftToMarkdown(assembleDraft(inputs)),
        at: clock.on(0, 0),
      }),
      'review draft',
    ).id;
  };

  await draft('weekly', 7);
  const earlier = await draft('weekly', 14);
  await draft('monthly', 31);
  if (earlier !== null) {
    must(
      await reviews.saveEdit({
        id: earlier,
        editedContent: [
          '## What went well',
          'Presentation week, and it went fine. Trained three times even so. Called Riya instead of scrolling.',
          '',
          '## What did not',
          'One five-hour night, and I felt it for two days. The evening skin routine is slipping.',
          '',
          '## Next week',
          'Lights out by eleven on weekdays. That is the only thing I am changing.',
        ].join('\n'),
        state: 'complete',
        at: clock.on(0, 0),
      }),
      'finished review',
    );
  }
}

/* ------------------------------------------------------------------ */
/* Work, learning, calendar                                            */
/* ------------------------------------------------------------------ */

export async function seedWorkLife(db: Database, clock: Clock, random: () => number): Promise<void> {
  const work = createWorkRepository(db);
  const learning = createLearningRepository(db);
  const projects = must(await work.projects(), 'projects');
  const projectId = (start: string): string | null => projects.find((project) => project.name.startsWith(start))?.id ?? null;
  const payments = projectId('Payments');
  const tracker = projectId('Habit');
  const talk = projectId('Team');

  /* The career log */
  const CAREER: readonly (readonly [CareerEntryKind, string, string, number, string | null, string | null, boolean, readonly string[]])[] = [
    ['shipped', 'Webhook retries with backoff', 'Failed deliveries fell to almost nothing in the first week.', 23, payments, null, true, ['Reliability', 'Queues']],
    ['incident', 'Payment timeouts on a Friday night', 'Found a connection pool set too small. Wrote the note, added the alert.', 13, payments, null, true, ['Incident response', 'Postgres']],
    ['feedback', '"Your write-ups save us an hour each time."', 'From Ananya, after the timeout note.', 11, payments, 'Ananya', false, ['Writing']],
    ['artifact', 'Idempotent charges: a one-page explainer', 'Now part of the onboarding reading list.', 40, payments, null, true, ['API design', 'Writing']],
    ['recognition', 'Called out at the monthly all-hands', 'For the refund migration, done with no downtime.', 8, payments, 'Engineering lead', true, ['Migrations']],
    ['review', 'Mid-year review', 'Strong on delivery. Next step is leading a project end to end.', 75, null, 'Manager', true, ['Leadership']],
    ['shipped', 'Tech talk on caching', 'Dry run done, slides final.', 2, talk, null, false, ['Speaking', 'Caching']],
    ['role_change', 'Joined the payments team', 'Moved from internal tools.', 420, null, null, true, ['Payments']],
  ];
  for (const [kind, title, detail, daysAgo, project, attributedTo, isVisibleToLeadership, skills] of CAREER) {
    must(
      await work.recordCareerEntry(
        must(
          validateCareerEntry({ id: id(), kind, title, detail, occurredAt: clock.on(daysAgo, 16), projectId: project, attributedTo, isVisibleToLeadership, skills }),
          `career ${title}`,
        ),
        ZONE,
      ),
      `career ${title}`,
    );
  }

  /* Learning. Titles are generic on purpose. */
  const ITEMS: readonly {
    kind: LearningKind;
    title: string;
    total: number | null;
    unit: string | null;
    skills: readonly string[];
    status: 'queued' | 'in_progress' | 'finished' | 'abandoned';
    done: number | null;
    synthesis?: string;
    reason?: string;
    notes?: readonly string[];
  }[] = [
    { kind: 'book', title: 'A field guide to databases', total: 420, unit: 'pages', skills: ['Postgres'], status: 'in_progress', done: 265, notes: ['An index is a second copy of the data, and every write pays for it.', 'Isolation levels are about which surprises you agree to live with.'] },
    { kind: 'course', title: 'React Native, from nothing', total: 24, unit: 'lessons', skills: ['React Native'], status: 'in_progress', done: 15, notes: ['Measure on a real phone. The simulator lies about scrolling.'] },
    { kind: 'book', title: 'Speaking without slides', total: 180, unit: 'pages', skills: ['Speaking'], status: 'finished', done: 180, synthesis: 'One idea per talk. If the audience leaves with two, they leave with none.', notes: ['Open with the problem, never with yourself.'] },
    { kind: 'paper', title: 'Cache stampedes and how to avoid them', total: 14, unit: 'pages', skills: ['Caching'], status: 'finished', done: 14, synthesis: 'Refresh early and at random, so nobody arrives at the same moment.' },
    { kind: 'talk', title: 'Designing payment systems that can retry', total: null, unit: null, skills: ['Payments', 'Reliability'], status: 'queued', done: null },
    { kind: 'article', title: 'Writing incident notes people read', total: null, unit: null, skills: ['Writing'], status: 'queued', done: null },
    { kind: 'book', title: 'The productivity system to end all systems', total: 310, unit: 'pages', skills: [], status: 'abandoned', done: 70, reason: 'Good first chapter, then the same chapter again.' },
  ];
  for (const item of ITEMS) {
    const created = must(
      await learning.createItem(
        must(
          validateLearningItem({ id: id(), kind: item.kind, title: item.title, totalUnits: item.total, unitLabel: item.unit, skills: item.skills }),
          `learning ${item.title}`,
        ),
      ),
      `learning ${item.title}`,
    );
    if (item.status !== 'queued') {
      must(
        await learning.setProgress({
          id: created.id,
          status: item.status,
          completedUnits: item.done,
          synthesis: item.synthesis ?? null,
          abandonedReason: item.reason ?? null,
          at: clock.on(item.status === 'in_progress' ? 1 : 16, 21),
        }),
        `learning progress ${item.title}`,
      );
    }
    for (const content of item.notes ?? []) {
      must(await learning.addNote({ id: id(), learningItemId: created.id, content }), 'learning note');
    }
  }

  /* Focus sessions on weekday mornings. */
  for (let daysAgo = 34; daysAgo >= 0; daysAgo -= 1) {
    const weekend = clock.weekday(daysAgo) >= 6;
    if (random() < (weekend ? 0.75 : 0.2)) continue;
    const start = clock.at(daysAgo, weekend ? 11 : 10, 5 + Math.floor(random() * 25));
    const minutes = 45 + Math.floor(random() * 60);
    if (start === null || clock.at(daysAgo, 13) === null) continue;
    const startedAt = isoFromMillis(start);
    const interruptions = Math.floor(random() * 4);
    must(
      await learning.recordSession(
        must(
          validateFocusSession({
            id: id(),
            startedAt,
            endedAt: isoFromMillis(start + minutes * 60_000),
            zone: ZONE,
            dayKey: dayKeyInZone(startedAt, ZONE),
            projectId: weekend ? tracker : daysAgo % 4 === 0 ? talk : payments,
            label: weekend ? 'Side project' : daysAgo % 4 === 0 ? 'Talk preparation' : 'Deep work',
            quality: clamp(5 - interruptions, 2, 5),
            interruptions,
          }),
          'focus session',
        ),
      ),
      'focus session',
    );
  }

  /* A calendar: five weeks behind, two ahead. */
  const events: ImportEventInput[] = [];
  const event = (title: string, daysAgo: number, hour: number, minute: number, minutes: number, attendees: number, extra: Partial<ImportEventInput> = {}): void => {
    const startsAt = clock.on(daysAgo, hour, minute);
    events.push({
      id: id(),
      source: 'ics',
      externalId: `demo-${title}-${String(daysAgo)}`,
      calendarName: 'Work',
      title,
      location: null,
      startsAt,
      endsAt: isoFromMillis(Date.parse(startsAt) + minutes * 60_000),
      zone: ZONE,
      isAllDay: false,
      isAccepted: true,
      attendeeCount: attendees,
      isTravel: false,
      ...extra,
    });
  };
  for (let daysAgo = 34; daysAgo >= -13; daysAgo -= 1) {
    const weekday = clock.weekday(daysAgo);
    if (weekday >= 6) continue;
    event('Stand-up', daysAgo, 9, 45, 15, 7);
    if (weekday === 1) event('Sprint planning', daysAgo, 11, 30, 60, 8);
    if (weekday === 2) event('One-to-one with manager', daysAgo, 15, 0, 30, 2);
    if (weekday === 3) event('Design review', daysAgo, 14, 0, 60, 6);
    if (weekday === 4) event('Payments sync', daysAgo, 16, 0, 45, 5);
    if (weekday === 5 && daysAgo % 2 === 0) event('Demo and retro', daysAgo, 16, 30, 60, 9);
  }
  event('Quarterly presentation', 9, 11, 0, 60, 24);
  event('Tech talk: caching', -3, 17, 0, 30, 40);
  event('Train to Coorg', 31, 6, 30, 330, 1, { calendarName: 'Personal', isTravel: true });
  must(await learning.importEvents(events, clock.on(0, 0)), 'calendar');
}

/* ------------------------------------------------------------------ */
/* Shopping                                                            */
/* ------------------------------------------------------------------ */

export async function seedShopping(db: Database, clock: Clock): Promise<void> {
  const money = createMoneyRepository(db);
  const item = async (
    name: string,
    category: 'groceries' | 'shopping' | 'fitness' | 'supplements' | 'health',
    amount: string,
    quantity: number,
    note: string | null,
    boughtDaysAgo: number | null = null,
  ): Promise<void> => {
    const amountMinor = must(parseAmount(amount, 'INR'), `price ${name}`).amountMinor;
    const itemId = id();
    must(await money.saveShoppingItem({ id: itemId, name, category, quantity, amountMinor, currency: 'INR', note }), `shopping ${name}`);
    if (boughtDaysAgo === null) return;
    const at = clock.on(boughtDaysAgo, 18);
    must(
      await money.markPurchased({
        id: itemId,
        at,
        transactionId: null,
        amountMinor,
        currency: 'INR',
      }),
      `bought ${name}`,
    );
  };
  await item('Running shoes', 'fitness', '4500.00', 1, 'Old pair has done 700 km');
  await item('Sunscreen SPF 50', 'health', '650.00', 1, 'Two weeks left in this one');
  await item('Rolled oats, 1 kg', 'groceries', '210.00', 2, null);
  await item('Birthday present for Riya', 'shopping', '2000.00', 1, 'Something for the kitchen');
  await item('Desk lamp', 'shopping', '1800.00', 1, null, 12);
  await item('Vitamin D3 tablets', 'supplements', '320.00', 1, null, 5);
}

/* ------------------------------------------------------------------ */
/* Saved questions                                                     */
/* ------------------------------------------------------------------ */

/**
 * Two lines of enquiry with answers. The prose carries no figures: each `{n}`
 * points at a stored reading, and the app fills in the number, as it does for
 * a real answer.
 */
export async function seedQuestions(db: Database, clock: Clock): Promise<void> {
  const enquiry = createEnquiryRepository(db);
  const observations = createObservationRepository(db);

  const reading = async (metricKey: string, fromDaysAgo: number, untilDaysAgo: number): Promise<string> => {
    const rows = must(
      await observations.query({ metricKeys: [metricKey], from: clock.on(fromDaysAgo, 0), until: clock.on(untilDaysAgo, 0), currentOnly: true, limit: 1 }),
      metricKey,
    );
    const row = rows[0];
    if (row === undefined) throw new Error(`Demo seed: no ${metricKey} to answer with.`);
    return row.id;
  };
  const ref = (observationId: string) => ({ kind: 'observation' as const, observationId });

  const ask = async (
    threadId: string,
    question: string,
    kind: string,
    windowDays: number,
    daysAgo: number,
    paragraphs: readonly { readonly template: string; readonly references: readonly unknown[] }[],
    omitted: string,
  ): Promise<void> => {
    must(
      await enquiry.addTurn({
        id: id(),
        threadId,
        question,
        kind,
        windowDays,
        answer: { kind, paragraphs, omitted, answerable: true },
        omitted,
        problem: null,
        interactionId: null,
        askedAt: clock.on(daysAgo, 20),
      }),
      'saved answer',
    );
  };

  const weight = must(await enquiry.saveThread({ id: id(), title: 'Is the weight really coming down?', note: 'Checking the trend, not single mornings.' }), 'thread');
  await ask(
    weight.id,
    'How has my weight changed over the last three months?',
    'temporal',
    90,
    2,
    [
      {
        template: 'Near the start of this period you weighed {0}. The most recent reading is {1}.',
        references: [ref(await reading('body.weight', 89, 80)), ref(await reading('body.weight', 6, 0))],
      },
      {
        template: 'Single mornings move up and down by more than a week of real change, so the direction over many weeks says more than any one of them.',
        references: [],
      },
    ],
    'Meals before the last four weeks were not logged, so nothing here compares weight with what you ate.',
  );

  const nights = must(await enquiry.saveThread({ id: id(), title: 'What do good nights look like?', note: null }), 'thread');
  await ask(
    nights.id,
    'How did I sleep before the presentation, compared with this week?',
    'comparative',
    30,
    5,
    [
      {
        template: 'The night around the presentation is recorded as {0}. The latest night on record is {1}.',
        references: [ref(await reading('body.sleep.duration', 10, 8)), ref(await reading('body.sleep.duration', 7, 0))],
      },
    ],
    'Two nights are not a pattern. This does not say what caused either one.',
  );
}
