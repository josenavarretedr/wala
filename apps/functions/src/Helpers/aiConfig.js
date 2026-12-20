/* eslint-disable */

const {
  VOICE_MODEL_DEFAULTS,
  VOICE_PRICING_USD_PER_1M
} = require('../AI/voice/voiceSystemPrompt');

/**
 * Límites de plan para uso de IA
 */
const PLAN_LIMITS = {
  free: {
    maxClassificationsPerDay: 50,
    maxLLMCallsPerDay: 10,
    canUseAI: true
  },
  premium: {
    maxClassificationsPerDay: 500,
    maxLLMCallsPerDay: 200,
    canUseAI: true
  }
};

/**
 * Configuración de Grok/OpenAI/Gemini
 */
const AI_CONFIG = {
  grok: {
    model: process.env.GROK_MODEL || 'grok-3-mini',
    apiKey: process.env.XAI_API_KEY,
    endpoint: 'https://api.x.ai/v1/chat/completions'
  },
  openai: {
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    apiKey: process.env.OPENAI_API_KEY
  },
  gemini: {
    defaultModel: VOICE_MODEL_DEFAULTS.model,
    model: process.env.GEMINI_VOICE_MODEL || VOICE_MODEL_DEFAULTS.model,
    thinkingLevel: process.env.GEMINI_VOICE_THINKING_LEVEL || VOICE_MODEL_DEFAULTS.thinkingLevel,
    fallbackModel: process.env.GEMINI_VOICE_FALLBACK_MODEL || VOICE_MODEL_DEFAULTS.fallbackModel,
    fallbackThinkingLevel: process.env.GEMINI_VOICE_FALLBACK_THINKING_LEVEL || VOICE_MODEL_DEFAULTS.fallbackThinkingLevel,
    apiKey: process.env.GEMINI_API_KEY,
    store: false,
    temperature: VOICE_MODEL_DEFAULTS.temperature,
    pricingPer1MTokens: VOICE_PRICING_USD_PER_1M
  }
};

/**
 * Límites y MIME types aceptados para entrada de voz
 */
const VOICE_LIMITS = Object.freeze({
  maxAudioBytes: 2 * 1024 * 1024,
  maxAudioDurationSec: 60,
  maxTextLength: 2000,
  defaultDailyLimit: 40,
  acceptedMimeTypes: Object.freeze([
    'audio/webm',
    'audio/mp4',
    'audio/m4a',
    'audio/mpeg',
    'audio/mp3',
    'audio/ogg',
    'audio/wav'
  ]),
  mimeNormalizationMap: Object.freeze({
    'audio/mp4': 'audio/m4a'
  })
});

/**
 * Thresholds de confianza para clasificación
 */
const CONFIDENCE_THRESHOLDS = {
  AUTO_CLASSIFY: 0.90,  // >= 90% → Clasificar automáticamente
  SUGGEST: 0.70,        // >= 70% → Sugerir pero pedir confirmación
  MANUAL: 0.70          // < 70% → Marcar como manual_required
};

/**
 * TTL para caché de clasificaciones (30 días en milisegundos)
 */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

module.exports = {
  PLAN_LIMITS,
  AI_CONFIG,
  VOICE_LIMITS,
  CONFIDENCE_THRESHOLDS,
  CACHE_TTL_MS
};
