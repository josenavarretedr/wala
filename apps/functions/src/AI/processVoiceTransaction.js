/* eslint-disable */

'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { v4: uuidv4 } = require('uuid');

const {
  VoiceInputValidationError,
  GeminiVoiceProviderError,
  validateAndNormalizeVoiceInput,
  classifyGeminiError,
  createGeminiVoiceClient,
} = require('./voice/geminiVoiceClient');
const { checkAndConsumeVoiceQuota, refundVoiceQuota } = require('./voice/voiceQuotaGuard');
const { loadVoiceBusinessCatalog } = require('./voice/voiceCatalogLoader');
const { buildVoiceBusinessContext } = require('./voice/voiceContextBuilder');
const { validateVoiceResponse } = require('./voice/voiceSchema');
const {
  buildVoiceTelemetryEvent,
  logVoiceTelemetry,
  recordVoiceUsageAggregates,
} = require('./voice/voiceTelemetry');

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

const EXPLICIT_RESULT_STATUSES = Object.freeze([
  'ok',
  'no_operations',
  'inaudible',
  'needs_clarification',
]);

/**
 * Lazy Firestore getter so importing this module in offline tests does not
 * initialize firebase-admin credentials.
 *
 * @returns {FirebaseFirestore.Firestore}
 */
function getDefaultDb() {
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

/**
 * Safely reads a Firebase Secret value, returning an empty string when running
 * locally or in tests where the secret is not bound.
 *
 * @param {object} secret
 * @returns {string}
 */
function safeSecretValue(secret) {
  if (!secret || typeof secret.value !== 'function') {
    return '';
  }
  try {
    const val = secret.value();
    return typeof val === 'string' ? val.trim() : '';
  } catch (_err) {
    return '';
  }
}

/**
 * Maps a Gemini error classification to a safe user-facing message that never
 * leaks API keys, raw provider internals, audio payloads, or transcripts.
 *
 * @param {object|null} classification
 * @returns {string}
 */
function getSafeProviderErrorMessage(classification) {
  if (classification && classification.isTimeout) {
    return 'El procesamiento de voz excedió el tiempo de espera. Intenta nuevamente.';
  }
  if (classification && classification.isAuthError) {
    return 'Error de autenticación con el servicio de IA.';
  }
  if (classification && classification.isRecoverableProviderError) {
    return 'El servicio de IA no está disponible temporalmente. Intenta nuevamente.';
  }
  return 'Error al procesar la transacción por voz.';
}

async function safeRefundQuota(params) {
  try {
    const res = await refundVoiceQuota(params);
    return res && typeof res === 'object' ? res : { refunded: false };
  } catch (_err) {
    return { refunded: false };
  }
}

function safeLogTelemetry(event, loggerImpl) {
  try {
    logVoiceTelemetry(event, loggerImpl ? { loggerImpl } : {});
  } catch (_err) {
    // Telemetry logging must never break request handling.
  }
}

async function safeRecordAggregates(params) {
  try {
    await recordVoiceUsageAggregates(params);
  } catch (_err) {
    // Best-effort aggregate updates must never mask the primary outcome.
  }
}

function buildBaseTelemetryParams({
  requestId,
  businessId,
  uid,
  dayKey,
  normalizedInput,
  contextStats,
}) {
  return {
    requestId,
    businessId,
    uid,
    dayKey: dayKey || null,
    modality: normalizedInput.modality,
    audioDurationSec:
      normalizedInput.durationSec !== undefined && normalizedInput.durationSec !== null
        ? normalizedInput.durationSec
        : null,
    audioBytes: normalizedInput.audioBytes || 0,
    mimeType: normalizedInput.mimeType || null,
    rawMimeType: normalizedInput.rawMimeType || null,
    textLength: normalizedInput.textLength || 0,
    contextStats: contextStats || null,
  };
}

/**
 * Pure callable handler for `processVoiceTransaction` with dependency injection
 * for offline integration testing.
 *
 * @param {object} request - Firebase v2 CallableRequest-compatible object.
 * @param {object} [deps={}] - Optional injected dependencies for tests.
 * @returns {Promise<object>}
 */
async function handleProcessVoiceTransaction(request, deps = {}) {
  const requestId = deps.requestIdFn ? deps.requestIdFn() : uuidv4();

  // 1. Authentication check
  const uid =
    request && request.auth && typeof request.auth.uid === 'string'
      ? request.auth.uid.trim()
      : '';
  if (!uid) {
    throw new HttpsError(
      'unauthenticated',
      'Debes iniciar sesión para procesar transacciones por voz.',
      { requestId }
    );
  }

  // 2. Business ID check
  const rawData = request && request.data && typeof request.data === 'object' ? request.data : {};
  const businessId = typeof rawData.businessId === 'string' ? rawData.businessId.trim() : '';
  if (!businessId) {
    throw new HttpsError(
      'invalid-argument',
      'Se requiere un businessId válido.',
      { requestId }
    );
  }

  // 3. Validate and normalize multimodal input BEFORE consuming daily quota
  let normalizedInput;
  try {
    normalizedInput = validateAndNormalizeVoiceInput(rawData);
  } catch (err) {
    const isValidationErr =
      err instanceof VoiceInputValidationError ||
      (err && (err.code === 'invalid-argument' || err.name === 'VoiceInputValidationError'));
    if (isValidationErr) {
      throw new HttpsError(
        'invalid-argument',
        err.message || 'El payload de entrada de voz no es válido.',
        { requestId, reason: err.reason || 'invalid_input' }
      );
    }
    throw err;
  }

  // 4. Verify business membership, feature flag, and atomically consume daily quota
  const db = deps.db || getDefaultDb();
  const quota = await checkAndConsumeVoiceQuota({
    db,
    uid,
    businessId,
    todayStrFn: deps.todayStrFn,
    FieldValueImpl: deps.FieldValueImpl,
  });

  // 5. Load compact business catalog from Firestore and build prompt context
  const catalog = await loadVoiceBusinessCatalog({
    db,
    businessId,
    existingBusinessData: quota.businessData,
    existingConfigData: quota.configData,
  });
  const { contextText, stats: contextStats } = buildVoiceBusinessContext(catalog);

  // 6. Resolve Gemini API key (unless a mock voiceClient is injected)
  const resolvedApiKey =
    deps.apiKey || process.env.GEMINI_API_KEY || safeSecretValue(GEMINI_API_KEY);
  if (!deps.voiceClient && !resolvedApiKey) {
    const refundRes = await safeRefundQuota({
      db,
      businessId,
      dayKey: quota.dayKey,
      FieldValueImpl: deps.FieldValueImpl,
    });
    const quotaRefunded = Boolean(refundRes && refundRes.refunded);
    const missingKeyEvent = buildVoiceTelemetryEvent(
      Object.assign(
        buildBaseTelemetryParams({
          requestId,
          businessId,
          uid,
          dayKey: quota.dayKey,
          normalizedInput,
          contextStats,
        }),
        {
          status: 'missing_api_key',
          operationsCount: 0,
          unsupportedCount: 0,
          quotaRefunded,
          errorCode: 'failed-precondition',
        }
      )
    );
    safeLogTelemetry(missingKeyEvent, deps.loggerImpl);
    await safeRecordAggregates({
      db,
      businessId,
      dayKey: quota.dayKey,
      event: missingKeyEvent,
      FieldValueImpl: deps.FieldValueImpl,
      loggerImpl: deps.loggerImpl,
    });
    throw new HttpsError(
      'failed-precondition',
      'La clave de API de Gemini no está configurada en el servidor.',
      { requestId, quotaRefunded }
    );
  }

  // 7. Invoke Gemini via voiceClient (with automatic fallback policy)
  const voiceClient =
    deps.voiceClient ||
    createGeminiVoiceClient({
      apiKey: resolvedApiKey,
      sdkClient: deps.sdkClient,
      fallbackConfig: deps.fallbackConfig,
      nowFn: deps.nowFn,
    });

  let aiResult;
  try {
    aiResult = await voiceClient.processVoice({
      input: normalizedInput,
      contextText,
      fallbackConfig: deps.fallbackConfig,
    });
  } catch (err) {
    const classification =
      (err && err.classification) || classifyGeminiError(err);
    let quotaRefunded = false;
    if (classification && classification.isRecoverableProviderError) {
      const refundRes = await safeRefundQuota({
        db,
        businessId,
        dayKey: quota.dayKey,
        FieldValueImpl: deps.FieldValueImpl,
      });
      quotaRefunded = Boolean(refundRes && refundRes.refunded);
    }

    const isProviderErr = Boolean(
      err && (err instanceof GeminiVoiceProviderError || err.classification)
    );
    const errorStatus =
      classification && classification.isAuthError
        ? 'auth_error'
        : 'provider_error';
    const httpsErrorCode =
      (classification && classification.httpsErrorCode) || 'unavailable';

    const errorEvent = buildVoiceTelemetryEvent(
      Object.assign(
        buildBaseTelemetryParams({
          requestId,
          businessId,
          uid,
          dayKey: quota.dayKey,
          normalizedInput,
          contextStats,
        }),
        {
          modelId: isProviderErr ? err.finalModel || err.primaryModel || null : null,
          primaryModel: isProviderErr ? err.primaryModel || null : null,
          finalModel: isProviderErr ? err.finalModel || null : null,
          escalated: isProviderErr ? Boolean(err.escalated) : false,
          escalationReasons:
            isProviderErr && Array.isArray(err.escalationReasons) ? err.escalationReasons : [],
          attempts: isProviderErr && Array.isArray(err.attempts) ? err.attempts : [],
          usage: isProviderErr ? err.usage || null : null,
          latencyMs:
            isProviderErr && typeof err.latencyMs === 'number' ? err.latencyMs : null,
          estimatedCostUsd:
            isProviderErr && typeof err.estimatedCostUsd === 'number'
              ? err.estimatedCostUsd
              : null,
          status: errorStatus,
          operationsCount: 0,
          unsupportedCount: 0,
          quotaRefunded,
          errorCode: httpsErrorCode,
        }
      )
    );
    safeLogTelemetry(errorEvent, deps.loggerImpl);
    await safeRecordAggregates({
      db,
      businessId,
      dayKey: quota.dayKey,
      event: errorEvent,
      FieldValueImpl: deps.FieldValueImpl,
      loggerImpl: deps.loggerImpl,
    });

    throw new HttpsError(
      httpsErrorCode,
      getSafeProviderErrorMessage(classification),
      { requestId, quotaRefunded }
    );
  }

  // 8. Validate structured JSON response against canonical v1.0 schema
  const primaryModel = aiResult && (aiResult.primaryModel || aiResult.modelId) ? (aiResult.primaryModel || aiResult.modelId) : null;
  const finalModel = aiResult && (aiResult.finalModel || aiResult.modelId) ? (aiResult.finalModel || aiResult.modelId) : null;
  const modelId = aiResult && aiResult.modelId ? aiResult.modelId : finalModel || primaryModel || null;
  const thinkingLevel = aiResult && aiResult.thinkingLevel ? aiResult.thinkingLevel : null;
  const escalated = Boolean(aiResult && aiResult.escalated);
  const escalationReasons =
    aiResult && Array.isArray(aiResult.escalationReasons) ? aiResult.escalationReasons : [];
  const attempts = aiResult && Array.isArray(aiResult.attempts) ? aiResult.attempts : [];
  const latencyMs = aiResult && typeof aiResult.latencyMs === 'number' ? aiResult.latencyMs : null;
  const usage = aiResult && aiResult.usage ? aiResult.usage : null;
  const estimatedCostUsd =
    aiResult && typeof aiResult.estimatedCostUsd === 'number'
      ? aiResult.estimatedCostUsd
      : null;

  const validation =
    aiResult && aiResult.validation && typeof aiResult.validation === 'object'
      ? aiResult.validation
      : validateVoiceResponse(aiResult ? aiResult.rawText : undefined);

  if (!validation || !validation.valid || !validation.value) {
    const schemaErrorEvent = buildVoiceTelemetryEvent(
      Object.assign(
        buildBaseTelemetryParams({
          requestId,
          businessId,
          uid,
          dayKey: quota.dayKey,
          normalizedInput,
          contextStats,
        }),
        {
          modelId,
          primaryModel,
          finalModel,
          thinkingLevel,
          escalated,
          escalationReasons,
          attempts,
          usage,
          latencyMs,
          estimatedCostUsd,
          status: 'schema_validation_failed',
          operationsCount: 0,
          unsupportedCount: 0,
          quotaRefunded: false,
          errorCode: 'internal',
        }
      )
    );
    safeLogTelemetry(schemaErrorEvent, deps.loggerImpl);
    await safeRecordAggregates({
      db,
      businessId,
      dayKey: quota.dayKey,
      event: schemaErrorEvent,
      FieldValueImpl: deps.FieldValueImpl,
      loggerImpl: deps.loggerImpl,
    });

    throw new HttpsError(
      'internal',
      'La respuesta del modelo de IA no cumplió con el formato estructurado esperado.',
      { requestId }
    );
  }

  // 9. Handle explicit result statuses and unsupported operations
  const result = validation.value;
  const resultStatus = EXPLICIT_RESULT_STATUSES.includes(result.status)
    ? result.status
    : 'needs_clarification';
  const operationsCount = Array.isArray(result.operations) ? result.operations.length : 0;
  const unsupportedCount = Array.isArray(result.unsupportedOperations)
    ? result.unsupportedOperations.length
    : 0;
  const unsupportedReasons = Array.isArray(result.unsupportedOperations)
    ? result.unsupportedOperations.map((item) => item && item.reason).filter(Boolean)
    : [];

  // 10. Emit structured telemetry and update best-effort daily aggregates
  const telemetryEvent = buildVoiceTelemetryEvent(
    Object.assign(
      buildBaseTelemetryParams({
        requestId,
        businessId,
        uid,
        dayKey: quota.dayKey,
        normalizedInput,
        contextStats,
      }),
      {
        modelId,
        primaryModel,
        finalModel,
        thinkingLevel,
        escalated,
        escalationReasons,
        attempts,
        usage,
        latencyMs,
        estimatedCostUsd,
        status: resultStatus,
        operationsCount,
        unsupportedCount,
        unsupportedReasons,
        quotaRefunded: false,
      }
    )
  );
  safeLogTelemetry(telemetryEvent, deps.loggerImpl);
  await safeRecordAggregates({
    db,
    businessId,
    dayKey: quota.dayKey,
    event: telemetryEvent,
    FieldValueImpl: deps.FieldValueImpl,
    loggerImpl: deps.loggerImpl,
  });

  // 11. Return clean payload (never includes audioBase64 or secrets)
  return {
    requestId,
    modelId,
    primaryModel,
    finalModel,
    thinkingLevel,
    escalated,
    escalationReasons,
    latencyMs,
    usage,
    estimatedCostUsd,
    quotaRemaining: quota.quotaRemaining,
    quotaLimit: quota.dailyLimit,
    dayKey: quota.dayKey,
    contextStats,
    result,
  };
}

const processVoiceTransaction = onCall(
  {
    region: 'southamerica-east1',
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 60,
    secrets: [GEMINI_API_KEY],
  },
  (request) => handleProcessVoiceTransaction(request)
);

module.exports = {
  processVoiceTransaction,
  handleProcessVoiceTransaction,
  GEMINI_API_KEY,
};
