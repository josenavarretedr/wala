/* eslint-disable */

/**
 * Telemetria estructurada y agregados diarios de uso para el Motor de
 * Transacciones por Voz de WALA (Etapa 2A).
 *
 * Garantiza que nunca se registren payloads de audio, transcripciones,
 * texto del usuario ni claves de API.
 */

const EVENT_NAME = 'voice_transaction_processed';
const ERROR_STATUSES = Object.freeze([
  'provider_error',
  'schema_validation_failed',
  'auth_error',
  'error',
]);
const FORBIDDEN_KEYS_LOWER = Object.freeze([
  'audiobase64',
  'transcript',
  'usertext',
  'apikey',
  'gemini_api_key',
  'rawaudio',
  'authorization',
]);

function getDefaultDb() {
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

function getFieldValue(FieldValueImpl) {
  if (FieldValueImpl) return FieldValueImpl;
  return require('firebase-admin/firestore').FieldValue;
}

function getDefaultLogger() {
  return require('firebase-functions/logger');
}

function toFiniteNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toFiniteNumberOrZero(value) {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function sanitizeContextStats(stats) {
  if (!stats || typeof stats !== 'object') return null;

  const clean = {};
  const keys = Object.keys(stats);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const value = stats[key];
    if (key === 'truncated') {
      clean.truncated = Boolean(value);
    } else if (key === 'truncatedSteps') {
      clean.truncatedSteps = Array.isArray(value)
        ? value.filter((step) => typeof step === 'string')
        : [];
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = value;
    }
  }
  return clean;
}

function stripForbiddenKeys(value, depth) {
  const currentDepth = typeof depth === 'number' ? depth : 0;
  if (!value || typeof value !== 'object' || currentDepth > 4) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripForbiddenKeys(item, currentDepth + 1));
  }

  const out = {};
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (FORBIDDEN_KEYS_LOWER.includes(key.toLowerCase())) {
      continue;
    }
    out[key] = stripForbiddenKeys(value[key], currentDepth + 1);
  }
  return out;
}

/**
 * Construye un evento estructurado de telemetria sin PII, audio,
 * transcripcion, texto de usuario ni claves de API.
 *
 * @param {Object} [params={}]
 * @returns {Object}
 */
function buildVoiceTelemetryEvent(params = {}) {
  const p = params && typeof params === 'object' ? params : {};
  const usage = p.usage && typeof p.usage === 'object' ? p.usage : {};

  const inputTokens = toFiniteNumberOrZero(
    p.inputTokens !== undefined ? p.inputTokens : usage.inputTokens
  );
  const cachedTokens = toFiniteNumberOrZero(
    p.cachedTokens !== undefined ? p.cachedTokens : usage.cachedTokens
  );
  const outputTokens = toFiniteNumberOrZero(
    p.outputTokens !== undefined ? p.outputTokens : usage.outputTokens
  );
  const thinkingTokens = toFiniteNumberOrZero(
    p.thinkingTokens !== undefined ? p.thinkingTokens : usage.thinkingTokens
  );
  const totalTokens = toFiniteNumberOrZero(
    p.totalTokens !== undefined ? p.totalTokens : usage.totalTokens
  );

  const finalModel = p.finalModel || p.modelId || null;
  const modelId = p.modelId || finalModel || null;

  return {
    event: EVENT_NAME,
    requestId: p.requestId || null,
    businessId: p.businessId || null,
    uid: p.uid || null,
    dayKey: p.dayKey || null,
    modality: p.modality || null,
    audioDurationSec: toFiniteNumberOrNull(p.audioDurationSec),
    audioBytes: toFiniteNumberOrNull(p.audioBytes),
    mimeType: p.mimeType || null,
    modelId,
    primaryModel: p.primaryModel || null,
    finalModel,
    thinkingLevel: p.thinkingLevel || null,
    escalated: Boolean(p.escalated),
    escalationReasons: Array.isArray(p.escalationReasons)
      ? p.escalationReasons.filter((reason) => typeof reason === 'string')
      : [],
    contextStats: sanitizeContextStats(p.contextStats),
    inputTokens,
    cachedTokens,
    outputTokens,
    thinkingTokens,
    totalTokens,
    latencyMs: toFiniteNumberOrNull(p.latencyMs),
    estimatedCostUsd: toFiniteNumberOrZero(p.estimatedCostUsd),
    status: p.status || 'unknown',
    operationsCount: toFiniteNumberOrZero(p.operationsCount),
    unsupportedCount: toFiniteNumberOrZero(p.unsupportedCount),
    quotaRefunded: Boolean(p.quotaRefunded),
    errorCode: p.errorCode || null,
    timestamp: p.timestamp || new Date().toISOString(),
  };
}

