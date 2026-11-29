/**
 * Repositories — the implementations of ports `core` declares (§6.2).
 *
 * Every one is a factory taking a {@link Database}, never a module-level
 * singleton reading an ambient connection. That is what lets a test pass a
 * transaction that rolls back, and what stops a serverless invocation
 * inheriting another request's client.
 */

export { createIdentityRepository, findProfileStorageSchema, SINGLETON_PROFILE_ID } from './identity.repository';
export {
  createAuthInvitation,
  expireAuthInvitations,
  findPendingAuthInvitation,
  hasActiveIdentityForEmail,
  refreshAuthInvitationToken,
  redeemAuthInvitation,
  revokeAuthInvitation,
} from './invitation.repository';
export type { NewAuthInvitation } from './invitation.repository';
export { createAuthAuditRecorder, AUTH_ENTITY_TYPE } from './audit.repository';
export type { AuditRecorderOptions } from './audit.repository';
export { createProfileRepository, PREFERENCES_KEY } from './profile.repository';
export type { ProfileRepository } from './profile.repository';

/* --- The event backbone (ADR 0005) ------------------------------------ */
export {
  createEventStore,
  createHandledLedger,
  createDeadLetterSink,
  openDeadLetters,
  latestSequence,
  unknownEventTypes,
} from './event-store.repository';

export { createTimelineRepository, createTimelineProjectionHandler } from './timeline.repository';
export type { TimelineRepository } from './timeline.repository';

/* --- The observation substrate and the Daily Close (§9.1, §9.2, §4.0) -- */
export { createMetricRepository } from './metric.repository';
export type { MetricRepository } from './metric.repository';

export { createObservationRepository } from './observation.repository';
export type { ObservationRepository, ObservationQuery } from './observation.repository';

export { createDailyCloseRepository } from './daily-close.repository';
export type { DailyCloseRepository, CommitContext, CommitResult } from './daily-close.repository';

export {
  createIdempotencyRepository,
  fingerprintRequest,
  IDEMPOTENCY_TTL_SECONDS,
} from './idempotency.repository';
export type { IdempotencyRepository, IdempotencyClaim } from './idempotency.repository';

/* --- Gym (§4.1) -------------------------------------------------------- */
export { createExerciseRepository } from './exercise.repository';
export type { ExerciseRepository, ExerciseDefinition } from './exercise.repository';

export { createWorkoutRepository, SESSION_MISSING } from './workout.repository';
export type {
  WorkoutRepository,
  WriteContext,
  SessionSummary,
  StartSessionInput,
  LoggedSet,
  ClosedSession,
} from './workout.repository';

export { createProgramRepository, createProgramWriter } from './program.repository';
export type { ProgramWriter } from './program.repository';
export type { ProgramRepository } from './program.repository';

/* --- Mind (§4.7) ------------------------------------------------------- */
export { createMindRepository, writeCrisisPlan } from './mind.repository';
export type { MindRepository, EpisodeWritten, PracticeWritten, CrisisPlanInput } from './mind.repository';

/* --- Skin (§4.2) ------------------------------------------------------- */
export { createSkinRepository } from './skin.repository';
export type { SkinRepository, SkinStateWritten } from './skin.repository';

/* --- The routine engine (§9.2) ----------------------------------------- */
export { createRoutineRepository, defineRoutine, loggedDays } from './routine.repository';
export type { RoutineRepository, LogStepInput, RoutineDefinition } from './routine.repository';

/* --- The medication register (§4.4, §4.7) ------------------------------ */
export { createMedicationRepository, registerMedication } from './medication.repository';
export type { MedicationRepository, LogDoseInput, RegisterMedicationInput } from './medication.repository';

/* --- The export (§9.10) ------------------------------------------------ */
export { createExportRepository, allTableNames } from './export.repository';
export type { ExportRepository, ExportOptions } from './export.repository';

/* --- Deferred work and the media outbox (§5.2, §5.7) ------------------- */
export { createTaskRepository } from './task.repository';
export type { TaskRepository, EnqueueTaskInput } from './task.repository';

