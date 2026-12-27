/**
 * The demo person's body: food, skin, teeth, clinical history and devices.
 *
 * Written through the services the API routes call wherever the app has one.
 * Rows go in directly only where it has none (skincare products, treatment
 * courses, photo records) or where one insert replaces hundreds of identical
 * calls (routine logs), because this runs on every cold start.
 */

import type { Database } from '@naitikos/db';
import {
  createFoodRepository,
  createHealthRepository,
  createMealRepository,
  createMetricRepository,
  createNutritionTargetRepository,
  createSampleRepository,
  createSkinRepository,
  defineRoutine,
  registerMedication,
  schema,
} from '@naitikos/db';
import { isoFromMillis, normaliseBatch, planSymptom, planVitalReading, type RawSample } from '@naitikos/core';

import { confirmLabResults, fileDocument } from '../platform/documents';
import { healthWriteContext } from '../platform/health';
import { nutritionWriteContext } from '../platform/nutrition';
import { logSkinDay } from '../platform/skin';
import { ENVELOPE, ZONE, clamp, fixed, id, must, type Clock } from './kit';

/* ------------------------------------------------------------------ */
/* Food                                                                */
/* ------------------------------------------------------------------ */

type Plate = readonly (readonly [food: string, quantity: number])[];

const BREAKFAST: Plate = [['Oats, rolled', 60], ['Milk, toned', 200], ['Banana', 120], ['Whey protein isolate', 30]];
const EGG_BREAKFAST: Plate = [['Egg, whole', 150], ['Bread, whole wheat', 60], ['Coffee with milk', 150]];
const DAL_LUNCH: Plate = [['Roti, wheat', 120], ['Toor dal, cooked', 200], ['Mixed vegetable sabzi', 150], ['Curd', 100]];
const RAJMA_LUNCH: Plate = [['Rice, cooked white', 220], ['Rajma, cooked', 220], ['Curd', 120]];
const PANEER_DINNER: Plate = [['Palak paneer', 220], ['Roti, wheat', 100], ['Curd', 100]];
const TOFU_DINNER: Plate = [['Tofu', 180], ['Rice, cooked white', 160], ['Mixed vegetable sabzi', 180]];
const SNACK: Plate = [['Greek yoghurt', 170], ['Almonds', 20], ['Apple', 150]];

