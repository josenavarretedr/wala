/* eslint-disable */

'use strict';

const { AI_CONFIG, VOICE_LIMITS } = require('../../Helpers/aiConfig');
const {
  VOICE_MODEL_DEFAULTS,
  buildVoiceInteractionParams,
} = require('./voiceSystemPrompt');
const {
  DEFAULT_VOICE_FALLBACK_CONFIG,
  executeWithVoiceFallback,
  normalizeUsage,
  isAuthError,
} = require('./voiceFallbackPolicy');

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const DATA_URL_BASE64_PREFIX_PATTERN = /^data:[^;,]+(?:;[^;,]+)*;base64,/i;

const TIMEOUT_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'DEADLINE_EXCEEDED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
]);

const TRANSIENT_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNABORTED',
  'EPIPE',
  'UND_ERR_SOCKET',
  'UNAVAILABLE',
  'RESOURCE_EXHAUSTED',
  'INTERNAL',
]);

class VoiceInputValidationError extends Error {
  constructor(message, reason = 'invalid_input') {
    super(message);
    this.name = 'VoiceInputValidationError';
    this.code = 'invalid-argument';
    this.reason = reason;
  }
}

class GeminiVoiceProviderError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'GeminiVoiceProviderError';
    this.classification = details.classification || null;
    this.latencyMs = details.latencyMs !== undefined ? details.latencyMs : 0;
    this.usage = details.usage || null;
    this.attempts = Array.isArray(details.attempts) ? details.attempts : [];
    this.escalated = Boolean(details.escalated);
    this.escalationReasons = Array.isArray(details.escalationReasons)
      ? details.escalationReasons
      : [];
    this.primaryModel = details.primaryModel || null;
    this.finalModel = details.finalModel || null;
  }
}

/**
 * Strips MIME parameters (e.g. `;codecs=opus`), validates against
 * `VOICE_LIMITS.acceptedMimeTypes`, and applies `VOICE_LIMITS.mimeNormalizationMap`.
 *
 * @param {string} rawMimeType
 * @returns {{ rawMimeType: string, baseMimeType: string, normalizedMimeType: string }}
 */
function normalizeAudioMimeType(rawMimeType) {
  if (typeof rawMimeType !== 'string' || !rawMimeType.trim()) {
    throw new VoiceInputValidationError(
      'Audio mimeType must be a non-empty string.',
      'missing_mime_type'
    );
  }

  const baseMimeType = rawMimeType.split(';')[0].trim().toLowerCase();
  if (!baseMimeType || !VOICE_LIMITS.acceptedMimeTypes.includes(baseMimeType)) {
    throw new VoiceInputValidationError(
      `Unsupported audio mimeType "${baseMimeType || rawMimeType}".`,
      'unsupported_mime_type'
    );
  }

  const normalizedMimeType =
    VOICE_LIMITS.mimeNormalizationMap[baseMimeType] || baseMimeType;

  return {
    rawMimeType,
    baseMimeType,
    normalizedMimeType,
  };
}

/**
 * Validates and normalizes either a text or audio voice payload.
 * Enforces mutual exclusivity between `audio` and `text`.
 *
 * @param {object} payload
 * @returns {object}
 */
function validateAndNormalizeVoiceInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new VoiceInputValidationError(
      'Voice input payload must be an object.',
      'invalid_payload'
    );
  }

  const hasAudioObject = payload.audio !== undefined && payload.audio !== null;
  const hasFlatAudio =
    payload.audioBase64 !== undefined && payload.audioBase64 !== null;
  const hasAudio = hasAudioObject || hasFlatAudio;
  const hasText = payload.text !== undefined && payload.text !== null;

  if (hasAudio && hasText) {
    throw new VoiceInputValidationError(
      'Provide either audio or text input, not both.',
      'conflicting_modalities'
    );
  }

  if (!hasAudio && !hasText) {
    throw new VoiceInputValidationError(
      'Either audio or text input is required.',
      'missing_input'
    );
  }

  if (hasText) {
    if (typeof payload.text !== 'string') {
      throw new VoiceInputValidationError(
        'text must be a string.',
        'invalid_text'
      );
    }

    const trimmed = payload.text.trim();
    if (trimmed.length === 0) {
      throw new VoiceInputValidationError(
        'text must not be empty.',
        'empty_text'
      );
    }

    if (trimmed.length > VOICE_LIMITS.maxTextLength) {
      throw new VoiceInputValidationError(
        `text length (${trimmed.length}) exceeds maximum (${VOICE_LIMITS.maxTextLength}).`,
        'text_too_long'
      );
    }

    return {
      modality: 'text',
      text: trimmed,
      textLength: trimmed.length,
      audioBase64: null,
      audioBytes: null,
      mimeType: null,
      rawMimeType: null,
      durationSec: null,
    };
  }

  const audioSource = hasAudioObject ? payload.audio : payload;
  if (!audioSource || typeof audioSource !== 'object' || Array.isArray(audioSource)) {
    throw new VoiceInputValidationError(
      'audio payload must be an object.',
      'invalid_audio_payload'
    );
  }

  const rawBase64 = audioSource.audioBase64;
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    throw new VoiceInputValidationError(
      'audioBase64 must be a non-empty string.',
      'missing_audio'
    );
  }

  const strippedBase64 = rawBase64
    .trim()
    .replace(DATA_URL_BASE64_PREFIX_PATTERN, '');
  const cleanedBase64 = strippedBase64.replace(/\s+/g, '');

  if (!cleanedBase64) {
    throw new VoiceInputValidationError(
      'audioBase64 must be a non-empty string.',
      'missing_audio'
    );
  }

  if (cleanedBase64.length % 4 !== 0 || !BASE64_PATTERN.test(cleanedBase64)) {
    throw new VoiceInputValidationError(
      'audioBase64 is not valid base64.',
      'invalid_base64'
    );
  }

  const decoded = Buffer.from(cleanedBase64, 'base64');
  if (decoded.length === 0 || decoded.toString('base64') !== cleanedBase64) {
    throw new VoiceInputValidationError(
      'audioBase64 is not valid base64.',
      'invalid_base64'
    );
  }

  const audioBytes = decoded.length;
  if (audioBytes > VOICE_LIMITS.maxAudioBytes) {
    throw new VoiceInputValidationError(
      `Audio payload (${audioBytes} bytes) exceeds maximum (${VOICE_LIMITS.maxAudioBytes} bytes).`,
      'audio_too_large'
    );
  }

  const mimeInfo = normalizeAudioMimeType(audioSource.mimeType);

  const durationSec = audioSource.durationSec;
  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    throw new VoiceInputValidationError(
      'durationSec must be a finite number greater than 0.',
      'invalid_duration'
    );
  }

  if (durationSec > VOICE_LIMITS.maxAudioDurationSec) {
    throw new VoiceInputValidationError(
      `durationSec (${durationSec}) exceeds maximum (${VOICE_LIMITS.maxAudioDurationSec}s).`,
      'audio_too_long'
    );
  }

  return {
    modality: 'audio',
    text: null,
    textLength: 0,
    audioBase64: cleanedBase64,
    audioBytes,
    mimeType: mimeInfo.normalizedMimeType,
    rawMimeType: mimeInfo.rawMimeType,
    durationSec,
  };
}

/**
 * Redacts API keys and key-like headers/query params from provider error messages.
 *
 * @param {*} errOrMessage
 * @param {string} [apiKey='']
 * @returns {string}
 */
