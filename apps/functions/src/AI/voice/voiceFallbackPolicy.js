/* eslint-disable */

'use strict';

const { validateVoiceResponse } = require('./voiceSchema');
const { VOICE_PRICING_USD_PER_1M } = require('./voiceSystemPrompt');

const DEFAULT_VOICE_FALLBACK_CONFIG = Object.freeze({
  primaryModel: 'gemini-3.1-flash-lite',
  primaryThinkingLevel: 'minimal',
  fallbackModel: 'gemini-4-hydrogen',
  fallbackThinkingLevel: 'low',
  minConfidenceThreshold: 0.65,
  fallbackOnSchemaError: true,
  fallbackOnProviderError: true,
  fallbackOnContradictoryStatus: true,
  fallbackOnLongAudioSec: 35,
  longAudioConfidenceThreshold: 0.8,
});

function toNonNegativeNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function getErrorStatus(err) {
  if (!err || typeof err !== 'object') return null;
  const candidates = [
    err.status,
    err.statusCode,
    err.code,
    err.response && err.response.status,
    err.error && err.error.code,
  ];
  for (const candidate of candidates) {
    const num = Number(candidate);
    if (Number.isInteger(num) && num >= 100 && num <= 599) {
      return num;
    }
  }
  return null;
}

/**
 * Determines whether an error represents an authentication/authorization failure (401/403).
 *
 * @param {*} err
 * @returns {boolean}
 */
function isAuthError(err) {
  if (!err) return false;
  const status = getErrorStatus(err);
  if (status === 401 || status === 403) return true;

  const text = `${err && err.code ? err.code : ''} ${err && err.status ? err.status : ''} ${err && err.message ? err.message : ''}`.toUpperCase();
  if (
    text.includes('UNAUTHENTICATED') ||
    text.includes('PERMISSION_DENIED') ||
    text.includes('API_KEY_INVALID') ||
    text.includes('INVALID API KEY')
  ) {
    return true;
  }

  return false;
}

/**
 * Normalizes Gemini Interactions API usage objects (snake_case) or
 * already-normalized camelCase usage objects.
 *
 * @param {object|null|undefined} rawUsage
 * @returns {{ inputTokens: number, cachedTokens: number, outputTokens: number, thinkingTokens: number, totalTokens: number }}
 */
function normalizeUsage(rawUsage) {
  if (!rawUsage || typeof rawUsage !== 'object') {
    return {
      inputTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      totalTokens: 0,
    };
  }

  return {
    inputTokens: toNonNegativeNumber(
      rawUsage.total_input_tokens ?? rawUsage.inputTokens
    ),
    cachedTokens: toNonNegativeNumber(
      rawUsage.total_cached_tokens ?? rawUsage.cachedTokens
    ),
    outputTokens: toNonNegativeNumber(
      rawUsage.total_output_tokens ?? rawUsage.outputTokens
    ),
    thinkingTokens: toNonNegativeNumber(
      rawUsage.total_thought_tokens ?? rawUsage.thinkingTokens
    ),
    totalTokens: toNonNegativeNumber(
      rawUsage.total_tokens ?? rawUsage.totalTokens
    ),
  };
}

/**
 * Sums multiple normalized usage objects.
 *
 * @param {Array<object>} usages
 * @returns {{ inputTokens: number, cachedTokens: number, outputTokens: number, thinkingTokens: number, totalTokens: number }}
 */
function sumUsages(usages) {
  const combined = {
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
  };

  for (const item of usages) {
    const u = normalizeUsage(item);
    combined.inputTokens += u.inputTokens;
    combined.cachedTokens += u.cachedTokens;
    combined.outputTokens += u.outputTokens;
    combined.thinkingTokens += u.thinkingTokens;
    combined.totalTokens += u.totalTokens;
  }

  return combined;
}

/**
 * Estimates USD cost for a single call using VOICE_PRICING_USD_PER_1M.
 * Accounts for cached input token discount and avoids double-counting thinking tokens
 * when totalTokens === inputTokens + outputTokens.
 *
 * @param {{ model: string, usage: object|null|undefined }} params
 * @returns {number}
 */
function estimateModelCostUsd({ model, usage } = {}) {
  const pricing = model ? VOICE_PRICING_USD_PER_1M[model] : null;
  if (!pricing) {
    return 0;
  }

  const normalized = normalizeUsage(usage);
  const nonCachedInput = Math.max(0, normalized.inputTokens - normalized.cachedTokens);
  const cachedInputPrice =
    pricing.inputCached !== undefined && pricing.inputCached !== null
      ? pricing.inputCached
      : pricing.input;

  const inputCostUsd =
    (nonCachedInput / 1e6) * pricing.input +
    (normalized.cachedTokens / 1e6) * cachedInputPrice;

  // Avoid double-counting thinkingTokens when outputTokens already includes them
  const billableOutputTokens =
    normalized.totalTokens > 0 &&
    normalized.totalTokens === normalized.inputTokens + normalized.outputTokens
      ? normalized.outputTokens
      : normalized.outputTokens + normalized.thinkingTokens;

  const outputCostUsd = (billableOutputTokens / 1e6) * pricing.output;

  return inputCostUsd + outputCostUsd;
}

