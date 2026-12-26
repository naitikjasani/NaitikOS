/**
 * Every save function in the browser, checked against the contract its route
 * parses.
 *
 * The clients and the contracts are typed separately, so TypeScript cannot see
 * a body whose shape the server refuses. Several were wrong without anyone
 * noticing. The queue and the clients here are the real ones; only the network
 * is replaced.
 */

import 'fake-indexeddb/auto';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRoutineStepRequestSchema,
  closeSessionRequestSchema,
  confirmLabResultsRequestSchema,
  createDocumentRequestSchema,
  crisisPlanRequestSchema,
  dailyCloseRequestSchema,
  defineRoutineRequestSchema,
  enquiryWriteSchema,
  goalWriteSchema,
  healthWriteSchema,
  journalEntrySchema,
  learningWriteSchema,
  lifeWriteSchema,
  logDoseRequestSchema,
  logEpisodeRequestSchema,
  logPracticeRequestSchema,
  logRoutineStepRequestSchema,
  logSetRequestSchema,
  logSkinStateRequestSchema,
  moneyWriteSchema,
  nutritionWriteSchema,
  parseRequestSchema,
  programWriteSchema,
  registerMedicationRequestSchema,
  reviewWriteSchema,
  sampleImportRequestSchema,
  sleepWriteSchema,
  socialWriteSchema,
  startSessionRequestSchema,
  workWriteSchema,
} from '@naitikos/api';
import { uuidV7 } from '@naitikos/shared';

import * as ask from '../../features/ask/services/askClient';
import * as close from '../../features/daily-close/services/closeClient';
import * as devices from '../../features/devices/services/devicesClient';
import * as documents from '../../features/documents/services/documentClient';
import * as goals from '../../features/goals/services/goalClient';
import * as gym from '../../features/gym/services/gymClient';
import * as programs from '../../features/gym/services/programsClient';
import * as health from '../../features/health/services/healthClient';
import * as mind from '../../features/mind/services/mindClient';
import * as money from '../../features/money/services/moneyClient';
import * as nutrition from '../../features/nutrition/services/nutritionClient';
import * as registers from '../../features/registers/services/registerClient';
import * as reviews from '../../features/reviews/services/reviewClient';
import * as skin from '../../features/skin/services/skinClient';
import * as sleep from '../../features/sleep/services/sleepClient';
import * as social from '../../features/social/services/socialClient';
import * as teeth from '../../features/teeth/services/teethClient';
import * as life from '../../features/timeline/services/lifeClient';
import * as learning from '../../features/work/services/learningClient';
import * as work from '../../features/work/services/workClient';
import { drainOutbox } from '../offline/drain';
import { clearOutbox } from '../offline/outbox';

type Contract = {
  safeParse: (body: unknown) => {
    readonly error?: { readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[] } | undefined;
  };
};

const registerSchema: Contract = {
  safeParse: (body) => {
    const request = body as { kind: string; routine?: unknown; medication?: unknown; plan?: unknown };
    if (request.kind === 'routine') return defineRoutineRequestSchema.safeParse(request.routine);
    if (request.kind === 'medication') return registerMedicationRequestSchema.safeParse(request.medication);
    return crisisPlanRequestSchema.safeParse(request.plan);
  },
};

const at = '2026-12-20T10:00:00.000Z';
const later = '2026-12-20T11:00:00.000Z';
const day = '2026-12-20';
const zone = 'Asia/Kolkata';
const id = (): string => uuidV7(Date.parse(at));
const none = null;

