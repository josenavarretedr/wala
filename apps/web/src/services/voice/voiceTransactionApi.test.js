import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICE_CLIENT_LIMITS,
  VoiceCallableClientError,
  normalizeVoiceAudioMimeType,
  validateVoiceClientRequest,
  normalizeVoiceCallableError,
  createVoiceTransactionApi,
  callProcessVoiceTransaction,
} from './voiceTransactionApi.js';

const SAMPLE_AUDIO_BASE64 = Buffer.from('wala-voice-sample-audio').toString('base64');

test('VOICE_CLIENT_LIMITS exposes frozen backend-matching limits', () => {
  assert.equal(VOICE_CLIENT_LIMITS.maxAudioBytes, 2 * 1024 * 1024);
  assert.equal(VOICE_CLIENT_LIMITS.maxAudioDurationSec, 60);
  assert.equal(VOICE_CLIENT_LIMITS.maxTextLength, 2000);
  assert.equal(Object.isFrozen(VOICE_CLIENT_LIMITS), true);
  assert.equal(Object.isFrozen(VOICE_CLIENT_LIMITS.acceptedMimeTypes), true);
  assert.equal(VOICE_CLIENT_LIMITS.mimeNormalizationMap['audio/mp4'], 'audio/m4a');
});

test('normalizeVoiceAudioMimeType strips codecs and normalizes audio/mp4 to audio/m4a', () => {
  const webm = normalizeVoiceAudioMimeType('audio/webm;codecs=opus');
  assert.equal(webm.valid, true);
  assert.equal(webm.normalizedMimeType, 'audio/webm');

  const mp4 = normalizeVoiceAudioMimeType('audio/mp4; codecs=mp4a.40.2');
  assert.equal(mp4.valid, true);
  assert.equal(mp4.normalizedMimeType, 'audio/m4a');

  const missing = normalizeVoiceAudioMimeType('   ');
  assert.equal(missing.valid, false);
  assert.equal(missing.reason, 'missing_mime_type');

  const unsupported = normalizeVoiceAudioMimeType('audio/flac');
  assert.equal(unsupported.valid, false);
  assert.equal(unsupported.reason, 'unsupported_mime_type');
});

test('validateVoiceClientRequest validates text and audio (flat and nested) payloads', () => {
  const textRes = validateVoiceClientRequest({
    businessId: ' biz-1 ',
    text: '  Vendí 2 panes a 5 soles  ',
  });
  assert.equal(textRes.valid, true);
  assert.equal(textRes.modality, 'text');
  assert.deepEqual(textRes.normalizedPayload, {
    businessId: 'biz-1',
    text: 'Vendí 2 panes a 5 soles',
  });

  const flatAudioRes = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: `data:audio/mp4;base64,${SAMPLE_AUDIO_BASE64}`,
    mimeType: 'audio/mp4',
    durationSec: 4.5,
  });
  assert.equal(flatAudioRes.valid, true);
  assert.equal(flatAudioRes.modality, 'audio');
  assert.equal(flatAudioRes.normalizedPayload.mimeType, 'audio/m4a');
  assert.equal(flatAudioRes.normalizedPayload.audioBase64, SAMPLE_AUDIO_BASE64);
  assert.equal(flatAudioRes.meta.audioBytes, Buffer.from('wala-voice-sample-audio').length);

  const nestedAudioRes = validateVoiceClientRequest({
    businessId: 'biz-1',
    audio: {
      audioBase64: SAMPLE_AUDIO_BASE64,
      mimeType: 'audio/webm;codecs=opus',
      durationSec: 12,
    },
  });
  assert.equal(nestedAudioRes.valid, true);
  assert.equal(nestedAudioRes.normalizedPayload.mimeType, 'audio/webm');
});