/**
 * Evaluates whether a primary model result should escalate to the fallback model.
 *
 * @param {object} params
 * @param {object|null|undefined} params.validationResult
 * @param {*|null} [params.primaryError=null]
 * @param {'text'|'audio'} [params.modality='text']
 * @param {number|null} [params.audioDurationSec=null]
 * @param {object} [params.config=DEFAULT_VOICE_FALLBACK_CONFIG]
 * @returns {{ shouldEscalate: boolean, reasons: string[] }}
 */
function shouldEscalateToFallback({
  validationResult,
  primaryError = null,
  modality = 'text',
  audioDurationSec = null,
  config = DEFAULT_VOICE_FALLBACK_CONFIG,
} = {}) {
  const cfg = {
    ...DEFAULT_VOICE_FALLBACK_CONFIG,
    ...(config && typeof config === 'object' ? config : {}),
  };
  const reasons = [];

  if (primaryError) {
    if (!isAuthError(primaryError) && cfg.fallbackOnProviderError) {
      reasons.push('primary_error');
    }
    return {
      shouldEscalate: reasons.length > 0,
      reasons,
    };
  }

  if (!validationResult || !validationResult.valid || !validationResult.value) {
    if (cfg.fallbackOnSchemaError) {
      reasons.push('schema_invalid');
    }
    return {
      shouldEscalate: reasons.length > 0,
      reasons,
    };
  }

  const value = validationResult.value;
  const operations = Array.isArray(value.operations) ? value.operations : [];
  const unsupportedOperations = Array.isArray(value.unsupportedOperations)
    ? value.unsupportedOperations
    : [];
  const globalAmbiguities = Array.isArray(value.globalAmbiguities)
    ? value.globalAmbiguities
    : [];

  let totalAmbiguities = globalAmbiguities.length;
  let hasLowOpConfidence = false;

  for (const op of operations) {
    const opAmbiguities = Array.isArray(op?.ambiguities) ? op.ambiguities : [];
    totalAmbiguities += opAmbiguities.length;

    if (
      typeof op?.confidence === 'number' &&
      Number.isFinite(op.confidence) &&
      op.confidence < cfg.minConfidenceThreshold
    ) {
      hasLowOpConfidence = true;
    }
  }

  if (
    value.status !== 'inaudible' &&
    typeof value.overallConfidence === 'number' &&
    Number.isFinite(value.overallConfidence) &&
    value.overallConfidence < cfg.minConfidenceThreshold
  ) {
    reasons.push('low_overall_confidence');
  }

  if (hasLowOpConfidence) {
    reasons.push('low_operation_confidence');
  }

  if (cfg.fallbackOnContradictoryStatus) {
    if (value.status === 'needs_clarification' && totalAmbiguities === 0) {
      reasons.push('clarification_without_ambiguities');
    }
    if (
      value.status === 'ok' &&
      operations.length === 0 &&
      unsupportedOperations.length === 0
    ) {
      reasons.push('ok_without_operations');
    }
  }

  const durationSec =
    audioDurationSec !== null && audioDurationSec !== undefined
      ? Number(audioDurationSec)
      : NaN;

  if (
    modality === 'audio' &&
    Number.isFinite(durationSec) &&
    durationSec > cfg.fallbackOnLongAudioSec &&
    (operations.length >= 2 ||
      totalAmbiguities > 0 ||
      (typeof value.overallConfidence === 'number' &&
        Number.isFinite(value.overallConfidence) &&
        value.overallConfidence < cfg.longAudioConfidenceThreshold))
  ) {
    reasons.push('long_complex_audio');
  }

  return {
    shouldEscalate: reasons.length > 0,
    reasons,
  };
}

/**
 * Executes a primary model request and conditionally escalates to a fallback model
 * according to the policy, combining latency, token usage, and estimated USD cost.
 *
 * Authentication/authorization errors (401/403) are always rethrown immediately.
 *
 * @param {object} params
 * @param {(request: object) => Promise<{ rawText?: string|null, latencyMs?: number, usage?: object|null }>} params.invokeModel
 * @param {object} params.primaryRequest
 * @param {object|null|undefined} [params.fallbackRequest=null]
 * @param {'text'|'audio'} [params.modality='text']
 * @param {number|null} [params.audioDurationSec=null]
 * @param {object} [params.config=DEFAULT_VOICE_FALLBACK_CONFIG]
 * @returns {Promise<object>}
 */
