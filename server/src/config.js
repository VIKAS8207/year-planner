// Central configuration and limits (env-overridable where appropriate).
// Keeping numeric thresholds and defaults here prevents hardcoding across modules.

const envInt = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export const TIME = {
  DAY_MS: 86_400_000,
  HOUR_MS: 3_600_000,
  MONTHS_IN_YEAR: 12,
  HOURS_IN_DAY: 24,
  LATE_EVENING_HOUR: 18,
  LATE_NIGHT_FROM: 0,
  LATE_NIGHT_TO: 5,
  MAX_TIMED_EVENT_HOURS: 12,
  DEFAULT_DUE_HOUR: 9,
};

export const UPLOAD_LIMITS = {
  maxFileBytes: envInt('MAX_UPLOAD_MB', 200) * 1024 * 1024,
  maxFiles: envInt('MAX_UPLOAD_FILES', 2000),
  maxZipEntries: envInt('MAX_ZIP_ENTRIES', 5000),
  maxZipTotalBytes: envInt('MAX_ZIP_TOTAL_MB', 512) * 1024 * 1024,
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || '5mb',
  chunkSize: 5000,
};

export const RATE_LIMITS = {
  aiWindowMs: envInt('AI_RATE_WINDOW_MS', 60_000),
  aiMaxRequests: envInt('AI_RATE_MAX', 30),
  maxTrackedClients: 1000,
};

export const JOB_LIMITS = {
  maxJobs: envInt('MAX_JOBS', 100),
  ttlMs: envInt('JOB_TTL_MS', 30 * 60_000),
};

export const AI_LIMITS = {
  requestTimeoutMs: envInt('AI_TIMEOUT_MS', 60_000),
  maxAskLength: 500,
  geminiBatchSize: 20,
  planLookbackDays: 90,
  answerLookbackDays: 365,
  defaultPlanDays: 14,
  maxPlanSteps: 12,
  maxPlanText: 200,
};

export const MEDIA_LIMITS = {
  thumbPx: 512,
  thumbQuality: 70,
  faceSize: 192,
  scanConcurrency: 4,
  pageSize: 60,
  thumbCacheSeconds: 86_400,
  faceCacheSeconds: 300,
};

export const QUERY_LIMITS = {
  timelineLimit: 1500,
  entryDefaultLimit: 500,
  entryMaxLimit: 2000,
  chatHistoryLimit: 200,
  importLogLimit: 50,
  planListLimit: 100,
  icsReminderLimit: 500,
  previewEntries: 1000,
  previewEvents: 300,
};

export const ALLOWED_PROVIDERS = ['anthropic', 'openai', 'ollama', 'demo'];