function sanitizeProviderErrorMessage(errOrMessage, apiKey = '') {
  let msg = '';
  if (errOrMessage instanceof Error) {
    msg = errOrMessage.message || String(errOrMessage);
  } else if (typeof errOrMessage === 'string') {
    msg = errOrMessage;
  } else if (errOrMessage && typeof errOrMessage === 'object') {
    msg = errOrMessage.message || String(errOrMessage);
  } else {
    msg = String(
      errOrMessage !== undefined && errOrMessage !== null
        ? errOrMessage
        : 'Unknown error'
    );
  }

  if (apiKey && typeof apiKey === 'string' && apiKey.length >= 6) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
  msg = msg.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
  msg = msg.replace(/(x-goog-api-key\s*[:=]\s*)[^\s"',;]+/gi, '$1[REDACTED]');

  return msg;
}

function redactAudioPayload(message, audioBase64) {
  if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 16) {
    return message;
  }
  return message.split(audioBase64).join('[REDACTED_AUDIO]');
}

function extractErrorStatus(err) {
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

function extractErrorCodes(err) {
  const codes = [];
  if (!err || typeof err !== 'object') return codes;
  const candidates = [
    err.code,
    err.status,
    err.cause && err.cause.code,
    err.error && err.error.status,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      codes.push(candidate.trim().toUpperCase());
    }
  }
  return codes;
}

/**
 * Classifies a Gemini/network error for recoverability, timeout, auth,
 * quota refund eligibility, and Firebase HttpsError mapping.
 *
 * @param {*} err
 * @returns {{ isRecoverableProviderError: boolean, isTimeout: boolean, isAuthError: boolean, shouldRefundQuota: boolean, httpsErrorCode: string }}
 */
function classifyGeminiError(err) {
  if (isAuthError(err)) {
    return {
      isRecoverableProviderError: false,
      isTimeout: false,
      isAuthError: true,
      shouldRefundQuota: false,
      httpsErrorCode: 'failed-precondition',
    };
  }

  const status = extractErrorStatus(err);
  const codes = extractErrorCodes(err);
  const message = String(
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && err.message
        ? err.message
        : err || ''
  ).toLowerCase();

  const isTimeout =
    status === 408 ||
    status === 504 ||
    codes.some((code) => TIMEOUT_ERROR_CODES.has(code)) ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('deadline exceeded');

  if (isTimeout) {
    return {
      isRecoverableProviderError: true,
      isTimeout: true,
      isAuthError: false,
      shouldRefundQuota: true,
      httpsErrorCode: 'deadline-exceeded',
    };
  }

  const isTransient =
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    codes.some((code) => TRANSIENT_NETWORK_CODES.has(code)) ||
    message.includes('fetch failed') ||
    message.includes('socket hang up') ||
    message.includes('resource_exhausted') ||
    message.includes('unavailable') ||
    message.includes('rate limit') ||
    /\b429\b/.test(message) ||
    /\b50[023]\b/.test(message);

  if (isTransient) {
    return {
      isRecoverableProviderError: true,
      isTimeout: false,
      isAuthError: false,
      shouldRefundQuota: true,
      httpsErrorCode: 'unavailable',
    };
  }

  return {
    isRecoverableProviderError: false,
    isTimeout: false,
    isAuthError: false,
    shouldRefundQuota: false,
    httpsErrorCode: 'internal',
  };
}

/**
 * Extracts text from a `@google/genai` Interactions API response.
 * Prefers `interaction.output_text`, with fallbacks to `interaction.outputs`
 * and `interaction.steps` (`step.type === 'model_output'`).
 *
 * @param {object} interaction
 * @returns {string|null}
 */
function extractInteractionOutputText(interaction) {
  if (!interaction || typeof interaction !== 'object') {
    return null;
  }

  if (
    typeof interaction.output_text === 'string' &&
    interaction.output_text.trim().length > 0
  ) {
    return interaction.output_text;
  }

  if (Array.isArray(interaction.outputs)) {
    const parts = [];
    for (const item of interaction.outputs) {
      if (typeof item === 'string' && item.length > 0) {
        parts.push(item);
      } else if (item && typeof item === 'object') {
        if (typeof item.text === 'string' && item.text.length > 0) {
          parts.push(item.text);
        } else if (Array.isArray(item.content)) {
          for (const contentItem of item.content) {
            if (typeof contentItem === 'string' && contentItem.length > 0) {
              parts.push(contentItem);
            } else if (
              contentItem &&
              typeof contentItem === 'object' &&
              contentItem.type === 'text' &&
              typeof contentItem.text === 'string'
            ) {
              parts.push(contentItem.text);
            }
          }
        }
      }
    }
    if (parts.length > 0) {
      const joined = parts.join('');
      if (joined.trim().length > 0) {
        return joined;
      }
    }
  }

  if (Array.isArray(interaction.steps)) {
    const parts = [];
    for (const step of interaction.steps) {
      if (!step || step.type !== 'model_output') continue;
      if (typeof step.text === 'string' && step.text.length > 0) {
        parts.push(step.text);
      }
      if (Array.isArray(step.content)) {
        for (const item of step.content) {
          if (typeof item === 'string' && item.length > 0) {
            parts.push(item);
          } else if (
            item &&
            typeof item === 'object' &&
            item.type === 'text' &&
            typeof item.text === 'string'
          ) {
            parts.push(item.text);
          }
        }
      }
    }
    if (parts.length > 0) {
      const joined = parts.join('');
      if (joined.trim().length > 0) {
        return joined;
      }
    }
  }

  return typeof interaction.output_text === 'string'
    ? interaction.output_text
    : null;
}

function sanitizeErrorForAttempt(err, apiKey, audioBase64) {
  if (!err) return null;
  const safeMessage = redactAudioPayload(
    sanitizeProviderErrorMessage(err, apiKey),
    audioBase64
  );
  const copy = new Error(safeMessage);
  if (err && typeof err === 'object') {
    if (err.code !== undefined) copy.code = err.code;
    if (err.status !== undefined) copy.status = err.status;
  }
  return copy;
}

function sanitizeAttempts(attempts, apiKey, audioBase64) {
  if (!Array.isArray(attempts)) return [];
  return attempts.map((attempt) => ({
    ...attempt,
    error: attempt.error
      ? sanitizeErrorForAttempt(attempt.error, apiKey, audioBase64)
      : null,
  }));
}

/**
 * Creates a Gemini voice processing client using the `@google/genai`
 * Interactions API with `store: false` and policy-driven fallback.
 *
 * @param {object} [options={}]
 * @returns {{ processVoice: (params: object) => Promise<object> }}
 */
function createGeminiVoiceClient({
  apiKey,
  model,
  thinkingLevel,
  fallbackModel,
  fallbackThinkingLevel,
  temperature,
  fallbackConfig,
  sdkClient,
  nowFn,
} = {}) {
  const resolvedApiKey =
    apiKey !== undefined
      ? apiKey
      : process.env.GEMINI_API_KEY || AI_CONFIG.gemini.apiKey;
  const resolvedModel =
    model ||
    process.env.GEMINI_VOICE_MODEL ||
    AI_CONFIG.gemini.model ||
    VOICE_MODEL_DEFAULTS.model;
  const resolvedThinkingLevel =
    thinkingLevel ||
    process.env.GEMINI_VOICE_THINKING_LEVEL ||
    AI_CONFIG.gemini.thinkingLevel ||
    VOICE_MODEL_DEFAULTS.thinkingLevel;
  const resolvedFallbackModel =
    fallbackModel ||
    process.env.GEMINI_VOICE_FALLBACK_MODEL ||
    AI_CONFIG.gemini.fallbackModel ||
    VOICE_MODEL_DEFAULTS.fallbackModel;
  const resolvedFallbackThinkingLevel =
    fallbackThinkingLevel ||
    process.env.GEMINI_VOICE_FALLBACK_THINKING_LEVEL ||
    AI_CONFIG.gemini.fallbackThinkingLevel ||
    VOICE_MODEL_DEFAULTS.fallbackThinkingLevel;
  const resolvedTemperature =
    temperature !== undefined && temperature !== null
      ? temperature
      : AI_CONFIG.gemini.temperature;

  let cachedSdkClient = sdkClient || null;

  function getSdkClient() {
    if (cachedSdkClient) {
      return cachedSdkClient;
    }
    if (
      !resolvedApiKey ||
      typeof resolvedApiKey !== 'string' ||
      !resolvedApiKey.trim()
    ) {
      const authErr = new Error('GEMINI_API_KEY is not configured.');
      authErr.code = 'UNAUTHENTICATED';
      throw authErr;
    }
    const { GoogleGenAI } = require('@google/genai');
    cachedSdkClient = new GoogleGenAI({ apiKey: resolvedApiKey });
    return cachedSdkClient;
  }

  const clock = typeof nowFn === 'function' ? nowFn : Date.now;

  async function processVoice({
    input,
    contextText,
    fallbackConfig: callFallbackConfig,
  } = {}) {
    const validated = validateAndNormalizeVoiceInput(input);

    const normalizedInput = {
      modality: validated.modality,
      text: validated.text,
      textLength: validated.textLength,
      audioBytes: validated.audioBytes,
      mimeType: validated.mimeType,
      rawMimeType: validated.rawMimeType,
      durationSec: validated.durationSec,
    };

    const effectiveFallbackConfig = {
      ...DEFAULT_VOICE_FALLBACK_CONFIG,
      primaryModel: resolvedModel,
      primaryThinkingLevel: resolvedThinkingLevel,
      fallbackModel: resolvedFallbackModel,
      fallbackThinkingLevel: resolvedFallbackThinkingLevel,
      ...(fallbackConfig && typeof fallbackConfig === 'object'
        ? fallbackConfig
        : {}),
      ...(callFallbackConfig && typeof callFallbackConfig === 'object'
        ? callFallbackConfig
        : {}),
    };

    const primaryRequestParams = buildVoiceInteractionParams({
      modality: validated.modality,
      contextText,
      userText: validated.text,
      audioBase64: validated.audioBase64,
      mimeType: validated.mimeType,
      model: effectiveFallbackConfig.primaryModel,
      thinkingLevel: effectiveFallbackConfig.primaryThinkingLevel,
      temperature: resolvedTemperature,
    });

    const primaryRequest = {
      model: effectiveFallbackConfig.primaryModel,
      thinkingLevel: effectiveFallbackConfig.primaryThinkingLevel,
      requestParams: primaryRequestParams,
    };

    const fallbackRequestParams = buildVoiceInteractionParams({
      modality: validated.modality,
      contextText,
      userText: validated.text,
      audioBase64: validated.audioBase64,
      mimeType: validated.mimeType,
      model: effectiveFallbackConfig.fallbackModel,
      thinkingLevel: effectiveFallbackConfig.fallbackThinkingLevel,
      temperature: resolvedTemperature,
    });

    const fallbackRequest = {
      model: effectiveFallbackConfig.fallbackModel,
      thinkingLevel: effectiveFallbackConfig.fallbackThinkingLevel,
      requestParams: fallbackRequestParams,
    };

    const invokeModel = async (req) => {
      const startedAt = clock();
      try {
        const sdk = getSdkClient();
        const interaction = await sdk.interactions.create(req.requestParams);
        const latencyMs = Math.max(0, clock() - startedAt);
        const rawText = extractInteractionOutputText(interaction);
        const usage =
          interaction && (interaction.usage || interaction.usage_metadata)
            ? interaction.usage || interaction.usage_metadata
            : null;
        return { rawText, latencyMs, usage };
      } catch (err) {
        const latencyMs = Math.max(0, clock() - startedAt);
        if (err && typeof err === 'object') {
          try {
            if (err.latencyMs === undefined) {
              err.latencyMs = latencyMs;
            }
          } catch (_ignore) {
            // Ignore non-extensible errors
          }
        }
        throw err;
      }
    };

    let execRes;
    try {
      execRes = await executeWithVoiceFallback({
        invokeModel,
        primaryRequest,
        fallbackRequest,
        modality: validated.modality,
        audioDurationSec: validated.durationSec,
        config: effectiveFallbackConfig,
      });
    } catch (err) {
      const classification = classifyGeminiError(err);
      const safeMessage = redactAudioPayload(
        sanitizeProviderErrorMessage(err, resolvedApiKey),
        validated.audioBase64
      );
      throw new GeminiVoiceProviderError(safeMessage, {
        classification,
        latencyMs: err && typeof err.latencyMs === 'number' ? err.latencyMs : 0,
        usage: err && err.usage ? normalizeUsage(err.usage) : null,
        attempts: [],
        escalated: false,
        escalationReasons: [],
        primaryModel: primaryRequest.model,
        finalModel: primaryRequest.model,
      });
    }

    if (execRes && execRes.error) {
      const classification = classifyGeminiError(execRes.error);
      const safeMessage = redactAudioPayload(
        sanitizeProviderErrorMessage(execRes.error, resolvedApiKey),
        validated.audioBase64
      );
      throw new GeminiVoiceProviderError(safeMessage, {
        classification,
        latencyMs: execRes.totalLatencyMs,
        usage: execRes.combinedUsage,
        attempts: sanitizeAttempts(
          execRes.attempts,
          resolvedApiKey,
          validated.audioBase64
        ),
        escalated: execRes.escalated,
        escalationReasons: execRes.escalationReasons,
        primaryModel: primaryRequest.model,
        finalModel: execRes.model,
      });
    }

    return {
      rawText: execRes.rawText,
      validation: execRes.validation,
      modelId: execRes.model,
      primaryModel: primaryRequest.model,
      finalModel: execRes.model,
      thinkingLevel: execRes.thinkingLevel,
      escalated: execRes.escalated,
      escalationReasons: execRes.escalationReasons,
      attempts: sanitizeAttempts(
        execRes.attempts,
        resolvedApiKey,
        validated.audioBase64
      ),
      latencyMs: execRes.totalLatencyMs,
      usage: execRes.combinedUsage,
      estimatedCostUsd: execRes.totalEstimatedCostUsd,
      normalizedInput,
    };
  }

  return {
    processVoice,
  };
}

module.exports = {
  VoiceInputValidationError,
  GeminiVoiceProviderError,
  normalizeAudioMimeType,
  validateAndNormalizeVoiceInput,
  sanitizeProviderErrorMessage,
  classifyGeminiError,
  extractInteractionOutputText,
  createGeminiVoiceClient,
};
