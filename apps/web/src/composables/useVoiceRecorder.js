/**
 * @file useVoiceRecorder.js
 * @description Composable multiplataforma de grabación de audio para Chrome/Android/Desktop
 * (`audio/webm;codecs=opus` / `audio/webm`) y Safari/iOS (`audio/mp4` → `audio/m4a`).
 *
 * REGLAS CRÍTICAS:
 * - Cero persistencia de audio en localStorage, sessionStorage, IndexedDB, Firestore ni Storage.
 * - Limpieza estricta de tracks, AudioContext, intervalos y requestAnimationFrame en
 *   `stop()`, `cancel()` y `onUnmounted()`.
 * - Compatible con Node 22 ESM (`node --test`): solo registra `onUnmounted()` si existe
 *   una instancia de componente Vue activa (`getCurrentInstance()`).
 */

import { ref, computed, onUnmounted, getCurrentInstance } from 'vue';
import {
  VOICE_CLIENT_LIMITS,
  normalizeVoiceAudioMimeType,
} from '../services/voice/voiceTransactionApi.js';

export const VOICE_RECORDER_LIMITS = Object.freeze({
  minDurationSec: 0.5,
  nearLimitSec: 50,
  maxDurationSec: VOICE_CLIENT_LIMITS.maxAudioDurationSec,
  maxAudioBytes: VOICE_CLIENT_LIMITS.maxAudioBytes,
  mimePriority: Object.freeze([
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ]),
});

const DATA_URL_BASE64_PREFIX_PATTERN = /^data:[^;,]+(?:;[^;,]+)*;base64,/i;

/**
 * Selecciona el mejor MIME type soportado por `MediaRecorder` siguiendo el orden
 * recomendado: `audio/webm;codecs=opus` → `audio/webm` → `audio/mp4` → `''`.
 *
 * @param {typeof MediaRecorder|undefined} mediaRecorderCtor
 * @returns {string}
 */
export function pickSupportedAudioMimeType(
  mediaRecorderCtor = globalThis.MediaRecorder
) {
  if (!mediaRecorderCtor || typeof mediaRecorderCtor !== 'function') {
    return '';
  }
  if (typeof mediaRecorderCtor.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of VOICE_RECORDER_LIMITS.mimePriority) {
    try {
      if (mediaRecorderCtor.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignorar errores de navegadores con isTypeSupported estricto
    }
  }
  return '';
}

/**
 * Mapea errores del navegador o validaciones locales de grabación a un objeto
 * accionable en español peruano.
 *
 * @param {any} error
 * @returns {{ code: string, userMessage: string, fallbackToTextRecommended: boolean }}
 */
export function mapRecorderError(error) {
  const rawName =
    error && typeof error.name === 'string' && error.name.trim()
      ? error.name.trim()
      : error && typeof error.code === 'string' && error.code.trim()
        ? error.code.trim()
        : 'UNKNOWN_RECORDER_ERROR';

  switch (rawName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        code: rawName,
        userMessage:
          'Necesitamos permiso para usar tu micrófono. Actívalo en el navegador o escribe tu registro aquí mismo.',
        fallbackToTextRecommended: true,
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        code: rawName,
        userMessage:
          'No detectamos ningún micrófono disponible en este dispositivo. Puedes escribir tu registro aquí mismo.',
        fallbackToTextRecommended: true,
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        code: rawName,
        userMessage:
          'Otro programa o pestaña está usando el micrófono. Ciérralo e intenta de nuevo, o escríbelo abajo.',
        fallbackToTextRecommended: true,
      };
    case 'OverconstrainedError':
      return {
        code: rawName,
        userMessage:
          'No pudimos configurar el micrófono con los ajustes requeridos. Intenta de nuevo o usa el modo escrito.',
        fallbackToTextRecommended: true,
      };
    case 'NotSupportedError':
    case 'MEDIA_RECORDER_UNSUPPORTED':
      return {
        code: rawName,
        userMessage:
          'Tu navegador no permite grabar audio desde la web. Puedes escribir tu registro aquí mismo.',
        fallbackToTextRecommended: true,
      };
    case 'RECORDING_TOO_SHORT':
      return {
        code: rawName,
        userMessage:
          'El audio es muy corto (mínimo 0.5 segundos). Mantén la grabación un momento y vuelve a intentarlo.',
        fallbackToTextRecommended: false,
      };
    case 'AUDIO_TOO_LARGE':
      return {
        code: rawName,
        userMessage:
          'El audio pesa más de 2 MB. Graba un dictado más breve o divídelo, o usa el modo escrito.',
        fallbackToTextRecommended: true,
      };
    case 'EMPTY_AUDIO':
      return {
        code: rawName,
        userMessage:
          'No se capturó audio válido. Verifica tu micrófono e intenta de nuevo, o escríbelo abajo.',
        fallbackToTextRecommended: true,
      };
    case 'AUDIO_READ_ERROR':
      return {
        code: rawName,
        userMessage:
          'No pudimos procesar el audio grabado en este navegador. Intenta de nuevo o usa el modo escrito.',
        fallbackToTextRecommended: true,
      };
    default:
      return {
        code: rawName,
        userMessage:
          'No pudimos grabar audio en este momento. Intenta de nuevo o escribe tu registro aquí mismo.',
        fallbackToTextRecommended: true,
      };
  }
}