export { createUploadOutboxRepository } from './upload-outbox.repository';
export type {
  UploadOutboxRepository,
  EnqueueUploadInput,
  OutboxEntry,
  OutboxStatus,
  OutboxHealth,
} from './upload-outbox.repository';

/* --- Nutrition (§4.3) — the ten-second rule ----------------------------- */
export { createFoodRepository, USAGE_SAMPLE_LIMIT } from './food.repository';
export type { FoodRepository, CreateFoodInput } from './food.repository';

export { createMealRepository, MEAL_SUBJECT_TYPE } from './meal.repository';
export type { MealRepository, MealRow, MealItemRow, LogMealInput, LoggedMeal } from './meal.repository';

export { createNutritionTargetRepository } from './nutrition-target.repository';
export type { NutritionTargetRepository, SetTargetInput } from './nutrition-target.repository';

/* --- Goals (§4.10) — definitions and snapshots, never progress ---------- */
export { createGoalRepository, snapshotsSince } from './goal.repository';

export type {
  AiInteractionRepository,
  RecordInteractionInput,
  InteractionSummary,
  SpendByPurpose,
} from './ai-interaction.repository';
export { createAiInteractionRepository } from './ai-interaction.repository';

export type { InsightRepository, InsightRow, InsightEvidenceRow } from './insight.repository';
export { createInsightRepository, HELD_WINDOW_DAYS } from './insight.repository';

export type { GraphRepository, GraphNodeRow, UpsertNodeInput } from './graph.repository';
export { createGraphRepository } from './graph.repository';
export type { GoalRepository, CloseGoalInput } from './goal.repository';

/* --- Health core (§4.4) and the document vault (§4.11) ------------------ */
export { createHealthRepository } from './health.repository';
export type {
  HealthRepository,
  AppointmentInput,
  VisitNotesInput,
  MedicalTimelineRow,
  TreatmentCourseRow,
} from './health.repository';

export { createLabRepository, panelsIn } from './lab.repository';
export type {
  LabRepository,
  LabPanelRow,
  LabResultRow,
  PanelWithResults,
  RecordPanelInput,
  RecordPanelOutcome,
  RecordResultInput,
} from './lab.repository';

export { createDocumentRepository } from './document.repository';
export type { DocumentRepository, ExtractionInput } from './document.repository';

/* --- Work (§4.8) -------------------------------------------------------- */
export { createWorkRepository, projectsIn } from './work.repository';
export type { WorkRepository, CloseTaskInput } from './work.repository';

export { createLearningRepository, LEARNING_NOTE_ENTITY } from './learning.repository';
export type {
  LearningRepository,
  LearningNote,
  CalendarEventRow,
  ImportEventInput,
  /* Aliased: Money's import reports the same two-number shape under the same
   * name, and a barrel cannot export both. Neither is more entitled to the
   * bare word than the other, so both are qualified. */
  ImportOutcome as CalendarImportOutcome,
  ProgressInput as LearningProgressInput,
} from './learning.repository';

/* --- Sleep (§4.6) ------------------------------------------------------- */
export { createSleepRepository } from './sleep.repository';
export type { SleepRepository } from './sleep.repository';

/* --- Telemetry (§5.11) and the V1 validation window (§12) --------------- */
export {
  createTelemetryRepository,
  closedDaysBetween,
  retentionCutoff,
  TELEMETRY_RETENTION_DAYS,
} from './telemetry.repository';
export type { TelemetryRepository, EventCounts } from './telemetry.repository';

/* --- The nightly run's completion record (§5.16) ----------------------- */
export {
  createJobRunRecorder,
  lastJobRun,
  hasCompletedRunSince,
  abandonedJobRuns,
  recentJobRuns,
  NIGHTLY_JOB_NAME,
} from './job-run.repository';
export type { JobRunDetail, JobRunStepRecord } from './job-run.repository';

/* --- The three tables only `/settings/developer` reads (§3.2) ---------- */
export { createDiagnosticsReader } from './diagnostics.repository';
export type {
  DiagnosticsReader,
  DatabaseIdentity,
  FeatureFlagRow,
  SchemaMigrationRow,
} from './diagnostics.repository';