/** Four weeks of meals, three saved meals, and targets that changed once. */
export async function seedNutrition(db: Database, clock: Clock, random: () => number): Promise<void> {
  const foods = createFoodRepository(db);
  const meals = createMealRepository(db);
  const targets = createNutritionTargetRepository(db);

  must(
    await foods.create({
      id: id(),
      name: 'Homemade granola',
      brand: null,
      isVegetarian: true,
      isVegan: true,
      proteinSource: 'grain_other',
      version: {
        id: id(),
        basisQuantity: '100',
        basisUnit: 'g',
        servingQuantity: '45',
        servingUnit: 'g',
        servingLabel: '1 small bowl',
        effectiveFrom: clock.on(70, 10),
        sourceNote: 'Worked out from the recipe',
        nutrients: [
          { key: 'energy', amount: '452', unit: 'kcal' },
          { key: 'protein', amount: '11', unit: 'g' },
          { key: 'carbohydrate', amount: '58', unit: 'g' },
          { key: 'fat', amount: '19', unit: 'g' },
          { key: 'fibre', amount: '8', unit: 'g' },
        ],
      },
    }),
    'custom food',
  );

  const all = must(await foods.all(), 'foods');
  const byName = new Map(all.map((food) => [food.name, food.id]));
  const versions = must(await foods.versionsFor(all.map((food) => food.id)), 'food versions');
  const versionOf = new Map(versions.map((version) => [version.foodId, version]));
  const resolve = (name: string): { foodId: string; versionId: string; unit: string } => {
    const foodId = byName.get(name);
    const version = foodId === undefined ? undefined : versionOf.get(foodId);
    if (foodId === undefined || version === undefined) throw new Error(`Demo seed: no food named ${name}`);
    return { foodId, versionId: version.id, unit: version.basisUnit };
  };

  const template = async (name: string, slot: string, plate: Plate): Promise<string> => {
    const saved = must(
      await meals.saveTemplate({
        id: id(),
        name,
        slot,
        items: plate.map(([food, quantity]) => {
          const found = resolve(food);
          return { foodId: found.foodId, quantity: String(quantity), unit: found.unit };
        }),
        lastUsedAt: null,
        timesUsed: 0,
      }),
      `saved meal ${name}`,
    );
    return saved.id;
  };
  const usualBreakfast = await template('Usual oats breakfast', 'breakfast', BREAKFAST);
  const dalLunch = await template('Dal, roti and sabzi', 'lunch', DAL_LUNCH);
  await template('Paneer dinner', 'dinner', PANEER_DINNER);

  const target = async (daysAgo: number, phase: string, metricKey: string, value: string, unit: string): Promise<void> => {
    must(
      await targets.setTarget({
        id: id(),
        phase,
        effectiveFrom: clock.on(daysAgo, 0),
        metricKey,
        targetValue: value,
        unit,
        toleranceLow: null,
        toleranceHigh: null,
      }),
      `target ${metricKey}`,
    );
  };
  await target(150, 'Maintenance', 'nutrition.energy', '2450', 'kcal');
  await target(150, 'Maintenance', 'nutrition.protein', '100', 'g');
  await target(89, 'Slow cut', 'nutrition.energy', '2050', 'kcal');
  await target(89, 'Slow cut', 'nutrition.protein', '120', 'g');
  await target(89, 'Slow cut', 'nutrition.carbohydrate', '230', 'g');
  await target(89, 'Slow cut', 'nutrition.fat', '65', 'g');
  await target(89, 'Slow cut', 'nutrition.fibre', '30', 'g');

  const context = nutritionWriteContext(must(await createMetricRepository(db).registry(), 'metrics'), ENVELOPE);
  const log = async (
    at: number | null,
    slot: string,
    plate: Plate,
    tier: 'template' | 'suggestion' | 'parsed' | 'manual',
    templateId: string | null = null,
    note: string | null = null,
  ): Promise<string | null> => {
    if (at === null) return null;
    const mealId = id();
    const portion = tier === 'template' ? 1 : 0.9 + random() * 0.25;
    must(
      await meals.logMeal(
        {
          id: mealId,
          eatenAt: isoFromMillis(at),
          zone: ZONE,
          slot,
          note,
          templateId,
          captureTier: tier,
          items: plate.map(([food, quantity]) => {
            const found = resolve(food);
            return {
              id: id(),
              foodVersionId: found.versionId,
              quantity: String(Math.round((quantity * portion) / 5) * 5),
              unit: found.unit,
              parsedFromText: null,
            };
          }),
        },
        context,
      ),
      'meal',
    );
    return mealId;
  };

  for (let daysAgo = 27; daysAgo >= 0; daysAgo -= 1) {
    if (daysAgo === 11 || daysAgo === 20) continue; // Two days nobody logged.
    const weekend = clock.weekday(daysAgo) >= 6;
    const even = daysAgo % 2 === 0;

    if (weekend) await log(clock.at(daysAgo, 9, 40), 'breakfast', EGG_BREAKFAST, 'suggestion');
    else await log(clock.at(daysAgo, 8, 30), 'breakfast', BREAKFAST, 'template', usualBreakfast);

    if (even) await log(clock.at(daysAgo, 13, 20), 'lunch', DAL_LUNCH, 'template', dalLunch);
    else await log(clock.at(daysAgo, 13, 35), 'lunch', RAJMA_LUNCH, 'suggestion');

    if (random() > 0.4) await log(clock.at(daysAgo, 17, 15), 'snack', SNACK, 'parsed');
    await log(clock.at(daysAgo, 20, 45), 'dinner', even ? PANEER_DINNER : TOFU_DINNER, even ? 'suggestion' : 'manual');
  }

  /* One meal logged twice and taken back out, so the audit log has a deletion. */
  const duplicate = await log(clock.at(3, 13, 22), 'lunch', RAJMA_LUNCH, 'suggestion');
  if (duplicate !== null) {
    must(await meals.deleteMeal(duplicate, clock.on(3, 13, 25)), 'duplicate meal');
    await db.insert(schema.auditLog).values({
      id: id(),
      entityType: 'meal',
      entityId: duplicate,
      operation: 'soft_delete',
      actor: 'user',
      changeReason: 'Logged twice by mistake',
    });
  }
}

/* ------------------------------------------------------------------ */
/* Routines: skin and teeth                                            */
/* ------------------------------------------------------------------ */

type RoutineStory = {
  readonly kind: 'skincare' | 'dental';
  readonly period: 'am' | 'pm';
  readonly name: string;
  readonly expectedAt: string;
  readonly hour: number;
  readonly steps: readonly (readonly [label: string, instructions: string | null])[];
  /** How likely a step is to be done that many days ago. */
  readonly rate: (daysAgo: number) => number;
};

/*
 * Two stretches fall away from the usual rate on purpose: the evening routine
 * over the last fortnight, and flossing time five to seven weeks ago. They are
 * what the Insights detectors find; nothing on those screens is written by hand.
 */