test('validateVoiceClientRequest rejects invalid payloads without consuming network', () => {
  const invalidPayload = validateVoiceClientRequest(null);
  assert.equal(invalidPayload.valid, false);
  assert.equal(invalidPayload.error.reason, 'invalid_payload');

  const missingBiz = validateVoiceClientRequest({ text: 'hola' });
  assert.equal(missingBiz.valid, false);
  assert.equal(missingBiz.error.reason, 'missing_business_id');

  const conflict = validateVoiceClientRequest({
    businessId: 'biz-1',
    text: 'hola',
    audioBase64: SAMPLE_AUDIO_BASE64,
    mimeType: 'audio/webm',
    durationSec: 5,
  });
  assert.equal(conflict.valid, false);
  assert.equal(conflict.error.reason, 'conflicting_modalities');

  const missingInput = validateVoiceClientRequest({ businessId: 'biz-1' });
  assert.equal(missingInput.valid, false);
  assert.equal(missingInput.error.reason, 'missing_input');

  const emptyText = validateVoiceClientRequest({ businessId: 'biz-1', text: '   ' });
  assert.equal(emptyText.valid, false);
  assert.equal(emptyText.error.reason, 'empty_text');

  const invalidText = validateVoiceClientRequest({ businessId: 'biz-1', text: 123 });
  assert.equal(invalidText.valid, false);
  assert.equal(invalidText.error.reason, 'invalid_text');

  const tooLongText = validateVoiceClientRequest({
    businessId: 'biz-1',
    text: 'a'.repeat(VOICE_CLIENT_LIMITS.maxTextLength + 1),
  });
  assert.equal(tooLongText.valid, false);
  assert.equal(tooLongText.error.reason, 'text_too_long');

  const badBase64 = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: '!!!not-base64!!!',
    mimeType: 'audio/webm',
    durationSec: 5,
  });
  assert.equal(badBase64.valid, false);
  assert.equal(badBase64.error.reason, 'invalid_base64');

  const nonCanonicalPadding = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: 'AB==', // 'B' (index 1) has non-zero trailing padding bits
    mimeType: 'audio/webm',
    durationSec: 5,
  });
  assert.equal(nonCanonicalPadding.valid, false);
  assert.equal(nonCanonicalPadding.error.reason, 'invalid_base64');

  const oversizedBase64 = Buffer.alloc(VOICE_CLIENT_LIMITS.maxAudioBytes + 1, 1).toString('base64');
  const tooLarge = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: oversizedBase64,
    mimeType: 'audio/webm',
    durationSec: 5,
  });
  assert.equal(tooLarge.valid, false);
  assert.equal(tooLarge.error.reason, 'audio_too_large');

  const badMime = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: SAMPLE_AUDIO_BASE64,
    mimeType: 'video/mp4',
    durationSec: 5,
  });
  assert.equal(badMime.valid, false);
  assert.equal(badMime.error.reason, 'unsupported_mime_type');

  const badDuration = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: SAMPLE_AUDIO_BASE64,
    mimeType: 'audio/webm',
    durationSec: 0,
  });
  assert.equal(badDuration.valid, false);
  assert.equal(badDuration.error.reason, 'invalid_duration');

  const tooLongAudio = validateVoiceClientRequest({
    businessId: 'biz-1',
    audioBase64: SAMPLE_AUDIO_BASE64,
    mimeType: 'audio/webm',
    durationSec: 60.5,
  });
  assert.equal(tooLongAudio.valid, false);
  assert.equal(tooLongAudio.error.reason, 'audio_too_long');
});

