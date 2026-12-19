/**
 * @file voiceTransactionApi.js
 * @description Cliente callable puro hacia `processVoiceTransaction` (`southamerica-east1`)
 * con validación pre-vuelo en cliente y normalización completa de errores `HttpsError`
 * a mensajes accionables en español peruano.
 *
 * REGLA CRÍTICA NODE ESM:
 * CERO imports top-level de Vue, Pinia, vue-router, DOM, Firebase SDK ni alias `@/`.
 * Firebase se importa dinámicamente (lazy) solo al usar el callable por defecto.
 */

const DATA_URL_BASE64_PREFIX_PATTERN = /^data:[^;,]+(?:;[^;,]+)*;base64,/i;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const NETWORK_MESSAGE_PATTERN =
  /failed to fetch|networkerror|network request failed|load failed|offline|err_internet_disconnected/i;

/**
 * Límites y formatos aceptados en cliente (espejo de `VOICE_LIMITS` en backend).
 */
export const VOICE_CLIENT_LIMITS = Object.freeze({
  maxAudioBytes: 2 * 1024 * 1024,
  maxAudioDurationSec: 60,
  maxTextLength: 2000,
  acceptedMimeTypes: Object.freeze([
    'audio/webm',
    'audio/mp4',
    'audio/m4a',
    'audio/mpeg',
    'audio/mp3',
    'audio/ogg',
    'audio/wav',
  ]),
  mimeNormalizationMap: Object.freeze({
    'audio/mp4': 'audio/m4a',
  }),
});

/**
 * Normaliza un MIME type de audio eliminando parámetros (`;codecs=opus`) y
 * aplicando `VOICE_CLIENT_LIMITS.mimeNormalizationMap` (`audio/mp4` → `audio/m4a`).
 *
 * @param {string} rawMimeType
 * @returns {{ valid: boolean, rawMimeType: string|null, baseMimeType: string|null, normalizedMimeType: string|null, reason: string|null }}
 */
export function normalizeVoiceAudioMimeType(rawMimeType) {
  if (typeof rawMimeType !== 'string' || !rawMimeType.trim()) {
    return {
      valid: false,
      rawMimeType: rawMimeType ?? null,
      baseMimeType: null,
      normalizedMimeType: null,
      reason: 'missing_mime_type',
    };
  }

  const baseMimeType = rawMimeType.split(';')[0].trim().toLowerCase();
  if (!baseMimeType || !VOICE_CLIENT_LIMITS.acceptedMimeTypes.includes(baseMimeType)) {
    return {
      valid: false,
      rawMimeType,
      baseMimeType: baseMimeType || null,
      normalizedMimeType: null,
      reason: 'unsupported_mime_type',
    };
  }

  const normalizedMimeType =
    VOICE_CLIENT_LIMITS.mimeNormalizationMap[baseMimeType] || baseMimeType;

  return {
    valid: true,
    rawMimeType,
    baseMimeType,
    normalizedMimeType,
    reason: null,
  };
}

/**
 * Valida una cadena base64 en JS puro (compatible con navegador y Node) y calcula
 * su tamaño exacto en bytes decodificados sin depender de `Buffer`.
 *
 * @param {string} rawBase64
 * @returns {{ valid: boolean, cleanedBase64: string|null, byteLength: number, reason: string|null }}
 */