const ROUTINES: readonly RoutineStory[] = [
  {
    kind: 'skincare',
    period: 'am',
    name: 'Morning skin',
    expectedAt: '07:30',
    hour: 7,
    steps: [['Gentle cleanser', null], ['Moisturiser', null], ['Sunscreen SPF 50', 'Two finger lengths, every day']],
    rate: () => 0.93,
  },
  {
    kind: 'skincare',
    period: 'pm',
    name: 'Evening skin',
    expectedAt: '22:15',
    hour: 22,
    steps: [['Cleanse', null], ['Niacinamide serum', null], ['Adapalene gel', 'Pea-sized, dry skin only'], ['Moisturiser', null]],
    rate: (daysAgo) => (daysAgo < 14 ? 0.58 : 0.94),
  },
  {
    kind: 'dental',
    period: 'pm',
    name: 'Teeth',
    expectedAt: '22:30',
    hour: 22,
    steps: [['Brush, morning', null], ['Brush, night', null], ['Floss', 'Upper back teeth first']],
    rate: (daysAgo) => (daysAgo >= 36 && daysAgo < 50 ? 0.55 : 0.95),
  },
];

/** The furthest back the routine logs go: far enough for an old insight's baseline. */
const ROUTINE_DAYS = 125;

export async function seedRoutines(db: Database, clock: Clock, random: () => number): Promise<void> {
  const logs: (typeof schema.routineLog.$inferInsert)[] = [];

  for (const story of ROUTINES) {
    const steps = story.steps.map(([label, instructions], orderIndex) => ({
      id: id(),
      label,
      orderIndex,
      isOptional: false,
      instructions,
    }));
    const routine = must(
      await defineRoutine(db, {
        id: id(),
        kind: story.kind,
        period: story.period,
        name: story.name,
        isActive: true,
        expectedAt: story.expectedAt,
        steps,
      }),
      `routine ${story.name}`,
    );

    for (let daysAgo = ROUTINE_DAYS; daysAgo >= 0; daysAgo -= 1) {
      const at = clock.at(daysAgo, story.hour, 35);
      if (at === null || random() < 0.03) continue;
      for (const step of steps) {
        const done = random() < story.rate(daysAgo);
        logs.push({
          id: id(),
          routineId: routine.id,
          stepId: step.id,
          occurredOn: clock.dayKey(daysAgo),
          completedAt: done ? isoFromMillis(at) : null,
          zone: ZONE,
          status: done ? 'done' : 'skipped',
        });
      }
    }
  }

  for (let start = 0; start < logs.length; start += 400) {
    await db.insert(schema.routineLog).values(logs.slice(start, start + 400));
  }
}

/* ------------------------------------------------------------------ */
/* Skin                                                                */
/* ------------------------------------------------------------------ */