async function executeWithVoiceFallback({
  invokeModel,
  primaryRequest,
  fallbackRequest = null,
  modality = 'text',
  audioDurationSec = null,
  config = DEFAULT_VOICE_FALLBACK_CONFIG,
} = {}) {
  if (typeof invokeModel !== 'function') {
    throw new TypeError('invokeModel must be a function.');
  }

  const cfg = {
    ...DEFAULT_VOICE_FALLBACK_CONFIG,
    ...(config && typeof config === 'object' ? config : {}),
  };

  const primaryModel = primaryRequest?.model || cfg.primaryModel;
  const primaryThinkingLevel = primaryRequest?.thinkingLevel ?? cfg.primaryThinkingLevel;

  let primaryRawText = null;
  let primaryLatencyMs = 0;
  let primaryUsage = normalizeUsage(null);
  let primaryError = null;
  let primaryValidation = null;

  try {
    const res = await invokeModel(primaryRequest);
    primaryRawText = res && res.rawText !== undefined ? res.rawText : null;
    primaryLatencyMs = toNonNegativeNumber(res && res.latencyMs);
    primaryUsage = normalizeUsage(res && res.usage);
    primaryValidation = validateVoiceResponse(primaryRawText);
  } catch (err) {
    if (isAuthError(err)) {
      throw err;
    }
    primaryError = err;
    primaryLatencyMs = toNonNegativeNumber(err && err.latencyMs);
    primaryUsage = normalizeUsage(err && err.usage);
    primaryValidation = null;
  }

  const primaryEstimatedCostUsd = estimateModelCostUsd({
    model: primaryModel,
    usage: primaryUsage,
  });

  const primaryAttempt = {
    model: primaryModel,
    thinkingLevel: primaryThinkingLevel,
    rawText: primaryRawText,
    valid: Boolean(primaryValidation && primaryValidation.valid),
    latencyMs: primaryLatencyMs,
    usage: primaryUsage,
    estimatedCostUsd: primaryEstimatedCostUsd,
    error: primaryError,
  };

  const decision = shouldEscalateToFallback({
    validationResult: primaryValidation,
    primaryError,
    modality,
    audioDurationSec,
    config: cfg,
  });

  if (!decision.shouldEscalate || !fallbackRequest) {
    return {
      rawText: primaryAttempt.rawText,
      validation: primaryValidation,
      model: primaryAttempt.model,
      thinkingLevel: primaryAttempt.thinkingLevel,
      escalated: false,
      escalationReasons: [],
      attempts: [primaryAttempt],
      totalLatencyMs: primaryAttempt.latencyMs,
      combinedUsage: primaryAttempt.usage,
      totalEstimatedCostUsd: primaryAttempt.estimatedCostUsd,
      error: primaryAttempt.error,
    };
  }

  const fallbackModel = fallbackRequest?.model || cfg.fallbackModel;
  const fallbackThinkingLevel = fallbackRequest?.thinkingLevel ?? cfg.fallbackThinkingLevel;

  let fallbackRawText = null;
  let fallbackLatencyMs = 0;
  let fallbackUsage = normalizeUsage(null);
  let fallbackError = null;
  let fallbackValidation = null;

  try {
    const res = await invokeModel(fallbackRequest);
    fallbackRawText = res && res.rawText !== undefined ? res.rawText : null;
    fallbackLatencyMs = toNonNegativeNumber(res && res.latencyMs);
    fallbackUsage = normalizeUsage(res && res.usage);
    fallbackValidation = validateVoiceResponse(fallbackRawText);
  } catch (err) {
    if (isAuthError(err)) {
      throw err;
    }
    fallbackError = err;
    fallbackLatencyMs = toNonNegativeNumber(err && err.latencyMs);
    fallbackUsage = normalizeUsage(err && err.usage);
    fallbackValidation = null;
  }

  const fallbackEstimatedCostUsd = estimateModelCostUsd({
    model: fallbackModel,
    usage: fallbackUsage,
  });

  const fallbackAttempt = {
    model: fallbackModel,
    thinkingLevel: fallbackThinkingLevel,
    rawText: fallbackRawText,
    valid: Boolean(fallbackValidation && fallbackValidation.valid),
    latencyMs: fallbackLatencyMs,
    usage: fallbackUsage,
    estimatedCostUsd: fallbackEstimatedCostUsd,
    error: fallbackError,
  };

  const useFallback =
    fallbackAttempt.valid || !primaryAttempt.valid || Boolean(primaryAttempt.error);

  const selectedAttempt = useFallback ? fallbackAttempt : primaryAttempt;
  const selectedValidation = useFallback ? fallbackValidation : primaryValidation;

  return {
    rawText: selectedAttempt.rawText,
    validation: selectedValidation,
    model: selectedAttempt.model,
    thinkingLevel: selectedAttempt.thinkingLevel,
    escalated: true,
    escalationReasons: decision.reasons,
    attempts: [primaryAttempt, fallbackAttempt],
    totalLatencyMs: primaryAttempt.latencyMs + fallbackAttempt.latencyMs,
    combinedUsage: sumUsages([primaryAttempt.usage, fallbackAttempt.usage]),
    totalEstimatedCostUsd:
      primaryAttempt.estimatedCostUsd + fallbackAttempt.estimatedCostUsd,
    error: selectedAttempt.error,
  };
}

module.exports = {
  DEFAULT_VOICE_FALLBACK_CONFIG,
  isAuthError,
  normalizeUsage,
  estimateModelCostUsd,
  shouldEscalateToFallback,
  executeWithVoiceFallback,
};