function validateAndMeasureBase64(rawBase64) {
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    return {
      valid: false,
      cleanedBase64: null,
      byteLength: 0,
      reason: 'missing_audio',
    };
  }

  const stripped = rawBase64.trim().replace(DATA_URL_BASE64_PREFIX_PATTERN, '');
  const cleaned = stripped.replace(/\s+/g, '');

  if (!cleaned) {
    return {
      valid: false,
      cleanedBase64: null,
      byteLength: 0,
      reason: 'missing_audio',
    };
  }

  if (cleaned.length % 4 !== 0 || !BASE64_PATTERN.test(cleaned)) {
    return {
      valid: false,
      cleanedBase64: null,
      byteLength: 0,
      reason: 'invalid_base64',
    };
  }

  // Verificar bits de relleno canónicos (sin bits sobrantes no nulos).
  let padding = 0;
  if (cleaned.endsWith('==')) {
    padding = 2;
    const lastDataChar = cleaned[cleaned.length - 3];
    const lastVal = BASE64_CHARS.indexOf(lastDataChar);
    if (lastVal < 0 || (lastVal & 0x0f) !== 0) {
      return {
        valid: false,
        cleanedBase64: null,
        byteLength: 0,
        reason: 'invalid_base64',
      };
    }
  } else if (cleaned.endsWith('=')) {
    padding = 1;
    const lastDataChar = cleaned[cleaned.length - 2];
    const lastVal = BASE64_CHARS.indexOf(lastDataChar);
    if (lastVal < 0 || (lastVal & 0x03) !== 0) {
      return {
        valid: false,
        cleanedBase64: null,
        byteLength: 0,
        reason: 'invalid_base64',
      };
    }
  }

  const byteLength = (cleaned.length / 4) * 3 - padding;
  if (byteLength <= 0) {
    return {
      valid: false,
      cleanedBase64: null,
      byteLength: 0,
      reason: 'invalid_base64',
    };
  }

  return {
    valid: true,
    cleanedBase64: cleaned,
    byteLength,
    reason: null,
  };
}

/**
 * Mapeo de `details.reason` para errores `invalid-argument` y `client-validation`.
 * @param {string|null} reason
 * @returns {{ userMessage: string, retryable: boolean }}
 */
function mapInvalidArgumentReason(reason) {
  switch (reason) {
    case 'audio_too_long':
      return {
        userMessage:
          'El audio supera el máximo de 60 segundos. Graba un dictado más corto o divídelo en dos.',
        retryable: false,
      };
    case 'audio_too_large':
      return {
        userMessage:
          'El audio pesa más de 2 MB. Intenta grabar un mensaje más breve o escríbelo.',
        retryable: false,
      };
    case 'invalid_duration':
    case 'missing_audio':
    case 'invalid_base64':
    case 'invalid_audio_payload':
      return {
        userMessage:
          'No pudimos leer el audio grabado. Intenta hablar nuevamente o usa el modo escrito.',
        retryable: true,
      };
    case 'missing_mime_type':
    case 'unsupported_mime_type':
      return {
        userMessage:
          'Tu navegador generó un formato de audio no compatible. Puedes escribir tu registro aquí mismo.',
        retryable: false,
      };
    case 'empty_text':
    case 'invalid_text':
    case 'missing_input':
      return {
        userMessage: 'Escribe o dicta al menos una operación antes de enviar.',
        retryable: false,
      };
    case 'text_too_long':
      return {
        userMessage:
          'El texto supera el máximo de 2,000 caracteres. Acórtalo o divídelo en dos envíos.',
        retryable: false,
      };
    case 'missing_business_id':
      return {
        userMessage:
          'No se encontró el negocio activo. Recarga la pantalla e inténtalo de nuevo.',
        retryable: false,
      };
    case 'conflicting_modalities':
    case 'invalid_payload':
    case 'invalid_input':
    default:
      return {
        userMessage:
          'No pudimos validar los datos enviados. Recarga e inténtalo de nuevo.',
        retryable: false,
      };
  }
}

function isBrowserOffline() {
  return (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.navigator === 'object' &&
    globalThis.navigator !== null &&
    globalThis.navigator.onLine === false
  );
}

/**
 * Normaliza cualquier error de `httpsCallable`, error de red o error de validación
 * pre-vuelo al contrato uniforme de UI definido en la Sección 3 del plan Fases 3-4.
 * Es idempotente cuando recibe un objeto ya normalizado.
 *
 * @param {any} error
 * @returns {{
 *   code: string,
 *   reason: string|null,
 *   userMessage: string,
 *   retryable: boolean,
 *   quotaInfo: { dayKey?: string, dailyLimit?: number, used?: number, quotaRemaining: number } | null,
 *   requestId: string|null
 * }}
 */