export async function seedSkin(db: Database, clock: Clock, random: () => number, acneId: string): Promise<void> {
  /* Products. The register is read-only in the app for now, so rows go in directly. */
  const product = (name: string, category: string, keyIngredients: readonly string[], notes: string | null = null) => ({
    id: id(),
    name,
    brand: null,
    category,
    keyIngredients: [...keyIngredients],
    notes,
  });
  const cleanser = product('Gentle gel cleanser', 'Cleanser', ['Glycerin', 'Panthenol']);
  const serum = product('Niacinamide 5% serum', 'Serum', ['Niacinamide', 'Zinc PCA']);
  const adapalene = product('Adapalene 0.1% gel', 'Treatment', ['Adapalene'], 'Prescribed. Evenings only.');
  const moisturiser = product('Ceramide moisturiser', 'Moisturiser', ['Ceramides', 'Squalane']);
  const sunscreen = product('Sunscreen SPF 50', 'Sunscreen', ['Zinc oxide']);
  const vitaminC = product('Vitamin C 15% serum', 'Serum', ['Ascorbic acid', 'Ferulic acid'], 'Stung from the second day.');
  await db.insert(schema.skincareProduct).values([cleanser, serum, adapalene, moisturiser, sunscreen, vitaminC]);

  const event = (
    productId: string,
    kind: 'introduced' | 'discontinued' | 'repurchased' | 'reaction' | 'finished',
    daysAgo: number,
    extra: { reactionDescription?: string; reactionSeverity?: 'mild' | 'moderate' | 'severe'; note?: string } = {},
  ) => ({ id: id(), productId, kind, occurredAt: clock.on(daysAgo, 21), zone: ZONE, ...extra });
  await db.insert(schema.productEvent).values([
    event(cleanser.id, 'introduced', 180),
    event(cleanser.id, 'repurchased', 62),
    event(moisturiser.id, 'introduced', 180),
    event(sunscreen.id, 'introduced', 150),
    event(sunscreen.id, 'repurchased', 48),
    event(serum.id, 'introduced', 96),
    event(adapalene.id, 'introduced', 82, { note: 'Every third night for the first fortnight.' }),
    event(vitaminC.id, 'introduced', 38),
    event(vitaminC.id, 'reaction', 36, {
      reactionDescription: 'Redness and stinging across both cheeks',
      reactionSeverity: 'moderate',
    }),
    event(vitaminC.id, 'discontinued', 35, { note: 'Settled within four days of stopping.' }),
  ]);
  must(await createSkinRepository(db).refreshActiveProducts(clock.dayKey(0), ZONE), 'active products');

  /* The daily log: slowly clearing, with a flare after the vitamin C serum. */
  for (let daysAgo = 59; daysAgo >= 0; daysAgo -= 1) {
    const at = clock.at(daysAgo, 22, 5);
    if (at === null || random() < 0.12) continue;
    const flare = daysAgo <= 36 && daysAgo >= 32;
    const progress = (59 - daysAgo) / 59;
    const face = flare ? 2 : clamp(Math.round(2.6 + progress * 1.6 + (random() - 0.5) * 0.9), 1, 5);
    const back = clamp(Math.round(3 + progress + (random() - 0.5)), 1, 5);
    must(
      await logSkinDay(
        db,
        ENVELOPE,
        {
          id: id(),
          observedOn: clock.dayKey(daysAgo),
          observedAt: isoFromMillis(at),
          zone: ZONE,
          overallState: face,
          note: daysAgo === 36 ? 'Cheeks red and stinging. Stopping the new serum.' : null,
          isFlare: flare,
          suspectedTrigger: flare ? 'Vitamin C serum' : null,
          regions: [
            {
              id: id(),
              region: 'face',
              state: face,
              activeLesionCount: clamp(Math.round(9 - progress * 6 + (flare ? 5 : 0) + (random() - 0.5) * 2), 0, 20),
              inflammation: flare ? 4 : clamp(Math.round(3 - progress * 1.6), 1, 5),
              dryness: daysAgo > 40 ? 3 : 2,
            },
            { id: id(), region: 'back', state: back, activeLesionCount: clamp(Math.round(5 - progress * 3), 0, 12) },
            { id: id(), region: 'chest', state: 4 },
          ],
        },
        id,
      ),
      'skin day',
    );
  }

  /* Photo records. The app never shows a stored photo, only how it was taken,
   * so these carry the capture details and no picture. */
  const photo = (region: 'face' | 'back' | 'other', poseId: string, daysAgo: number, index: number) => {
    const offProtocol = index === 2;
    return {
      id: id(),
      kind: 'image' as const,
      tier: 'sensitive' as const,
      storageKey: `demo/${region}/${poseId}/${String(daysAgo)}`,
      mimeType: 'image/jpeg',
      byteSize: 1_840_000 + index * 21_000,
      width: 3024,
      height: 4032,
      capturedAt: clock.on(daysAgo, 7, 20),
      capturedZone: ZONE,
      deviceIdentity: 'demo-phone',
      wrappedKey: 'demo-no-photo-stored',
      encryptionAlgorithm: 'AES-GCM-256',
      protocolRegion: region,
      poseId,
      distance: region === 'other' ? ('full' as const) : ('close' as const),
      lighting: offProtocol ? ('artificial_warm' as const) : ('daylight_indirect' as const),
      flash: 'off' as const,
      timeBucket: 'early_morning' as const,
      medianLuminance: fixed(offProtocol ? 0.38 : 0.55 + index * 0.005, 3),
      complianceScore: offProtocol ? '0.5200' : '0.9400',
      complianceNotes: offProtocol ? 'Warm lamp instead of window light.' : null,
    };
  };
  const weeks = [70, 56, 42, 28, 14, 1];
  const months = [84, 56, 40, 28, 7];
  await db.insert(schema.mediaObject).values([
    ...weeks.map((daysAgo, index) => photo('face', 'front', daysAgo, index)),
    ...weeks.map((daysAgo, index) => photo('back', 'front', daysAgo, index)),
    ...['front_relaxed', 'side_relaxed', 'back_relaxed'].flatMap((pose) =>
      months.map((daysAgo, index) => photo('other', pose, daysAgo, index)),
    ),
  ]);

  /* Treatment courses, which the app reads but cannot add yet. */
  const course = async (values: {
    name: string;
    from: number;
    to: number | null;
    conditionId: string | null;
    cumulativeDose: string | null;
    cumulativeDoseUnit: string | null;
    dosingNote: string;
    outcome: 'improved' | 'resolved' | 'ongoing';
    outcomeNote: string | null;
    prescriber: string;
  }): Promise<void> => {
    const medicalEventId = id();
    const validFrom = clock.on(values.from, 10);
    const validTo = values.to === null ? null : clock.on(values.to, 10);
    await db.insert(schema.medicalEvent).values({
      id: medicalEventId,
      type: 'treatment_course',
      title: values.name,
      validFrom,
      validTo,
      zone: ZONE,
    });
    await db.insert(schema.treatmentCourse).values({
      id: id(),
      medicalEventId,
      name: values.name,
      conditionId: values.conditionId,
      startedAt: validFrom,
      endedAt: validTo,
      cumulativeDose: values.cumulativeDose,
      cumulativeDoseUnit: values.cumulativeDoseUnit,
      dosingNote: values.dosingNote,
      outcome: values.outcome,
      outcomeNote: values.outcomeNote,
      prescriber: values.prescriber,
      validFrom,
      validTo,
    });
  };
  await course({
    name: 'Adapalene gel, evenings',
    from: 82,
    to: null,
    conditionId: acneId,
    cumulativeDose: null,
    cumulativeDoseUnit: null,
    dosingNote: 'Every third night for two weeks, then nightly.',
    outcome: 'ongoing',
    outcomeNote: null,
    prescriber: 'Dr. Mehra',
  });
  await course({
    name: 'Doxycycline, six weeks',
    from: 310,
    to: 268,
    conditionId: acneId,
    cumulativeDose: '4200',
    cumulativeDoseUnit: 'mg',
    dosingNote: '100 mg once a day with food.',
    outcome: 'improved',
    outcomeNote: 'Fewer new spots by week four. Came back slowly after stopping.',
    prescriber: 'Dr. Mehra',
  });
}