/**
 * Emite el evento estructurado a Cloud Logging usando `firebase-functions/logger`
 * (lazy-required) o un `loggerImpl` inyectado.
 *
 * @param {Object} event
 * @param {Object} [options={}]
 * @param {Object} [options.loggerImpl]
 * @returns {Object} Evento sanitizado emitido
 */
function logVoiceTelemetry(event, { loggerImpl } = {}) {
  const logger = loggerImpl || getDefaultLogger();
  const safeEvent = stripForbiddenKeys(event && typeof event === 'object' ? event : {});
  const isError = ERROR_STATUSES.includes(safeEvent.status);

  if (isError && typeof logger.error === 'function') {
    logger.error(safeEvent.event || EVENT_NAME, safeEvent);
  } else if (typeof logger.info === 'function') {
    logger.info(safeEvent.event || EVENT_NAME, safeEvent);
  }

  return safeEvent;
}

/**
 * Actualiza agregados diarios best-effort en
 * `businesses/{businessId}/voiceUsage/{dayKey}`.
 * Nunca lanza excepciones para no afectar la respuesta al cliente.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.businessId
 * @param {string} params.dayKey
 * @param {Object} params.event
 * @param {Object} [params.FieldValueImpl]
 * @param {Object} [params.loggerImpl]
 * @returns {Promise<{ updated: boolean, error?: string }>}
 */
async function recordVoiceUsageAggregates({
  db,
  businessId,
  dayKey,
  event,
  FieldValueImpl,
  loggerImpl,
} = {}) {
  try {
    if (!businessId || !dayKey) {
      return { updated: false, error: 'Missing businessId or dayKey' };
    }

    const firestore = db || getDefaultDb();
    const fv = getFieldValue(FieldValueImpl);
    const safeEvent = event && typeof event === 'object' ? event : {};
    const modality =
      safeEvent.modality === 'audio' || safeEvent.modality === 'text'
        ? safeEvent.modality
        : 'unknown';

    const usageRef = firestore.doc(`businesses/${businessId}/voiceUsage/${dayKey}`);
    await usageRef.set(
      {
        totalInputTokens: fv.increment(toFiniteNumberOrZero(safeEvent.inputTokens)),
        totalCachedTokens: fv.increment(toFiniteNumberOrZero(safeEvent.cachedTokens)),
        totalOutputTokens: fv.increment(toFiniteNumberOrZero(safeEvent.outputTokens)),
        totalThinkingTokens: fv.increment(toFiniteNumberOrZero(safeEvent.thinkingTokens)),
        totalEstimatedCostUsd: fv.increment(
          toFiniteNumberOrZero(safeEvent.estimatedCostUsd)
        ),
        escalatedCount: fv.increment(safeEvent.escalated ? 1 : 0),
        byModality: {
          [modality]: fv.increment(1),
        },
        lastFinalModel: safeEvent.finalModel || safeEvent.modelId || null,
        lastEscalated: Boolean(safeEvent.escalated),
        lastEscalationReasons: Array.isArray(safeEvent.escalationReasons)
          ? safeEvent.escalationReasons.filter((reason) => typeof reason === 'string')
          : [],
        lastStatus: safeEvent.status || null,
        lastRequestAt: fv.serverTimestamp(),
      },
      { merge: true }
    );

    return { updated: true };
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    try {
      const logger = loggerImpl || getDefaultLogger();
      if (logger && typeof logger.warn === 'function') {
        logger.warn('voice_usage_aggregates_failed', {
          businessId: businessId || null,
          dayKey: dayKey || null,
          error: message,
        });
      }
    } catch (_logErr) {
      // Silenciar errores de logger en ruta best-effort.
    }
    return { updated: false, error: message };
  }
}

module.exports = {
  buildVoiceTelemetryEvent,
  logVoiceTelemetry,
  recordVoiceUsageAggregates,
};