/* --- Observability, in our own Postgres (§5.11 — no vendor) ------------ */
export {
  createObservability,
  createConsoleLogger,
  createPostgresMetrics,
  createLoggingTracer,
  createErrorReporter,
  createAuditHook,
} from './observability.repository';
export type { ObservabilityOptions } from './observability.repository';

/* --- Reviews (§4.12) --- */
export { createReviewRepository } from './review.repository';
export type {
  ReviewRepository,
  ReviewRow,
  UpsertDraftInput,
  SaveEditInput,
} from './review.repository';

/* --- Money (§4.9) --- */
export { createMoneyRepository } from './money.repository';
export type {
  MoneyRepository,
  Subscription,
  SubscriptionInput,
  ShoppingItem,
  ShoppingItemInput,
  BalanceInput,
  TransactionInput,
  ImportedTransaction,
  ImportOutcome as TransactionImportOutcome,
  MarkPurchasedInput,
} from './money.repository';

/* --- The Life Timeline (§10.8) --- */
export { createLifeRepository } from './life.repository';
export type { LifeRepository } from './life.repository';

/* --- The prediction engine's record and its calibration (§10.9) --------- */
export { createPredictionRepository } from './prediction.repository';
export type { PredictionRepository, ResolvePredictionInput } from './prediction.repository';


/* --- Wearable ingestion (§2.3, §9.7) ------------------------------------ */
export { createSampleRepository } from './sample.repository';
export type {
  DownsampleOutcome,
  Sample,
  SampleCoverage,
  SampleImportOutcome,
  SampleRepository,
} from './sample.repository';

/* --- People and Places (§3.2) ------------------------------------------- */
export { createSocialRepository } from './social.repository';
export type { SocialRepository, PersonRow } from './social.repository';

/* --- Resolving §10.10's references into stored figures ------------------- */
export { createReferenceRepository } from './reference.repository';
export type {
  FindingStatistics,
  ObservationDisplay,
  ReferenceLookup,
  ReferenceRepository,
  ReferenceRows,
} from './reference.repository';

/* --- Saved lines of enquiry (§3.2's /ask/:threadId) --------------------- */
export { createEnquiryRepository } from './enquiry.repository';
export type {
  AskThreadRow,
  AskTurnRow,
  EnquiryRepository,
  ThreadInput,
  TurnInput,
} from './enquiry.repository';

/* --- Reading §9.4's permanent audit log (`/settings/data/audit`) --------- */
export { createAuditReader } from './observability.repository';
export type { AuditEntry, AuditReader } from './observability.repository';

/* --- The photo-comparison read (§4.2, §9.8) ------------------------------
 * Appended rather than folded into the skin block above, because the block
 * above is the daily-log surface and this is the media one. */
export type { ProtocolPhoto, ProtocolPhotoRead } from './skin.repository';

/* --- Therapy sessions, read-only (§3.2 `/mind/therapy`, §4.7) ----------- */
export type { TherapyActionItem, TherapySessionSummary } from './mind.repository';

/* --- Protocol-governed photography, read back (§9.8) -------------------- */
export { createMediaRepository } from './upload-outbox.repository';
export type { MediaRepository, ProtocolPhotoRow } from './upload-outbox.repository';

/* --- Metric rollups (§5.6, §9.7) — the nightly projection trend charts read -- */
export { createRollupRepository, ROLLUP_GRAINS } from './rollup.repository';
export type {
  MetricRollupRow,
  RollupGrain,
  RollupRefreshOutcome,
  RollupRepository,
  RollupWindow,
} from './rollup.repository';

/* --- §5.16's standing integrity assertions — read-only, nightly ---------
 * Placed last because it is the only reader here that queries *across* the
 * domains above rather than owning one, and because it must never be reached
 * for as a write path: there is none, deliberately (§9.1). */
export { createIntegrityReader, summariseIntegrity } from './integrity.repository';
export {
  INTEGRITY_ASSERTIONS,
  INTEGRITY_ROW_ID_CAP,
  OBSERVATION_FUTURE_GRACE_SECONDS,
} from './integrity.repository';
export type {
  IntegrityAssertion,
  IntegrityReader,
  IntegrityReport,
  IntegrityViolation,
} from './integrity.repository';