/* ------------------------------------------------------------------ */
/* Health and teeth                                                    */
/* ------------------------------------------------------------------ */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A day key as a lab prints it: 2026-09-12 becomes 12-Sep-2026. */
function printedDate(dayKey: string): string {
  const [year, month, day] = dayKey.split('-');
  return `${day ?? ''}-${MONTHS[Number(month) - 1] ?? ''}-${year ?? ''}`;
}

/** Returns the condition the skin treatments belong to. */
export async function seedHealth(db: Database, clock: Clock, random: () => number): Promise<{ readonly acneId: string }> {
  const health = createHealthRepository(db);
  const registry = must(await createMetricRepository(db).registry(), 'metrics');
  const context = healthWriteContext(registry, ENVELOPE);
  const nowIso = clock.on(0, 0);

  /* Conditions */
  const acneId = id();
  const condition = async (
    conditionId: string,
    name: string,
    status: 'active' | 'remission' | 'resolved',
    severity: 'mild' | 'moderate',
    onset: number,
    diagnosedBy: string,
    note: string | null,
  ): Promise<void> => {
    must(
      await health.addCondition(
        { id: conditionId, name, code: null, codeSystem: null, status, severity, diagnosedBy, onsetAt: clock.on(onset, 11), zone: ZONE, note },
        nowIso,
      ),
      `condition ${name}`,
    );
  };
  await condition(acneId, 'Acne, mild', 'active', 'mild', 320, 'Dr. Mehra', 'Mostly cheeks and upper back.');
  await condition(id(), 'Low vitamin D', 'remission', 'mild', 175, 'Dr. Iyer', 'Found on a routine blood test.');
  await condition(id(), 'Seasonal allergic rhinitis', 'active', 'mild', 900, 'Dr. Iyer', 'Worst in October and February.');
  await condition(id(), 'Ankle sprain, left', 'resolved', 'moderate', 430, 'Dr. Rao', 'Six weeks of physiotherapy.');

  /* A second medication, which also gives the medication lens on Mind something to show. */
  const anxietyMedicationId = id();
  must(
    await registerMedication(db, {
      id: anxietyMedicationId,
      medicalEventId: id(),
      scheduleId: id(),
      substance: 'Escitalopram',
      brandName: null,
      form: 'tablet',
      strength: '5',
      strengthUnit: 'mg',
      indication: 'Anxiety around work',
      prescriber: 'Dr. Nair',
      startedAt: clock.on(48, 9),
      isPsychiatric: true,
      zone: ZONE,
      dose: '1',
      doseUnit: 'tablet',
      frequency: 'daily',
      times: ['09:00'],
    }),
    'second medication',
  );
  const doses: (typeof schema.medicationEvent.$inferInsert)[] = [];
  for (let daysAgo = 47; daysAgo >= 0; daysAgo -= 1) {
    const at = clock.at(daysAgo, 9, Math.floor(random() * 25));
    if (at === null || random() < 0.05) continue;
    const taken = random() > 0.06;
    doses.push({
      id: id(),
      medicationId: anxietyMedicationId,
      kind: taken ? 'taken' : 'skipped',
      scheduledFor: clock.on(daysAgo, 9),
      takenAt: taken ? isoFromMillis(at) : null,
      zone: ZONE,
    });
  }
  await db.insert(schema.medicationEvent).values(doses);
  const effect = must(
    await health.recordSideEffect(
      {
        id: id(),
        effect: 'Mild nausea in the mornings',
        suspectedMedicationId: anxietyMedicationId,
        severity: 'mild',
        onsetAt: clock.on(46, 10),
        zone: ZONE,
        note: 'Gone after about ten days.',
      },
      nowIso,
    ),
    'side effect',
  );
  must(await health.markReported(effect.id), 'side effect reported');
  must(
    await health.recordSideEffect(
      {
        id: id(),
        effect: 'Vivid dreams',
        suspectedMedicationId: anxietyMedicationId,
        severity: 'mild',
        onsetAt: clock.on(19, 7),
        zone: ZONE,
        note: null,
      },
      nowIso,
    ),
    'second side effect',
  );

  /* Vitals, on Sundays. */
  for (let daysAgo = 88; daysAgo >= 0; daysAgo -= 1) {
    if (clock.weekday(daysAgo) !== 7) continue;
    const at = clock.at(daysAgo, 8, 15);
    if (at === null) continue;
    const eased = (88 - daysAgo) / 88;
    const planned = must(
      planVitalReading({
        id: id(),
        observedAt: isoFromMillis(at),
        observedZone: ZONE,
        systolic: Math.round(126 - eased * 7 + (random() - 0.5) * 5),
        diastolic: Math.round(82 - eased * 4 + (random() - 0.5) * 4),
        restingHeartRate: null,
        temperatureCelsius: daysAgo < 45 && daysAgo > 37 ? '37.4' : '36.6',
        oxygenSaturation: 98,
      }),
      'vitals',
    );
    must(await health.recordVitals([...planned], context), 'vitals');
  }

  /* Symptoms */
  const SYMPTOMS: readonly {
    name: string;
    site: string | null;
    severity: 'mild' | 'moderate';
    intensity: number;
    daysAgo: number;
    hour: number;
    hours: number | null;
    trigger: string | null;
    note: string | null;
  }[] = [
    { name: 'Headache', site: 'Head', severity: 'moderate', intensity: 5, daysAgo: 74, hour: 16, hours: 5, trigger: 'Short sleep', note: null },
    { name: 'Runny nose', site: null, severity: 'mild', intensity: 3, daysAgo: 66, hour: 9, hours: 60, trigger: 'Dust while cleaning', note: null },
    { name: 'Headache', site: 'Head', severity: 'mild', intensity: 3, daysAgo: 51, hour: 18, hours: 3, trigger: 'Long screen day', note: null },
    { name: 'Sore throat', site: 'Throat', severity: 'moderate', intensity: 5, daysAgo: 41, hour: 8, hours: 72, trigger: null, note: 'Low fever on the second day.' },
    { name: 'Tooth sensitivity', site: 'Upper left molar', severity: 'mild', intensity: 4, daysAgo: 33, hour: 20, hours: 48, trigger: 'Cold water', note: 'Mention at the check-up.' },
    { name: 'Headache', site: 'Head', severity: 'moderate', intensity: 6, daysAgo: 9, hour: 15, hours: 6, trigger: 'Short sleep', note: 'Night before the presentation.' },
    { name: 'Knee ache', site: 'Right knee', severity: 'mild', intensity: 3, daysAgo: 2, hour: 19, hours: null, trigger: 'Squats', note: null },
  ];
  for (const entry of SYMPTOMS) {
    const startedAt = clock.on(entry.daysAgo, entry.hour);
    const planned = must(
      planSymptom({
        id: id(),
        name: entry.name,
        bodySite: entry.site,
        severity: entry.severity,
        intensity: entry.intensity,
        startedAt,
        endedAt: entry.hours === null ? null : isoFromMillis(Date.parse(startedAt) + entry.hours * 3_600_000),
        zone: ZONE,
        suspectedTrigger: entry.trigger,
        note: entry.note,
      }),
      'symptom',
    );
    must(await health.logSymptom(planned, context), 'symptom');
  }

  /* Appointments, past and coming up. */
  const appointment = async (
    title: string,
    provider: string,
    specialty: string,
    location: string,
    daysAgo: number,
    hour: number,
    visit?: { readonly notes: string; readonly outcome: string },
  ): Promise<string> => {
    const appointmentId = id();
    const scheduledFor = clock.on(daysAgo, hour);
    must(
      await health.scheduleAppointment({ id: appointmentId, title, provider, specialty, location, scheduledFor, zone: ZONE }),
      `appointment ${title}`,
    );
    if (visit !== undefined) {
      must(
        await health.recordVisit({
          id: appointmentId,
          attendedAt: scheduledFor,
          postVisitNotes: visit.notes,
          outcome: visit.outcome,
          followUpDue: null,
        }),
        `visit ${title}`,
      );
    }
    return appointmentId;
  };
  await appointment('Skin review', 'Dr. Mehra', 'Dermatology', 'Lakeside Skin Clinic', 82, 17, {
    notes: 'Start adapalene slowly. Expect dryness for the first few weeks. Sunscreen every morning.',
    outcome: 'New treatment started',
  });
  await appointment('Blood test results', 'Dr. Iyer', 'General practice', 'Greenfield Clinic', 78, 10, {
    notes: 'Vitamin D is improving. Keep the daily tablet and test again in about ten weeks.',
    outcome: 'Continue as before',
  });
  await appointment('Anxiety follow-up', 'Dr. Nair', 'Psychiatry', 'Video call', 20, 18, {
    notes: 'Doing better at work. Stay on the same dose. Mention the vivid dreams if they carry on.',
    outcome: 'No change in dose',
  });
  await appointment('Dental check-up', 'Dr. Kapoor', 'Dentistry', 'Bright Dental', 26, 11, {
    notes: 'One small filling done. Gums healthier than last time.',
    outcome: 'Next check in six months',
  });
  const upcoming = await appointment('Skin follow-up', 'Dr. Mehra', 'Dermatology', 'Lakeside Skin Clinic', -6, 17);
  must(
    await health.saveQuestions(upcoming, [
      {
        id: 'demo-question-serum',
        question: 'Is there a gentler option than the vitamin C serum that stung?',
        evidence: 'A reaction was recorded two days after starting it.',
        source: 'manual',
        sourceId: null,
      },
      {
        id: 'demo-question-length',
        question: 'How long should I stay on adapalene once my skin is clear?',
        evidence: 'On it since the last review.',
        source: 'manual',
        sourceId: null,
      },
    ]),
    'appointment questions',
  );
  await appointment('Dental cleaning', 'Dr. Kapoor', 'Dentistry', 'Bright Dental', -40, 11);

  /* Teeth */
  const procedure = async (name: string, tooth: string | null, daysAgo: number, rupees: number, outcome: string): Promise<void> => {
    must(
      await health.recordProcedure(
        {
          id: id(),
          name,
          toothNotation: tooth,
          performedBy: 'Dr. Kapoor',
          location: 'Bright Dental',
          performedAt: clock.on(daysAgo, 11, 30),
          zone: ZONE,
          outcome,
          complications: null,
          costMinor: rupees * 100,
          currency: 'INR',
        },
        nowIso,
      ),
      `procedure ${name}`,
    );
  };
  await procedure('Dental cleaning', null, 214, 1_500, 'Some build-up behind the lower front teeth');
  await procedure('Composite filling', '26', 26, 2_200, 'Sensitivity gone within a week');
  await procedure('Root canal', '46', 560, 7_500, 'No trouble since');
  await procedure('Crown', '46', 546, 9_000, 'Good fit');

  /* Lab reports: filed as documents, read by the real parser, then confirmed. */
  const report = async (
    daysAgo: number,
    rows: readonly (readonly [name: string, value: string, unit: string, range: string])[],
  ): Promise<void> => {
    const dayKey = clock.dayKey(daysAgo);
    const documentId = id();
    const text = [
      'SAMPLE PATHOLOGY LAB (fictional)',
      `Collected On: ${printedDate(dayKey)} 08:10`,
      'TEST                          RESULT      UNIT        REFERENCE',
      ...rows.map(([name, value, unit, range]) => `${name.padEnd(30)}${value.padEnd(12)}${unit.padEnd(12)}${range}`),
    ].join('\n');
    const filed = must(
      await fileDocument(db, {
        id: documentId,
        kind: 'lab_report',
        title: 'Blood test report',
        issuer: 'Sample Pathology Lab',
        issuedAt: clock.on(daysAgo - 1, 12),
        expiresAt: null,
        note: null,
        extractedText: text,
      }),
      'lab report',
    );
    must(
      await confirmLabResults(db, {
        documentId,
        panelId: id(),
        panelName: 'Routine blood panel',
        laboratory: 'Sample Pathology Lab',
        collectedAt: clock.on(daysAgo, 8, 10),
        zone: ZONE,
        decisions: (filed.parsed?.candidates ?? []).map((candidate) => ({ key: candidate.key, accept: true })),
        envelope: ENVELOPE,
      }),
      'lab results',
    );
  };
  const panel = (vitaminD: string, b12: string, ferritin: string, hba1c: string, total: string, ldl: string, hdl: string) =>
    [
      ['Vitamin D (25-OH)', vitaminD, 'ng/mL', '30 - 100'],
      ['Vitamin B12', b12, 'pg/mL', '211 - 911'],
      ['Ferritin', ferritin, 'ng/mL', '22 - 322'],
      ['Serum TSH', '2.14', 'uIU/mL', '0.55 - 4.78'],
      ['HbA1c', hba1c, '%', '4.0 - 5.6'],
      ['Total Cholesterol', total, 'mg/dL', '0 - 200'],
      ['LDL Cholesterol', ldl, 'mg/dL', '0 - 130'],
      ['HDL Cholesterol', hdl, 'mg/dL', '40 - 60'],
    ] as const;
  await report(176, panel('14.2', '265', '48', '5.5', '204', '134', '41'));
  await report(80, panel('27.5', '340', '61', '5.4', '191', '121', '44'));
  await report(12, panel('38.1', '402', '74', '5.3', '182', '112', '48'));

  const file = async (kind: string, title: string, issuer: string, issued: number, expires: number | null, note: string | null): Promise<void> => {
    must(
      await fileDocument(db, {
        id: id(),
        kind,
        title,
        issuer,
        issuedAt: clock.on(issued, 12),
        expiresAt: expires === null ? null : clock.on(-expires, 12),
        note,
      }),
      `document ${title}`,
    );
  };
  await file('prescription', 'Adapalene gel prescription', 'Lakeside Skin Clinic', 82, 98, 'Repeat allowed once.');
  await file('insurance', 'Health insurance policy', 'Sample Health Insurance', 325, 40, 'Renewal needs the last year of claims.');
  await file('receipt', 'Dental filling receipt', 'Bright Dental', 26, null, null);
  await file('imaging', 'Left ankle X-ray', 'Greenfield Clinic', 430, null, 'No fracture seen.');

  return { acneId };
}