export function normalizeVoiceCallableError(error) {
  if (
    error &&
    typeof error === 'object' &&
    typeof error.code === 'string' &&
    typeof error.userMessage === 'string' &&
    typeof error.retryable === 'boolean' &&
    'reason' in error &&
    'quotaInfo' in error &&
    'requestId' in error
  ) {
    return {
      code: error.code,
      reason: error.reason ?? null,
      userMessage: error.userMessage,
      retryable: error.retryable,
      quotaInfo: error.quotaInfo ? { ...error.quotaInfo } : null,
      requestId: error.requestId ?? null,
    };
  }

  const rawCode =
    error && typeof error.code === 'string' ? error.code.trim() : '';
  const code = rawCode.replace(/^functions\//i, '');
  const rawMessage =
    error && typeof error.message === 'string' ? error.message : '';
  const details =
    error?.details && typeof error.details === 'object'
      ? error.details
      : error?.customData && typeof error.customData === 'object'
        ? error.customData
        : null;

  const requestId =
    typeof details?.requestId === 'string' && details.requestId.trim()
      ? details.requestId.trim()
      : typeof error?.requestId === 'string' && error.requestId.trim()
        ? error.requestId.trim()
        : null;

  const reason =
    typeof details?.reason === 'string' && details.reason.trim()
      ? details.reason.trim()
      : typeof error?.reason === 'string' && error.reason.trim()
        ? error.reason.trim()
        : null;

  const isGenericOrMissingCode = !code || code === 'unknown';
  if (
    code === 'cancelled' ||
    code === 'network-error' ||
    NETWORK_MESSAGE_PATTERN.test(rawMessage) ||
    (isBrowserOffline() && isGenericOrMissingCode)
  ) {
    return {
      code: code || 'network-error',
      reason: 'network_error',
      userMessage:
        'Parece que no tienes conexión a internet. Verifica tu señal e inténtalo nuevamente.',
      retryable: true,
      quotaInfo: null,
      requestId,
    };
  }

  switch (code) {
    case 'unauthenticated':
      return {
        code,
        reason: reason || 'unauthenticated',
        userMessage:
          'Tu sesión expiró. Vuelve a iniciar sesión para dictar movimientos.',
        retryable: false,
        quotaInfo: null,
        requestId,
      };

    case 'permission-denied':
      return {
        code,
        reason: reason || 'permission_denied',
        userMessage:
          'No tienes permiso para registrar movimientos en este negocio.',
        retryable: false,
        quotaInfo: null,
        requestId,
      };

    case 'failed-precondition':
      if (requestId) {
        return {
          code,
          reason: reason || 'provider_unavailable',
          userMessage:
            'El servicio de voz no está disponible temporalmente. Puedes registrar tu movimiento manualmente.',
          retryable: false,
          quotaInfo: null,
          requestId,
        };
      }
      return {
        code,
        reason: reason || 'feature_disabled',
        userMessage:
          'El registro por voz aún no está activado para este negocio.',
        retryable: false,
        quotaInfo: null,
        requestId: null,
      };

    case 'resource-exhausted': {
      const dailyLimit =
        typeof details?.dailyLimit === 'number' && Number.isFinite(details.dailyLimit)
          ? details.dailyLimit
          : undefined;
      const used =
        typeof details?.used === 'number' && Number.isFinite(details.used)
          ? details.used
          : undefined;
      const dayKey =
        typeof details?.dayKey === 'string' && details.dayKey.trim()
          ? details.dayKey.trim()
          : undefined;
      const quotaInfo = {
        ...(dayKey !== undefined ? { dayKey } : {}),
        ...(dailyLimit !== undefined ? { dailyLimit } : {}),
        ...(used !== undefined ? { used } : {}),
        quotaRemaining: 0,
      };
      const userMessage =
        dailyLimit !== undefined
          ? `Alcanzaste tu límite de ${dailyLimit} registros por voz hoy. Mañana se reinicia automáticamente.`
          : 'Alcanzaste tu límite diario de registros por voz hoy. Mañana se reinicia automáticamente.';

      return {
        code,
        reason: reason || 'quota_exhausted',
        userMessage,
        retryable: false,
        quotaInfo,
        requestId,
      };
    }

    case 'deadline-exceeded':
      return {
        code,
        reason: reason || 'timeout',
        userMessage:
          'El procesamiento tardó demasiado. No se descontó de tu cuota; inténtalo nuevamente.',
        retryable: true,
        quotaInfo: null,
        requestId,
      };

    case 'unavailable':
      return {
        code,
        reason: reason || 'provider_unavailable',
        userMessage:
          'No pudimos conectarnos al servicio de voz. Revisa tu señal e inténtalo de nuevo (no consumió cuota).',
        retryable: true,
        quotaInfo: null,
        requestId,
      };

    case 'internal':
      return {
        code,
        reason: reason || 'internal_error',
        userMessage:
          'Ocurrió un problema procesando tu dictado. Intenta grabarlo de nuevo o escríbelo abajo.',
        retryable: true,
        quotaInfo: null,
        requestId,
      };

    case 'invalid-argument':
    case 'client-validation': {
      const mapped = mapInvalidArgumentReason(reason);
      return {
        code,
        reason: reason || 'invalid_payload',
        userMessage: mapped.userMessage,
        retryable: mapped.retryable,
        quotaInfo: null,
        requestId,
      };
    }

    default:
      return {
        code: code || 'unknown',
        reason,
        userMessage:
          'Ocurrió un problema procesando tu dictado. Intenta grabarlo de nuevo o escríbelo abajo.',
        retryable: true,
        quotaInfo: null,
        requestId,
      };
  }
}

/**
 * Error tipado emitido por `createVoiceTransactionApi` / `callProcessVoiceTransaction`.
 */
export class VoiceCallableClientError extends Error {
  /**
   * @param {ReturnType<typeof normalizeVoiceCallableError>} normalized
   * @param {any} [cause]
   */
  constructor(normalized, cause = undefined) {
    const info = normalizeVoiceCallableError(normalized);
    super(info.userMessage);
    this.name = 'VoiceCallableClientError';
    this.code = info.code;
    this.reason = info.reason;
    this.userMessage = info.userMessage;
    this.retryable = info.retryable;
    this.quotaInfo = info.quotaInfo;
    this.requestId = info.requestId;
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

/**
 * Valida y normaliza en cliente el payload antes de invocar `processVoiceTransaction`
 * (sin consumir red ni cuota diaria).
 *
 * @param {Object} payload
 * @returns {{
 *   valid: boolean,
 *   modality: 'audio'|'text'|null,
 *   normalizedPayload: Object|null,
 *   meta: Object|null,
 *   error: ReturnType<typeof normalizeVoiceCallableError>|null
 * }}
 */
export function validateVoiceClientRequest(payload) {
  const buildError = (reason, modality = null) => ({
    valid: false,
    modality,
    normalizedPayload: null,
    meta: null,
    error: normalizeVoiceCallableError({
      code: 'client-validation',
      details: { reason },
    }),
  });

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return buildError('invalid_payload');
  }

  const businessId =
    typeof payload.businessId === 'string' ? payload.businessId.trim() : '';
  if (!businessId) {
    return buildError('missing_business_id');
  }

  const hasAudioObject = payload.audio !== undefined && payload.audio !== null;
  const hasFlatAudio =
    payload.audioBase64 !== undefined && payload.audioBase64 !== null;
  const hasAudio = hasAudioObject || hasFlatAudio;
  const hasText = payload.text !== undefined && payload.text !== null;

  if (hasAudio && hasText) {
    return buildError('conflicting_modalities');
  }

  if (!hasAudio && !hasText) {
    return buildError('missing_input');
  }

  if (hasText) {
    if (typeof payload.text !== 'string') {
      return buildError('invalid_text', 'text');
    }
    const trimmed = payload.text.trim();
    if (!trimmed) {
      return buildError('empty_text', 'text');
    }
    if (trimmed.length > VOICE_CLIENT_LIMITS.maxTextLength) {
      return buildError('text_too_long', 'text');
    }

    return {
      valid: true,
      modality: 'text',
      normalizedPayload: {
        businessId,
        text: trimmed,
      },
      meta: {
        modality: 'text',
        textLength: trimmed.length,
      },
      error: null,
    };
  }

  const audioSource = hasAudioObject ? payload.audio : payload;
  if (!audioSource || typeof audioSource !== 'object' || Array.isArray(audioSource)) {
    return buildError('invalid_audio_payload', 'audio');
  }

  const base64Check = validateAndMeasureBase64(audioSource.audioBase64);
  if (!base64Check.valid) {
    return buildError(base64Check.reason, 'audio');
  }

  if (base64Check.byteLength > VOICE_CLIENT_LIMITS.maxAudioBytes) {
    return buildError('audio_too_large', 'audio');
  }

  const mimeCheck = normalizeVoiceAudioMimeType(audioSource.mimeType);
  if (!mimeCheck.valid) {
    return buildError(mimeCheck.reason, 'audio');
  }

  const durationSec = audioSource.durationSec;
  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return buildError('invalid_duration', 'audio');
  }

  if (durationSec > VOICE_CLIENT_LIMITS.maxAudioDurationSec) {
    return buildError('audio_too_long', 'audio');
  }

  return {
    valid: true,
    modality: 'audio',
    normalizedPayload: {
      businessId,
      audioBase64: base64Check.cleanedBase64,
      mimeType: mimeCheck.normalizedMimeType,
      durationSec,
    },
    meta: {
      modality: 'audio',
      audioBytes: base64Check.byteLength,
      rawMimeType: mimeCheck.rawMimeType,
      mimeType: mimeCheck.normalizedMimeType,
      durationSec,
    },
    error: null,
  };
}

let cachedDefaultCallablePromise = null;

async function loadDefaultProcessVoiceCallable() {
  if (!cachedDefaultCallablePromise) {
    cachedDefaultCallablePromise = Promise.all([
      import('firebase/functions'),
      import('../../firebaseInit.js'),
    ])
      .then(([{ httpsCallable }, { functions }]) => {
        return httpsCallable(functions, 'processVoiceTransaction');
      })
      .catch((err) => {
        cachedDefaultCallablePromise = null;
        throw err;
      });
  }
  return cachedDefaultCallablePromise;
}

/**
 * Crea una instancia del cliente callable de voz con soporte de inyección de
 * dependencias para tests offline en `node:test`.
 *
 * @param {Object} [options={}]
 * @param {Function} [options.callable] - Callable mock/inyectado `(payload) => Promise<{ data } | data>`
 * @param {Function} [options.getDefaultCallable] - Getter perezoso alternativo
 * @returns {{
 *   processVoiceTransaction: (payload: Object, callOptions?: { skipClientValidation?: boolean }) => Promise<Object>,
 *   validateRequest: typeof validateVoiceClientRequest,
 *   normalizeError: typeof normalizeVoiceCallableError
 * }}
 */
export function createVoiceTransactionApi({
  callable = null,
  getDefaultCallable = loadDefaultProcessVoiceCallable,
} = {}) {
  async function processVoiceTransaction(payload, callOptions = {}) {
    let requestBody = payload;

    if (!callOptions?.skipClientValidation) {
      const check = validateVoiceClientRequest(payload);
      if (!check.valid) {
        throw new VoiceCallableClientError(check.error);
      }
      requestBody = check.normalizedPayload;
    }

    try {
      const fn =
        typeof callable === 'function' ? callable : await getDefaultCallable();
      const response = await fn(requestBody);
      if (
        response &&
        typeof response === 'object' &&
        Object.prototype.hasOwnProperty.call(response, 'data')
      ) {
        return response.data;
      }
      return response;
    } catch (err) {
      if (err instanceof VoiceCallableClientError) {
        throw err;
      }
      throw new VoiceCallableClientError(normalizeVoiceCallableError(err), err);
    }
  }

  return {
    processVoiceTransaction,
    validateRequest: validateVoiceClientRequest,
    normalizeError: normalizeVoiceCallableError,
  };
}

const defaultVoiceApi = createVoiceTransactionApi();

/**
 * Invoca la Cloud Function `processVoiceTransaction` (`southamerica-east1`)
 * con validación pre-vuelo en cliente y normalización uniforme de errores.
 *
 * @param {Object} payload
 * @param {Object} [options={}]
 * @param {Function} [options.callable]
 * @param {boolean} [options.skipClientValidation]
 * @returns {Promise<Object>}
 */
export async function callProcessVoiceTransaction(payload, options = {}) {
  if (typeof options?.callable === 'function') {
    const customApi = createVoiceTransactionApi({ callable: options.callable });
    return customApi.processVoiceTransaction(payload, options);
  }
  return defaultVoiceApi.processVoiceTransaction(payload, options);
}