test('normalizeVoiceCallableError maps every HttpsError code and details.reason', () => {
  const unauth = normalizeVoiceCallableError({ code: 'functions/unauthenticated' });
  assert.equal(unauth.code, 'unauthenticated');
  assert.equal(unauth.retryable, false);
  assert.match(unauth.userMessage, /sesión expiró/i);

  const denied = normalizeVoiceCallableError({ code: 'permission-denied' });
  assert.equal(denied.retryable, false);
  assert.match(denied.userMessage, /No tienes permiso/i);

  const flagOff = normalizeVoiceCallableError({ code: 'failed-precondition' });
  assert.equal(flagOff.reason, 'feature_disabled');
  assert.equal(flagOff.retryable, false);
  assert.match(flagOff.userMessage, /aún no está activado/i);

  const missingKey = normalizeVoiceCallableError({
    code: 'functions/failed-precondition',
    details: { requestId: 'req-123', quotaRefunded: true },
  });
  assert.equal(missingKey.requestId, 'req-123');
  assert.equal(missingKey.reason, 'provider_unavailable');
  assert.match(missingKey.userMessage, /no está disponible temporalmente/i);

  const quota = normalizeVoiceCallableError({
    code: 'functions/resource-exhausted',
    details: { dayKey: '2026-12-19', dailyLimit: 40, used: 40, quotaRemaining: 0 },
  });
  assert.equal(quota.retryable, false);
  assert.deepEqual(quota.quotaInfo, {
    dayKey: '2026-12-19',
    dailyLimit: 40,
    used: 40,
    quotaRemaining: 0,
  });
  assert.match(quota.userMessage, /40 registros por voz hoy/i);

  const timeout = normalizeVoiceCallableError({ code: 'deadline-exceeded' });
  assert.equal(timeout.retryable, true);
  assert.match(timeout.userMessage, /tardó demasiado/i);

  const unavailable = normalizeVoiceCallableError({ code: 'unavailable' });
  assert.equal(unavailable.retryable, true);
  assert.match(unavailable.userMessage, /no consumió cuota/i);

  const internal = normalizeVoiceCallableError({ code: 'internal' });
  assert.equal(internal.retryable, true);
  assert.match(internal.userMessage, /Ocurrió un problema/i);

  const network = normalizeVoiceCallableError(new TypeError('Failed to fetch'));
  assert.equal(network.reason, 'network_error');
  assert.equal(network.retryable, true);
  assert.match(network.userMessage, /conexión a internet/i);

  // Idempotency
  const again = normalizeVoiceCallableError(quota);
  assert.deepEqual(again, quota);

  // All 14 invalid-argument reasons
  const expectedReasons = [
    ['audio_too_long', false],
    ['audio_too_large', false],
    ['invalid_duration', true],
    ['missing_audio', true],
    ['invalid_base64', true],
    ['invalid_audio_payload', true],
    ['missing_mime_type', false],
    ['unsupported_mime_type', false],
    ['empty_text', false],
    ['invalid_text', false],
    ['missing_input', false],
    ['text_too_long', false],
    ['conflicting_modalities', false],
    ['invalid_payload', false],
  ];

  for (const [reason, expectedRetryable] of expectedReasons) {
    const mapped = normalizeVoiceCallableError({
      code: 'functions/invalid-argument',
      details: { reason, requestId: 'req-arg' },
    });
    assert.equal(mapped.code, 'invalid-argument');
    assert.equal(mapped.reason, reason);
    assert.equal(mapped.retryable, expectedRetryable, `retryable mismatch for ${reason}`);
    assert.equal(mapped.requestId, 'req-arg');
    assert.ok(mapped.userMessage.length > 10);
  }
});

test('createVoiceTransactionApi and callProcessVoiceTransaction handle validation, success, and errors', async () => {
  let calledWith = null;
  const api = createVoiceTransactionApi({
    callable: async (payload) => {
      calledWith = payload;
      return {
        data: {
          requestId: 'req-ok',
          quotaRemaining: 39,
          quotaLimit: 40,
          result: { status: 'ok', operations: [] },
        },
      };
    },
  });

  // Invalid request is blocked before hitting callable
  await assert.rejects(
    () => api.processVoiceTransaction({ businessId: 'biz-1', text: '   ' }),
    (err) => {
      assert.equal(err instanceof VoiceCallableClientError, true);
      assert.equal(err.code, 'client-validation');
      assert.equal(err.reason, 'empty_text');
      return true;
    }
  );
  assert.equal(calledWith, null);

  // Valid request unwraps `{ data }`
  const ok = await api.processVoiceTransaction({
    businessId: 'biz-1',
    text: '  Vendí 1 café  ',
  });
  assert.deepEqual(calledWith, { businessId: 'biz-1', text: 'Vendí 1 café' });
  assert.equal(ok.requestId, 'req-ok');
  assert.equal(ok.quotaRemaining, 39);

  // Direct return (without `{ data }` wrapper) works via helper too
  const direct = await callProcessVoiceTransaction(
    { businessId: 'biz-1', text: 'Pagúe 20 luz' },
    { callable: async () => ({ requestId: 'req-direct', result: { status: 'no_operations' } }) }
  );
  assert.equal(direct.requestId, 'req-direct');

  // Rejected callable normalizes to VoiceCallableClientError
  await assert.rejects(
    () =>
      callProcessVoiceTransaction(
        { businessId: 'biz-1', text: 'Vendí 1 pan' },
        {
          callable: async () => {
            const err = new Error('Quota hit');
            err.code = 'functions/resource-exhausted';
            err.details = { dayKey: '2026-12-19', dailyLimit: 25, used: 25, quotaRemaining: 0 };
            throw err;
          },
        }
      ),
    (err) => {
      assert.equal(err instanceof VoiceCallableClientError, true);
      assert.equal(err.code, 'resource-exhausted');
      assert.equal(err.retryable, false);
      assert.equal(err.quotaInfo.dailyLimit, 25);
      return true;
    }
  );
});