/* ------------------------------------------------------------------ */
/* Devices                                                             */
/* ------------------------------------------------------------------ */

/** Three weeks of watch readings, imported the way the Devices screen does. */
export async function seedDevices(db: Database, clock: Clock, random: () => number): Promise<void> {
  const raw: RawSample[] = [];
  const add = (identifier: string, value: number, unit: string, at: number | null): void => {
    if (at !== null) raw.push({ identifier, value, unit, observedAt: isoFromMillis(at), observedZone: ZONE });
  };

  for (let daysAgo = 20; daysAgo >= 0; daysAgo -= 1) {
    const training = [1, 3, 5].includes(clock.weekday(daysAgo));
    for (let hour = 0; hour < 24; hour += 2) {
      const asleep = hour < 6;
      const lifting = training && hour === 6;
      const rate = asleep ? 56 : lifting ? 124 : 74;
      add('HKQuantityTypeIdentifierHeartRate', Math.round(rate + (random() - 0.5) * 10), 'count/min', clock.at(daysAgo, hour, 50));
    }
    add('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', Math.round(48 + (random() - 0.5) * 18), 'ms', clock.at(daysAgo, 6, 5));
    add('HKQuantityTypeIdentifierRespiratoryRate', Number((14.4 + (random() - 0.5) * 1.6).toFixed(1)), 'count/min', clock.at(daysAgo, 5));
    add('HKQuantityTypeIdentifierActiveEnergyBurned', Math.round((training ? 610 : 420) + (random() - 0.5) * 120), 'kcal', clock.at(daysAgo, 21));
    add('HKQuantityTypeIdentifierDistanceWalkingRunning', Number((5.4 + (random() - 0.5) * 2.4).toFixed(2)), 'km', clock.at(daysAgo, 21));
    add('HKQuantityTypeIdentifierAppleExerciseTime', Math.round((training ? 62 : 24) + (random() - 0.5) * 16), 'min', clock.at(daysAgo, 21));
    add('HKQuantityTypeIdentifierFlightsClimbed', Math.round(6 + random() * 8), 'count', clock.at(daysAgo, 21));
  }

  const registry = must(await createMetricRepository(db).registry(), 'metrics');
  const samples = createSampleRepository(db);
  const batch = normaliseBatch(raw, { platform: 'apple_health', registry, fallbackZone: ZONE, newId: id });
  must(await samples.importSamples(must(await samples.sourceFor('apple_health', 'demo'), 'device source'), batch.rows), 'device readings');
}