/**
 * Convierte un `Blob` de audio en una cadena base64 pura (sin prefijo `data:...;base64,`)
 * usando `FileReader`.
 *
 * @param {Blob} blob
 * @param {typeof FileReader|undefined} [FileReaderCtor=globalThis.FileReader]
 * @returns {Promise<string>}
 */
export function blobToPureBase64(blob, FileReaderCtor = globalThis.FileReader) {
  return new Promise((resolve, reject) => {
    if (!blob) {
      reject(Object.assign(new Error('No audio blob'), { name: 'EMPTY_AUDIO' }));
      return;
    }
    if (!FileReaderCtor || typeof FileReaderCtor !== 'function') {
      reject(Object.assign(new Error('FileReader unavailable'), { name: 'AUDIO_READ_ERROR' }));
      return;
    }

    const reader = new FileReaderCtor();
    let settled = false;

    const finishError = (err) => {
      if (settled) return;
      settled = true;
      reject(err || Object.assign(new Error('FileReader error'), { name: 'AUDIO_READ_ERROR' }));
    };

    const finishSuccess = (rawResult) => {
      if (settled) return;
      settled = true;
      const str = String(rawResult || '').trim();
      const stripped = str.replace(DATA_URL_BASE64_PREFIX_PATTERN, '');
      const commaIdx = stripped.indexOf(',');
      const pure = (commaIdx >= 0 ? stripped.slice(commaIdx + 1) : stripped).replace(/\s+/g, '');
      if (!pure) {
        reject(Object.assign(new Error('Empty base64 result'), { name: 'EMPTY_AUDIO' }));
        return;
      }
      resolve(pure);
    };

    reader.onloadend = () => {
      if (reader.error) {
        finishError(Object.assign(reader.error, { name: 'AUDIO_READ_ERROR' }));
        return;
      }
      finishSuccess(reader.result);
    };
    reader.onerror = () => {
      finishError(Object.assign(new Error('FileReader failed'), { name: 'AUDIO_READ_ERROR' }));
    };

    try {
      reader.readAsDataURL(blob);
    } catch (err) {
      finishError(Object.assign(err || new Error('readAsDataURL failed'), { name: 'AUDIO_READ_ERROR' }));
    }
  });
}

/**
 * Composable reactivo multiplataforma para captura de audio efímera en memoria RAM.
 *
 * @param {Object} [options={}]
 */