/** The path and contract for each route, with the calls that post to it. */
const ROUTES: readonly (readonly [string, Contract, Readonly<Record<string, () => Promise<unknown>>>])[] = [
  ['/api/work', workWriteSchema, {
    createProject: () => work.createProject({ id: id(), name: 'P', description: none, startedAt: at, context: none }),
    setProjectStatus: () => work.setProjectStatus(id(), 'paused'),
    createTask: () => work.createTask({ id: id(), title: 'T', note: none, projectId: none, dueDayKey: day }),
    closeTask: () => work.closeTask({ id: id(), status: 'done', zone, droppedReason: none }),
    reopenTask: () => work.reopenTask(id()),
    recordCareerEntry: () => work.recordCareerEntry({ id: id(), kind: 'shipped', title: 'T', detail: none, occurredAt: at, zone, projectId: none, attributedTo: none, artifactUrl: none, isVisibleToLeadership: none, skills: ['sql'] }),
  }],
  ['/api/learning', learningWriteSchema, {
    createLearningItem: () => learning.createLearningItem({ id: id(), kind: 'book', title: 'B', author: none, url: none, totalUnits: 100, unitLabel: 'pages', skills: [] }),
    setLearningProgress: () => learning.setLearningProgress({ id: id(), status: 'in_progress', completedUnits: 10, synthesis: none, abandonedReason: none }),
    addLearningNote: () => learning.addLearningNote({ id: id(), learningItemId: id(), content: 'N' }),
    startFocus: () => learning.startFocus({ id: id(), startedAt: at, zone, projectId: none, taskId: none, label: none }),
    endFocus: () => learning.endFocus({ id: id(), quality: 4, interruptions: 0 }),
    importCalendar: () => learning.importCalendar({ content: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', zone }),
    setEventTravel: () => learning.setEventTravel(id(), true),
  }],
  ['/api/life', lifeWriteSchema, {
    saveSpan: () => life.saveSpan({ id: id(), kind: 'chapter', title: 'C', description: none, startedAt: at, endedAt: none, parentId: none, slot: none }),
    closeSpan: () => life.closeSpan({ id: id(), endedAt: later }),
    saveEvent: () => life.saveEvent({ id: id(), title: 'E', description: none, occurredAt: at, spanId: none, significance: 3 }),
  }],
  ['/api/goals', goalWriteSchema, {
    createGoal: () => goals.createGoal({ id: id(), title: 'G', description: none, startedAt: at, horizonAt: none, targets: [{ id: id(), metricKey: 'body.weight', comparator: 'at_most', targetValue: '74', unit: 'kg', windowDays: 28 }] }),
    closeGoal: () => goals.closeGoal({ id: id(), status: 'achieved', closingNote: none }),
  }],
  ['/api/money', moneyWriteSchema, {
    saveAccount: () => money.saveAccount({ id: id(), name: 'A', kind: 'savings', institution: none, currency: 'INR', isLiability: false, openedOn: none, note: none }),
    recordBalance: () => money.recordBalance({ accountId: id(), asOfDayKey: day, amount: '100', currency: 'INR' }),
    recordTransaction: () => money.recordTransaction({ id: id(), accountId: none, amount: '-10', currency: 'INR', occurredAt: at, zone, rawDescription: 'x', merchant: none, category: 'groceries', note: none }),
    importTransactions: () => money.importTransactions({ accountId: none, zone, rows: [{ id: id(), amount: '-10', currency: 'INR', occurredAt: at, rawDescription: 'x', merchant: none, category: none, importHash: 'a'.repeat(64) }] }),
    setCategory: () => money.setCategory(id(), 'groceries'),
    saveBudget: () => money.saveBudget({ id: id(), category: 'groceries', period: 'monthly', amount: '500', currency: 'INR', effectiveFrom: day, effectiveTo: none, note: none }),
    saveSubscription: () => money.saveSubscription({ id: id(), name: 'S', amount: '99', currency: 'INR', cadence: 'monthly', category: none, accountId: none, nextDueOn: day, lastReviewedOn: none, note: none }),
    markSubscriptionReviewed: () => money.markSubscriptionReviewed({ id: id(), reviewedOn: day }),
    cancelSubscription: () => money.cancelSubscription({ id: id(), cancelledOn: day, cancellationNote: none }),
    saveShoppingItem: () => money.saveShoppingItem({ id: id(), name: 'I', category: none, quantity: 1, amount: '10', currency: 'INR', note: none }),
    markPurchased: () => money.markPurchased({ id: id(), outcome: 'purchased', zone, transactionId: none, amount: '10', currency: 'INR', note: none }),
  }],
  ['/api/nutrition', nutritionWriteSchema, {
    logMeal: () => nutrition.logMeal({ id: id(), eatenAt: at, zone, slot: 'lunch', note: none, templateId: none, captureTier: 'suggestion', items: [{ id: id(), foodVersionId: id(), quantity: '150', unit: 'g', parsedFromText: none }] }),
    deleteMeal: () => nutrition.deleteMeal(id()),
    createFood: () => nutrition.createFood({ id: id(), name: 'F', brand: none, isVegetarian: true, isVegan: none, proteinSource: 'legume', version: { id: id(), basisQuantity: '100', basisUnit: 'g', servingQuantity: none, servingUnit: none, servingLabel: none, effectiveFrom: at, sourceNote: none, nutrients: [{ key: 'nutrition.protein', amount: '10', unit: 'g' }] } }),
    addFoodVersion: () => nutrition.addFoodVersion({ foodId: id(), id: id(), basisQuantity: '100', basisUnit: 'g', servingQuantity: none, servingUnit: none, servingLabel: none, effectiveFrom: at, sourceNote: none, nutrients: [{ key: 'nutrition.protein', amount: '10', unit: 'g' }] }),
    saveTemplate: () => nutrition.saveTemplate({ id: id(), name: 'M', slot: none, items: [{ foodId: id(), quantity: '100', unit: 'g' }] }),
    setTarget: () => nutrition.setTarget({ id: id(), phase: none, effectiveFrom: at, metricKey: 'nutrition.protein', targetValue: '120', unit: 'g', toleranceLow: none, toleranceHigh: none }),
  }],
  ['/api/nutrition/parse', parseRequestSchema, {
    parseLabelText: () => nutrition.parseLabelText('Protein 10 g'),
    parseMealLine: () => nutrition.parseMealLine('2 roti'),
  }],
  ['/api/health', healthWriteSchema, {
    recordVitals: () => health.recordVitals({ id: id(), observedAt: at, observedZone: zone, systolic: 120, diastolic: 80, restingHeartRate: 60, temperatureCelsius: none, oxygenSaturation: none }),
    logSymptom: () => health.logSymptom({ id: id(), name: 'Headache', bodySite: none, severity: 'mild', intensity: 3, startedAt: at, zone, suspectedTrigger: none, note: none }),
    endSymptom: () => health.endSymptom(id(), later),
    addCondition: () => health.addCondition({ id: id(), name: 'C', status: 'active', severity: none, diagnosedBy: none, onsetAt: at, zone, note: none }),
    reviseCondition: () => health.reviseCondition({ id: id(), successorId: id(), status: 'resolved', note: none }),
    recordSideEffect: () => health.recordSideEffect({ id: id(), effect: 'Drowsy', suspectedMedicationId: none, severity: 'mild', onsetAt: at, zone, note: none }),
    markSideEffectReported: () => health.markSideEffectReported(id()),
    scheduleAppointment: () => health.scheduleAppointment({ id: id(), title: 'A', provider: none, specialty: none, location: none, scheduledFor: at, zone }),
    saveQuestions: () => health.saveQuestions(id(), []),
    recordVisitNotes: () => health.recordVisitNotes({ id: id(), attendedAt: at, postVisitNotes: 'N', outcome: none }),
    recordProcedure: () => teeth.recordProcedure({ id: id(), name: 'Cleaning', toothNotation: none, performedBy: none, location: none, performedAt: at, zone, outcome: none, complications: none, costMinor: none, currency: none }),
  }],
  ['/api/mind/episodes', logEpisodeRequestSchema, {
    logEpisode: () => mind.logEpisode({ id: id(), startedAt: at, zone, intensity: 3 }),
  }],
  ['/api/mind/journal', journalEntrySchema, {
    logJournalEntry: () => mind.logJournalEntry({ id: id(), writtenAt: at, zone, content: 'Entry' }),
  }],
  ['/api/mind/practices', logPracticeRequestSchema, {
    logPractice: () => mind.logPractice({ id: id(), kind: 'meditation', startedAt: at, zone, durationMinutes: 10 }),
  }],
  ['/api/medications', logDoseRequestSchema, {
    logDose: () => mind.logDose({ id: id(), medicationId: id(), kind: 'taken', scheduledFor: at, takenAt: at, zone }),
  }],
  ['/api/gym/sessions', startSessionRequestSchema, {
    startSession: () => gym.startSession({ sessionId: id(), startedAt: at, zone, bodyweightKg: '74.7' }),
  }],
  ['/api/gym/sessions', closeSessionRequestSchema, {
    closeSession: () => gym.closeSession({ sessionId: id(), endedAt: later, perceivedEffort: 4, notes: 'N' }),
  }],
  ['/api/gym/sets', logSetRequestSchema, {
    logSet: () => gym.logSet({ setId: id(), sessionId: id(), performedAt: at, zone, exerciseId: id(), exerciseName: 'Bench', orderIndex: 0, load: '70', loadUnit: 'kg', reps: 8, rpe: '8', restSeconds: 90 }),
  }],
  ['/api/gym/program', programWriteSchema, {
    saveProgram: () => programs.saveProgram({ id: id(), name: 'P', description: none, startedAt: at, endedAt: none, targetFrequency: 4 }),
    activateProgram: () => programs.activateProgram(id()),
    retireProgram: () => programs.retireProgram(id(), later),
    deleteProgram: () => programs.deleteProgram(id(), none),
    saveBlock: () => programs.saveBlock({ id: id(), programId: id(), name: 'Push', orderIndex: 0, prescription: [{ exerciseId: id(), sets: 3, repRange: '8-10', targetRpe: '8', notes: none }], notes: none }),
    deleteBlock: () => programs.deleteBlock(id(), none),
  }],
  ['/api/registers', registerSchema, {
    defineRoutine: () => registers.defineRoutine({ id: id(), kind: 'skincare', period: 'am', name: 'AM', expectedAt: none, steps: [{ id: id(), label: 'Cleanse', orderIndex: 0, isOptional: false }] }),
    registerMedication: () => registers.registerMedication({ id: id(), substance: 'X', brandName: none, form: 'tablet', strength: none, strengthUnit: none, startedAt: at, isPsychiatric: false, zone, schedule: { id: id(), dose: '1', doseUnit: 'tablet', frequency: 'daily', times: ['08:00'] } }),
    saveCrisisPlan: () => registers.saveCrisisPlan({ id: id(), warningSigns: 'W', copingStrategies: none, reasonsToLive: none, contacts: [{ name: 'Friend', relationship: none, phone: '123' }] }),
  }],
  ['/api/reviews', reviewWriteSchema, {
    draftReview: () => reviews.draftReview({ id: id(), reviewKind: 'weekly', periodStartDayKey: '2026-12-14', zone }),
    saveReviewEdit: () => reviews.saveReviewEdit({ id: id(), editedContent: 'E', state: 'editing' }),
    deleteReview: () => reviews.deleteReview(id(), none),
  }],
  ['/api/sleep', sleepWriteSchema, {
    recordNight: () => sleep.recordNight({ id: id(), dayKey: day, zone, bedAt: none, wokeAt: none, durationHours: '7.2', quality: 4, latencyMinutes: none, wakings: none, disturbance: 'noise', disturbanceNote: none, note: none }),
    deleteNight: () => sleep.deleteNight(id(), none),
  }],
  ['/api/social', socialWriteSchema, {
    savePerson: () => social.savePerson({ id: id(), name: 'N', relationship: 'friend', context: none, birthday: none, cadenceDays: 30 }),
    deletePerson: () => social.deletePerson(id(), none),
    recordInteraction: () => social.recordInteraction({ id: id(), personId: id(), kind: 'call', occurredAt: at, zone, note: none }),
    deleteInteraction: () => social.deleteInteraction(id(), none),
    savePlace: () => social.savePlace({ id: id(), name: 'P', kind: 'city', countryCode: 'IN', zone, latitude: none, longitude: none, notes: none }),
    deletePlace: () => social.deletePlace(id(), none),
    saveTrip: () => social.saveTrip({ id: id(), title: 'T', purpose: 'leisure', startedOn: day, endedOn: none, notes: none }),
    deleteTrip: () => social.deleteTrip(id(), none),
    saveVisit: () => social.saveVisit({ id: id(), placeId: id(), tripId: none, arrivedOn: day, departedOn: none, notes: none }),
    deleteVisit: () => social.deleteVisit(id(), none),
  }],
  ['/api/documents', createDocumentRequestSchema, {
    fileDocument: () => documents.fileDocument({ id: id(), kind: 'lab_report', title: 'D', issuer: none, issuedAt: none, expiresAt: none, note: none, extractedText: none }),
  }],
  ['/api/documents/doc/confirm', confirmLabResultsRequestSchema, {
    confirmResults: () => documents.confirmResults({ documentId: 'doc', panelId: id(), panelName: 'P', laboratory: none, collectedAt: at, zone, decisions: [{ key: 'k', accept: true, correctedValue: none, correctedUnit: none }] }),
  }],
  ['/api/enquiry', enquiryWriteSchema, {
    saveThread: () => ask.saveThread({ id: id(), title: 'T', note: none }),
    deleteThread: () => ask.deleteThread(id(), none),
    deleteTurn: () => ask.deleteTurn(id(), none),
  }],
  ['/api/samples', sampleImportRequestSchema, {
    importSamples: () => devices.importSamples('apple_health', '1.0', [{ identifier: 'HKQuantityTypeIdentifierBodyMass', value: 74.7, unit: 'kg', observedAt: at }]),
  }],
  ['/api/skin/state', logSkinStateRequestSchema, {
    logSkinDay: () => skin.logSkinDay({ id: id(), observedOn: day, observedAt: at, zone, overallState: 3, regions: [{ id: id(), region: 'face', state: 3 }] }),
  }],
  ['/api/routines', logRoutineStepRequestSchema, {
    logRoutineStep: () => skin.logRoutineStep({ id: id(), routineId: id(), stepId: id(), occurredOn: day, completedAt: at, zone, status: 'done' }),
  }],
  ['/api/routines', clearRoutineStepRequestSchema, {
    clearRoutineStep: () => skin.clearRoutineStep({ routineId: id(), stepId: id(), occurredOn: day }),
  }],
  ['/api/close', dailyCloseRequestSchema, {
    submitClose: () => close.submitClose(day, zone, [{ kind: 'metric', metricKey: 'mind.mood', value: { kind: 'integer', value: 4 } }, { kind: 'note', text: 'N' }]),
  }],
];

const requests: { path: string; body: unknown }[] = [];

vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
  requests.push({ path, body: JSON.parse(init.body as string) });
  return Promise.resolve(new Response('{}', { status: 200 }));
});

beforeEach(async () => {
  requests.length = 0;
  await clearOutbox();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe.each(ROUTES)('%s', (path, contract, calls) => {
  it.each(Object.entries(calls))('accepts %s', async (_name, call) => {
    // Clients read fields off the reply; an empty one may throw after sending.
    await call().catch(() => undefined);
    await drainOutbox();
    await vi.waitFor(() => {
      expect(requests).toHaveLength(1);
    });

    expect(requests[0]?.path).toBe(path);
    const issues = contract.safeParse(requests[0]?.body).error?.issues ?? [];
    expect(issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)).toEqual([]);
  });
});