export function useVoiceRecorder(options = {}) {
  const minDurationSec =
    typeof options.minDurationSec === 'number'
      ? options.minDurationSec
      : VOICE_RECORDER_LIMITS.minDurationSec;
  const nearLimitSec =
    typeof options.nearLimitSec === 'number'
      ? options.nearLimitSec
      : VOICE_RECORDER_LIMITS.nearLimitSec;
  const maxDurationSec =
    typeof options.maxDurationSec === 'number'
      ? options.maxDurationSec
      : VOICE_RECORDER_LIMITS.maxDurationSec;
  const maxAudioBytes =
    typeof options.maxAudioBytes === 'number'
      ? options.maxAudioBytes
      : VOICE_RECORDER_LIMITS.maxAudioBytes;
  const tickIntervalMs =
    typeof options.tickIntervalMs === 'number' ? options.tickIntervalMs : 100;
  const timesliceMs =
    typeof options.timesliceMs === 'number' ? options.timesliceMs : 250;

  const getMediaDevices = () =>
    options.mediaDevices !== undefined
      ? options.mediaDevices
      : globalThis.navigator?.mediaDevices || null;
  const getMediaRecorderCtor = () =>
    options.MediaRecorderCtor !== undefined
      ? options.MediaRecorderCtor
      : globalThis.MediaRecorder;
  const getAudioContextCtor = () =>
    options.AudioContextCtor !== undefined
      ? options.AudioContextCtor
      : globalThis.AudioContext || globalThis.webkitAudioContext || null;
  const getFileReaderCtor = () =>
    options.FileReaderCtor !== undefined
      ? options.FileReaderCtor
      : globalThis.FileReader;
  const getBlobCtor = () =>
    options.BlobCtor !== undefined ? options.BlobCtor : globalThis.Blob;
  const nowFn =
    typeof options.now === 'function' ? options.now : () => Date.now();
  const setIntervalFn =
    typeof options.setIntervalFn === 'function'
      ? options.setIntervalFn
      : (...args) => setInterval(...args);
  const clearIntervalFn =
    typeof options.clearIntervalFn === 'function'
      ? options.clearIntervalFn
      : (id) => clearInterval(id);
  const rafFn =
    typeof options.rafFn === 'function'
      ? options.rafFn
      : typeof globalThis.requestAnimationFrame === 'function'
        ? (cb) => globalThis.requestAnimationFrame(cb)
        : null;
  const cancelRafFn =
    typeof options.cancelRafFn === 'function'
      ? options.cancelRafFn
      : typeof globalThis.cancelAnimationFrame === 'function'
        ? (id) => globalThis.cancelAnimationFrame(id)
        : null;
  const onAutoStop =
    typeof options.onAutoStop === 'function' ? options.onAutoStop : null;

  // Estado reactivo
  const status = ref('idle'); // 'idle' | 'requesting_permission' | 'recording' | 'processing_audio' | 'ready' | 'error'
  const elapsedMs = ref(0);
  const audioLevel = ref(0);
  const rawMimeType = ref('');
  const mimeType = ref('');
  const lastResult = ref(null);
  const error = ref(null);

  const isSupported = computed(() => {
    const mediaDevices = getMediaDevices();
    const MediaRecorderCtor = getMediaRecorderCtor();
    return Boolean(
      mediaDevices &&
        typeof mediaDevices.getUserMedia === 'function' &&
        MediaRecorderCtor &&
        typeof MediaRecorderCtor === 'function'
    );
  });

  const isRecording = computed(() => status.value === 'recording');

  const durationSec = computed(() =>
    Math.round((Math.max(0, elapsedMs.value) / 1000) * 100) / 100
  );

  const remainingSec = computed(() =>
    Math.max(0, Math.round((maxDurationSec - durationSec.value) * 100) / 100)
  );

  const isNearLimit = computed(
    () => status.value === 'recording' && durationSec.value >= nearLimitSec
  );

  // Recursos internos en RAM
  let mediaStream = null;
  let mediaRecorder = null;
  let audioContext = null;
  let analyserNode = null;
  let analyserSource = null;
  let analyserBuffer = null;
  let tickTimerId = null;
  let rafId = null;
  let recordedChunks = [];
  let startedAtMs = 0;
  let wasCancelled = false;
  let activeSessionId = 0;
  let stopPromise = null;
  let resolveStopPromise = null;
  let autoStopTriggered = false;

  function stopTracks(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    try {
      const tracks = stream.getTracks();
      if (Array.isArray(tracks)) {
        for (const track of tracks) {
          try {
            if (track && typeof track.stop === 'function') {
              track.stop();
            }
          } catch {
            // Ignorar errores al liberar tracks individuales
          }
        }
      }
    } catch {
      // Ignorar errores de stream
    }
  }

  function clearTimersAndMeter() {
    if (tickTimerId !== null) {
      try {
        clearIntervalFn(tickTimerId);
      } catch {
        // ignore
      }
      tickTimerId = null;
    }
    if (rafId !== null) {
      try {
        if (cancelRafFn) cancelRafFn(rafId);
      } catch {
        // ignore
      }
      rafId = null;
    }
    audioLevel.value = 0;
  }

  function closeAudioContext() {
    if (analyserSource && typeof analyserSource.disconnect === 'function') {
      try {
        analyserSource.disconnect();
      } catch {
        // ignore
      }
    }
    analyserSource = null;
    analyserNode = null;
    analyserBuffer = null;

    if (audioContext) {
      const ctxToClose = audioContext;
      audioContext = null;
      try {
        if (ctxToClose.state !== 'closed' && typeof ctxToClose.close === 'function') {
          const maybePromise = ctxToClose.close();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        }
      } catch {
        // ignore
      }
    }
  }

  function cleanupResources() {
    clearTimersAndMeter();
    closeAudioContext();
    if (mediaStream) {
      const streamToStop = mediaStream;
      mediaStream = null;
      stopTracks(streamToStop);
    }
    mediaRecorder = null;
  }

  function setupAudioLevelMeter(stream) {
    const AudioContextCtor = getAudioContextCtor();
    if (!AudioContextCtor || typeof AudioContextCtor !== 'function') {
      audioLevel.value = 0;
      return;
    }
    try {
      const ctx = new AudioContextCtor();
      if (typeof ctx.createAnalyser !== 'function' || typeof ctx.createMediaStreamSource !== 'function') {
        if (typeof ctx.close === 'function') {
          const p = ctx.close();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        audioLevel.value = 0;
        return;
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      audioContext = ctx;
      analyserSource = source;
      analyserNode = analyser;
      analyserBuffer = new Uint8Array(analyser.frequencyBinCount || 128);

      const sampleLevel = () => {
        if (!analyserNode || !analyserBuffer || status.value !== 'recording') {
          audioLevel.value = 0;
          return;
        }
        try {
          if (typeof analyserNode.getByteTimeDomainData === 'function') {
            analyserNode.getByteTimeDomainData(analyserBuffer);
            let sumSquares = 0;
            for (let i = 0; i < analyserBuffer.length; i += 1) {
              const normalized = (analyserBuffer[i] - 128) / 128;
              sumSquares += normalized * normalized;
            }
            const rms = Math.sqrt(sumSquares / analyserBuffer.length);
            audioLevel.value = Math.min(1, Math.max(0, Math.round(rms * 3.5 * 100) / 100));
          } else {
            audioLevel.value = 0;
          }
        } catch {
          audioLevel.value = 0;
          return;
        }
        if (rafFn && status.value === 'recording') {
          rafId = rafFn(sampleLevel);
        }
      };

      if (rafFn) {
        rafId = rafFn(sampleLevel);
      }
    } catch {
      // Degradación segura si Web Audio está restringido (ej. Safari iOS)
      closeAudioContext();
      audioLevel.value = 0;
    }
  }

  function settlePendingStop(value) {
    if (typeof resolveStopPromise === 'function') {
      const resolve = resolveStopPromise;
      resolveStopPromise = null;
      stopPromise = null;
      resolve(value);
    }
  }

  function setErrorState(errObj) {
    const mapped =
      errObj &&
      typeof errObj.code === 'string' &&
      typeof errObj.userMessage === 'string' &&
      typeof errObj.fallbackToTextRecommended === 'boolean'
        ? errObj
        : mapRecorderError(errObj);
    error.value = mapped;
    status.value = 'error';
    return mapped;
  }

  /**
   * Inicia la grabación de audio desde el micrófono del dispositivo.
   * @returns {Promise<boolean>}
   */
  async function start() {
    if (status.value === 'recording' || status.value === 'requesting_permission') {
      return false;
    }

    error.value = null;
    lastResult.value = null;
    recordedChunks = [];
    elapsedMs.value = 0;
    rawMimeType.value = '';
    mimeType.value = '';
    audioLevel.value = 0;
    wasCancelled = false;
    autoStopTriggered = false;
    activeSessionId += 1;
    const sessionId = activeSessionId;

    if (!isSupported.value) {
      setErrorState({ name: 'MEDIA_RECORDER_UNSUPPORTED' });
      return false;
    }

    const mediaDevices = getMediaDevices();
    const MediaRecorderCtor = getMediaRecorderCtor();

    status.value = 'requesting_permission';

    let acquiredStream = null;
    try {
      acquiredStream = await mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (sessionId !== activeSessionId || wasCancelled) {
        return false;
      }
      cleanupResources();
      setErrorState(err);
      return false;
    }

    // Guardia de carrera: si cancel() / unmount ocurrió durante getUserMedia
    if (sessionId !== activeSessionId || wasCancelled) {
      stopTracks(acquiredStream);
      return false;
    }

    mediaStream = acquiredStream;

    const preferredMime = pickSupportedAudioMimeType(MediaRecorderCtor);
    let recorder;
    try {
      recorder = preferredMime
        ? new MediaRecorderCtor(mediaStream, { mimeType: preferredMime })
        : new MediaRecorderCtor(mediaStream);
    } catch (err) {
      // Fallback sin especificar mimeType si el constructor rechaza la opción
      try {
        recorder = new MediaRecorderCtor(mediaStream);
      } catch (fallbackErr) {
        cleanupResources();
        setErrorState(fallbackErr || err);
        return false;
      }
    }

    mediaRecorder = recorder;
    const initialMime = recorder.mimeType || preferredMime || '';
    rawMimeType.value = initialMime;
    const normInit = initialMime ? normalizeVoiceAudioMimeType(initialMime) : null;
    mimeType.value = normInit?.valid ? normInit.normalizedMimeType : '';

    recorder.ondataavailable = (event) => {
      if (sessionId !== activeSessionId || wasCancelled) return;
      if (event && event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onerror = (event) => {
      if (sessionId !== activeSessionId || wasCancelled) return;
      const errObj = event?.error || { name: 'NotReadableError' };
      recordedChunks = [];
      cleanupResources();
      setErrorState(errObj);
      settlePendingStop(null);
    };

    recorder.onstop = async () => {
      if (sessionId !== activeSessionId) return;

      const measuredElapsedMs = Math.max(0, nowFn() - startedAtMs);
      elapsedMs.value = measuredElapsedMs;
      const finalDurationSec =
        Math.round(Math.min(measuredElapsedMs / 1000, maxDurationSec) * 100) / 100;
      const chunksSnapshot = recordedChunks;
      recordedChunks = [];

      const actualRawMime =
        recorder.mimeType || preferredMime || rawMimeType.value || 'audio/webm';
      const didAutoStop = autoStopTriggered;
      const cancelledNow = wasCancelled;

      cleanupResources();

      if (cancelledNow) {
        status.value = 'idle';
        elapsedMs.value = 0;
        rawMimeType.value = '';
        mimeType.value = '';
        settlePendingStop(null);
        return;
      }

      if (measuredElapsedMs / 1000 < minDurationSec) {
        setErrorState({ name: 'RECORDING_TOO_SHORT' });
        settlePendingStop(null);
        return;
      }

      const BlobCtor = getBlobCtor();
      const blob = new BlobCtor(chunksSnapshot, {
        type: actualRawMime || 'audio/webm',
      });

      if (!blob || blob.size <= 0) {
        setErrorState({ name: 'EMPTY_AUDIO' });
        settlePendingStop(null);
        return;
      }

      if (blob.size > maxAudioBytes) {
        setErrorState({ name: 'AUDIO_TOO_LARGE' });
        settlePendingStop(null);
        return;
      }

      status.value = 'processing_audio';

      let audioBase64 = '';
      try {
        audioBase64 = await blobToPureBase64(blob, getFileReaderCtor());
      } catch (readErr) {
        if (sessionId !== activeSessionId || wasCancelled) {
          settlePendingStop(null);
          return;
        }
        setErrorState(readErr);
        settlePendingStop(null);
        return;
      }

      if (sessionId !== activeSessionId || wasCancelled) {
        settlePendingStop(null);
        return;
      }

      const mimeCheck = normalizeVoiceAudioMimeType(actualRawMime);
      if (!mimeCheck.valid) {
        setErrorState({ name: 'NotSupportedError' });
        settlePendingStop(null);
        return;
      }

      rawMimeType.value = actualRawMime;
      mimeType.value = mimeCheck.normalizedMimeType;

      const result = {
        audioBase64,
        mimeType: mimeCheck.normalizedMimeType,
        rawMimeType: actualRawMime,
        durationSec: finalDurationSec,
        bytes: blob.size,
        blob,
        autoStopped: didAutoStop,
      };

      lastResult.value = result;
      status.value = 'ready';
      settlePendingStop(result);

      if (didAutoStop && onAutoStop) {
        try {
          onAutoStop(result);
        } catch {
          // No propagar errores de callback externo
        }
      }
    };

    try {
      startedAtMs = nowFn();
      if (timesliceMs > 0) {
        recorder.start(timesliceMs);
      } else {
        recorder.start();
      }
      status.value = 'recording';
    } catch (err) {
      cleanupResources();
      setErrorState(err);
      return false;
    }

    setupAudioLevelMeter(mediaStream);

    tickTimerId = setIntervalFn(() => {
      if (sessionId !== activeSessionId || status.value !== 'recording') return;
      const elapsed = Math.max(0, nowFn() - startedAtMs);
      elapsedMs.value = elapsed;
      if (elapsed / 1000 >= maxDurationSec && !autoStopTriggered) {
        autoStopTriggered = true;
        stop({ autoStopped: true });
      }
    }, tickIntervalMs);

    return true;
  }

  /**
   * Detiene la grabación activa, libera recursos y devuelve el audio procesado
   * en base64 puro (o `null` si se canceló / falló validación).
   *
   * @param {{ autoStopped?: boolean }} [stopOptions={}]
   * @returns {Promise<Object|null>}
   */
  function stop(stopOptions = {}) {
    if (stopPromise) {
      return stopPromise;
    }
    if (!mediaRecorder || (status.value !== 'recording' && status.value !== 'processing_audio')) {
      return Promise.resolve(null);
    }

    if (stopOptions && stopOptions.autoStopped) {
      autoStopTriggered = true;
    }

    clearTimersAndMeter();

    stopPromise = new Promise((resolve) => {
      resolveStopPromise = resolve;
    });

    try {
      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      } else {
        cleanupResources();
        settlePendingStop(null);
      }
    } catch (err) {
      cleanupResources();
      setErrorState(err);
      settlePendingStop(null);
    }

    return stopPromise;
  }

  /**
   * Cancela inmediatamente la grabación o solicitud de permiso, libera micrófono,
   * AudioContext y timers, y limpia la memoria sin emitir resultado.
   */
  function cancel() {
    wasCancelled = true;
    activeSessionId += 1;
    autoStopTriggered = false;
    recordedChunks = [];

    const recorderToStop = mediaRecorder;
    mediaRecorder = null;
    if (recorderToStop) {
      try {
        recorderToStop.ondataavailable = null;
        recorderToStop.onstop = null;
        recorderToStop.onerror = null;
        if (recorderToStop.state !== 'inactive') {
          recorderToStop.stop();
        }
      } catch {
        // ignore
      }
    }

    cleanupResources();
    elapsedMs.value = 0;
    rawMimeType.value = '';
    mimeType.value = '';
    lastResult.value = null;
    error.value = null;
    status.value = 'idle';
    settlePendingStop(null);
  }

  /**
   * Limpia estado y último audio en memoria volviendo a `idle`.
   */
  function reset() {
    cancel();
  }

  // Registro seguro de cleanup en componentes Vue (evita warning en node:test)
  if (getCurrentInstance()) {
    onUnmounted(() => {
      cancel();
    });
  }

  return {
    // Estado
    status,
    isSupported,
    isRecording,
    elapsedMs,
    durationSec,
    remainingSec,
    isNearLimit,
    audioLevel,
    rawMimeType,
    mimeType,
    lastResult,
    error,

    // Acciones
    start,
    stop,
    cancel,
    reset,
  };
}
