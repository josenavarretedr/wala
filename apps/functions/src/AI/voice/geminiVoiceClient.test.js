/* eslint-disable */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  PLAN_LIMITS,
  AI_CONFIG,
  VOICE_LIMITS,
  CONFIDENCE_THRESHOLDS,
  CACHE_TTL_MS,
} = require('../../Helpers/aiConfig');
const {
  VOICE_MODEL_DEFAULTS,
  VOICE_PRICING_USD_PER_1M,
  VOICE_SYSTEM_PROMPT,
} = require('./voiceSystemPrompt');
const { VOICE_RESPONSE_JSON_SCHEMA } = require('./voiceSchema');
const {
  VoiceInputValidationError,
  GeminiVoiceProviderError,
  normalizeAudioMimeType,
  validateAndNormalizeVoiceInput,
  sanitizeProviderErrorMessage,
  classifyGeminiError,
  extractInteractionOutputText,
  createGeminiVoiceClient,
} = require('./geminiVoiceClient');

function makeValidVoiceJson(overrides = {}) {
  return JSON.stringify({
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'Vendi dos empanadas en efectivo',
    overallConfidence: 0.92,
    operations: [
      {
        operationIndex: 0,
        type: 'income',
        sourceFragment: 'Vendi dos empanadas en efectivo',
        confidence: 0.92,
        income: {
          items: [
            {
              rawName: 'empanadas',
              matchConfidence: 0.95,
              isNewProduct: false,
              matchedProductId: 'p1',
              matchedProductName: 'Empanada de carne',
              quantity: 2,
              unitPrice: 5,
            },
          ],
          salesChannel: 'LOCAL',
          payment: {
            method: 'cash',
            paymentType: 'complete',
          },
        },
      },
    ],
    ...overrides,
  });
}

function makeFakeAudioBase64(byteLength = 32) {
  return Buffer.alloc(byteLength, 0x41).toString('base64');
}

function makeTickClock(stepMs = 120) {
  let t = 1000;
  return () => {
    const current = t;
    t += stepMs;
    return current;
  };
}

test('aiConfig preserves existing exports and configures gemini + VOICE_LIMITS', () => {
  assert.ok(PLAN_LIMITS.free && PLAN_LIMITS.premium);
  assert.ok(AI_CONFIG.grok && AI_CONFIG.openai);
  assert.equal(typeof CONFIDENCE_THRESHOLDS.AUTO_CLASSIFY, 'number');
  assert.equal(CACHE_TTL_MS, 30 * 24 * 60 * 60 * 1000);

  assert.equal(AI_CONFIG.gemini.defaultModel, VOICE_MODEL_DEFAULTS.model);
  assert.equal(AI_CONFIG.gemini.store, false);
  assert.equal(AI_CONFIG.gemini.temperature, VOICE_MODEL_DEFAULTS.temperature);
  assert.equal(AI_CONFIG.gemini.pricingPer1MTokens, VOICE_PRICING_USD_PER_1M);
  assert.equal(AI_CONFIG.gemini.fallbackModel, VOICE_MODEL_DEFAULTS.fallbackModel);
  assert.equal(
    AI_CONFIG.gemini.fallbackThinkingLevel,
    VOICE_MODEL_DEFAULTS.fallbackThinkingLevel
  );

  assert.equal(VOICE_LIMITS.maxAudioBytes, 2 * 1024 * 1024);
  assert.equal(VOICE_LIMITS.maxAudioDurationSec, 60);
  assert.equal(VOICE_LIMITS.maxTextLength, 2000);
  assert.equal(VOICE_LIMITS.defaultDailyLimit, 40);
  assert.ok(Object.isFrozen(VOICE_LIMITS));
  assert.ok(Object.isFrozen(VOICE_LIMITS.acceptedMimeTypes));
  assert.equal(VOICE_LIMITS.mimeNormalizationMap['audio/mp4'], 'audio/m4a');
});

test('normalizeAudioMimeType maps audio/mp4 -> audio/m4a and strips ;codecs=opus', () => {
  const mp4 = normalizeAudioMimeType('audio/mp4');
  assert.deepEqual(mp4, {
    rawMimeType: 'audio/mp4',
    baseMimeType: 'audio/mp4',
    normalizedMimeType: 'audio/m4a',
  });

  const webm = normalizeAudioMimeType('  AUDIO/WebM;codecs=opus  ');
  assert.deepEqual(webm, {
    rawMimeType: '  AUDIO/WebM;codecs=opus  ',
    baseMimeType: 'audio/webm',
    normalizedMimeType: 'audio/webm',
  });

  assert.throws(
    () => normalizeAudioMimeType('audio/flac'),
    (err) =>
      err instanceof VoiceInputValidationError &&
      err.code === 'invalid-argument' &&
      err.reason === 'unsupported_mime_type'
  );

  assert.throws(
    () => normalizeAudioMimeType('   '),
    (err) =>
      err instanceof VoiceInputValidationError &&
      err.code === 'invalid-argument'
  );
});

test('validateAndNormalizeVoiceInput handles valid text and strips data URL prefix for audio', () => {
  const textRes = validateAndNormalizeVoiceInput({
    text: '  Vendi 3 panes en efectivo  ',
  });
  assert.deepEqual(textRes, {
    modality: 'text',
    text: 'Vendi 3 panes en efectivo',
    textLength: 'Vendi 3 panes en efectivo'.length,
    audioBase64: null,
    audioBytes: null,
    mimeType: null,
    rawMimeType: null,
    durationSec: null,
  });

  const b64 = makeFakeAudioBase64(24);
  const audioRes = validateAndNormalizeVoiceInput({
    audioBase64: `data:audio/webm;codecs=opus;base64,${b64}`,
    mimeType: 'audio/mp4;codecs=mp4a.40.2',
    durationSec: 12.5,
  });
  assert.deepEqual(audioRes, {
    modality: 'audio',
    text: null,
    textLength: 0,
    audioBase64: b64,
    audioBytes: 24,
    mimeType: 'audio/m4a',
    rawMimeType: 'audio/mp4;codecs=mp4a.40.2',
    durationSec: 12.5,
  });

  // Also accepts nested { audio: { ... } }
  const nestedRes = validateAndNormalizeVoiceInput({
    audio: {
      audioBase64: b64,
      mimeType: 'audio/ogg;codecs=opus',
      durationSec: 4,
    },
  });
  assert.equal(nestedRes.modality, 'audio');
  assert.equal(nestedRes.mimeType, 'audio/ogg');
  assert.equal(nestedRes.audioBytes, 24);
});

test('validateAndNormalizeVoiceInput rejects invalid inputs', () => {
  const validB64 = makeFakeAudioBase64(16);

  // Both modalities (flat and nested)
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        text: 'hola',
        audioBase64: validB64,
        mimeType: 'audio/webm',
        durationSec: 2,
      }),
    VoiceInputValidationError
  );
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        text: 'hola',
        audio: { audioBase64: validB64, mimeType: 'audio/webm', durationSec: 2 },
      }),
    VoiceInputValidationError
  );

  // Neither modality
  assert.throws(() => validateAndNormalizeVoiceInput({}), VoiceInputValidationError);
  assert.throws(
    () => validateAndNormalizeVoiceInput({ text: null, audioBase64: null }),
    VoiceInputValidationError
  );

  // Empty / too long text
  assert.throws(
    () => validateAndNormalizeVoiceInput({ text: '   ' }),
    VoiceInputValidationError
  );
  assert.throws(
    () => validateAndNormalizeVoiceInput({ text: 'a'.repeat(2001) }),
    VoiceInputValidationError
  );

  // Audio > 2MB
  const tooLargeB64 = makeFakeAudioBase64(2 * 1024 * 1024 + 1);
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        audioBase64: tooLargeB64,
        mimeType: 'audio/webm',
        durationSec: 10,
      }),
    (err) => err instanceof VoiceInputValidationError && err.reason === 'audio_too_large'
  );

  // Duration > 60s, <= 0, non-finite
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        audioBase64: validB64,
        mimeType: 'audio/webm',
        durationSec: 60.1,
      }),
    (err) => err instanceof VoiceInputValidationError && err.reason === 'audio_too_long'
  );
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        audioBase64: validB64,
        mimeType: 'audio/webm',
        durationSec: 0,
      }),
    VoiceInputValidationError
  );
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        audioBase64: validB64,
        mimeType: 'audio/webm',
        durationSec: Number.NaN,
      }),
    VoiceInputValidationError
  );

  // Invalid mimeType
  assert.throws(
    () =>
      validateAndNormalizeVoiceInput({
        audioBase64: validB64,
        mimeType: 'video/mp4',
        durationSec: 5,
      }),
    VoiceInputValidationError
  );

  // Invalid base64
  for (const bad of ['not-base64!!!', 'abc', '====', 'A===']) {
    assert.throws(
      () =>
        validateAndNormalizeVoiceInput({
          audioBase64: bad,
          mimeType: 'audio/webm',
          durationSec: 5,
        }),
      (err) => err instanceof VoiceInputValidationError && err.reason === 'invalid_base64'
    );
  }
});

test('sanitizeProviderErrorMessage redacts API key, AIza patterns, query key, and header', () => {
  const fakeSecret = 'TEST_FAKE_API_KEY_987654';
  const raw =
    `Failed calling https://gen.example/v1?key=${fakeSecret}&x=1 ` +
    `with AIzaSyFakeKeyToken1234567890 and x-goog-api-key: ${fakeSecret} ` +
    `raw=${fakeSecret}`;
  const sanitized = sanitizeProviderErrorMessage(raw, fakeSecret);

  assert.equal(sanitized.includes(fakeSecret), false);
  assert.equal(sanitized.includes('AIzaSyFakeKeyToken1234567890'), false);
  assert.ok(sanitized.includes('[REDACTED]'));
  assert.ok(sanitized.includes('[REDACTED_KEY]'));
});

test('classifyGeminiError distinguishes auth, timeout, transient 5xx/429/network, and other', () => {
  const auth = classifyGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.deepEqual(auth, {
    isRecoverableProviderError: false,
    isTimeout: false,
    isAuthError: true,
    shouldRefundQuota: false,
    httpsErrorCode: 'failed-precondition',
  });

  for (const err of [
    { code: 'ETIMEDOUT', message: 'connect fail' },
    { code: 'DEADLINE_EXCEEDED', message: 'rpc' },
    { status: 504, message: 'Gateway' },
    { status: 408, message: 'Req' },
    new Error('Request timed out after 30s'),
  ]) {
    const res = classifyGeminiError(err);
    assert.deepEqual(res, {
      isRecoverableProviderError: true,
      isTimeout: true,
      isAuthError: false,
      shouldRefundQuota: true,
      httpsErrorCode: 'deadline-exceeded',
    });
  }

  for (const err of [
    { status: 503, message: 'overloaded' },
    { status: 500, message: 'server error' },
    { status: 429, message: 'RESOURCE_EXHAUSTED' },
    { code: 'ECONNRESET', message: 'socket' },
    new Error('fetch failed'),
    new Error('socket hang up'),
  ]) {
    const res = classifyGeminiError(err);
    assert.deepEqual(res, {
      isRecoverableProviderError: true,
      isTimeout: false,
      isAuthError: false,
      shouldRefundQuota: true,
      httpsErrorCode: 'unavailable',
    });
  }

  const other = classifyGeminiError({ status: 400, message: 'Malformed request' });
  assert.deepEqual(other, {
    isRecoverableProviderError: false,
    isTimeout: false,
    isAuthError: false,
    shouldRefundQuota: false,
    httpsErrorCode: 'internal',
  });
});

test('extractInteractionOutputText supports output_text, outputs, and steps fallback', () => {
  assert.equal(
    extractInteractionOutputText({ output_text: '{"ok":true}' }),
    '{"ok":true}'
  );

  assert.equal(
    extractInteractionOutputText({
      output_text: '   ',
      outputs: [{ type: 'text', text: '{"from":"outputs"}' }],
    }),
    '{"from":"outputs"}'
  );

  assert.equal(
    extractInteractionOutputText({
      steps: [
        { type: 'thought', text: 'internal' },
        { type: 'model_output', content: [{ type: 'text', text: '{"from":"steps"}' }] },
      ],
    }),
    '{"from":"steps"}'
  );

  assert.equal(extractInteractionOutputText(null), null);
  assert.equal(extractInteractionOutputText({}), null);
});

test('processVoice enforces store:false, omits audioBase64 from result, and calculates cost', async () => {
  const calls = [];
  const audioB64 = makeFakeAudioBase64(64);
  const sdkClient = {
    interactions: {
      create: async (params) => {
        calls.push(params);
        return {
          output_text: makeValidVoiceJson(),
          usage: {
            total_input_tokens: 1000,
            total_cached_tokens: 200,
            total_output_tokens: 400,
            total_thought_tokens: 0,
            total_tokens: 1400,
          },
        };
      },
    },
  };

  const client = createGeminiVoiceClient({
    apiKey: 'TEST_KEY_FOR_UNIT_12345',
    sdkClient,
    nowFn: makeTickClock(150),
  });

  const res = await client.processVoice({
    input: {
      audioBase64: `data:audio/mp4;codecs=mp4a.40.2;base64,${audioB64}`,
      mimeType: 'audio/mp4;codecs=mp4a.40.2',
      durationSec: 8,
    },
    contextText: '{"biz":{"name":"Panaderia Sol"}}',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].store, false);
  assert.equal(calls[0].model, 'gemini-3.1-flash-lite');
  assert.equal(calls[0].system_instruction, VOICE_SYSTEM_PROMPT);
  assert.equal(calls[0].response_format.schema, VOICE_RESPONSE_JSON_SCHEMA);
  assert.equal(calls[0].input[1].type, 'audio');
  assert.equal(calls[0].input[1].mime_type, 'audio/m4a');
  assert.equal(calls[0].input[1].data, audioB64);

  assert.equal(res.escalated, false);
  assert.equal(res.modelId, 'gemini-3.1-flash-lite');
  assert.equal(res.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(res.finalModel, 'gemini-3.1-flash-lite');
  assert.equal(res.thinkingLevel, 'minimal');
  assert.equal(res.latencyMs, 150);
  assert.equal(Object.prototype.hasOwnProperty.call(res.normalizedInput, 'audioBase64'), false);
  assert.equal(res.normalizedInput.mimeType, 'audio/m4a');
  assert.equal(res.normalizedInput.audioBytes, 64);

  // gemini-3.1-flash-lite: nonCached=800 @ 0.25/1M, cached=200 @ 0.025/1M, out=400 @ 1.50/1M
  const expectedCost =
    (800 / 1e6) * 0.25 + (200 / 1e6) * 0.025 + (400 / 1e6) * 1.50;
  assert.ok(Math.abs(res.estimatedCostUsd - expectedCost) < 1e-12);
});

test('processVoice escalates on low confidence, primary provider error, and invalid schema', async () => {
  // 1. Low confidence
  {
    const models = [];
    const sdkClient = {
      interactions: {
        create: async (params) => {
          models.push(params.model);
          if (models.length === 1) {
            return {
              output_text: makeValidVoiceJson({ overallConfidence: 0.4 }),
              usage: { total_input_tokens: 1000, total_output_tokens: 200, total_tokens: 1200 },
            };
          }
          return {
            output_text: makeValidVoiceJson({ overallConfidence: 0.94 }),
            usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300 },
          };
        },
      },
    };
    const client = createGeminiVoiceClient({ apiKey: 'TEST_KEY_123456', sdkClient, nowFn: makeTickClock(100) });
    const res = await client.processVoice({ input: { text: 'vendi empanadas' } });

    assert.deepEqual(models, ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']);
    assert.equal(res.escalated, true);
    assert.ok(res.escalationReasons.includes('low_overall_confidence'));
    assert.equal(res.finalModel, 'gemini-4-hydrogen');
    assert.equal(res.thinkingLevel, 'low');
    assert.equal(res.attempts.length, 2);
    assert.equal(res.latencyMs, 200);
    const expectedPrimary = (1000 / 1e6) * 0.25 + (200 / 1e6) * 1.50;
    const expectedFallback = (1000 / 1e6) * 1.50 + (300 / 1e6) * 7.50;
    assert.ok(Math.abs(res.estimatedCostUsd - (expectedPrimary + expectedFallback)) < 1e-12);
  }

  // 2. Primary provider error (503) -> fallback succeeds, attempt error sanitized
  {
    const fakeKey = 'TEST_KEY_PROVIDER_ERR_999';
    let callCount = 0;
    const sdkClient = {
      interactions: {
        create: async () => {
          callCount += 1;
          if (callCount === 1) {
            const err = new Error(`503 unavailable for key=${fakeKey}`);
            err.status = 503;
            throw err;
          }
          return {
            output_text: makeValidVoiceJson(),
            usage: { total_input_tokens: 500, total_output_tokens: 100, total_tokens: 600 },
          };
        },
      },
    };
    const client = createGeminiVoiceClient({ apiKey: fakeKey, sdkClient, nowFn: makeTickClock(50) });
    const res = await client.processVoice({ input: { text: 'vendi pan' } });

    assert.equal(callCount, 2);
    assert.equal(res.escalated, true);
    assert.ok(res.escalationReasons.includes('primary_error'));
    assert.equal(res.attempts[0].error.message.includes(fakeKey), false);
    assert.equal(res.finalModel, 'gemini-4-hydrogen');
  }

  // 3. Schema invalid on primary -> fallback succeeds
  {
    let callCount = 0;
    const sdkClient = {
      interactions: {
        create: async () => {
          callCount += 1;
          if (callCount === 1) {
            return { output_text: '{not json' };
          }
          return { output_text: makeValidVoiceJson() };
        },
      },
    };
    const client = createGeminiVoiceClient({ apiKey: 'TEST_KEY_123456', sdkClient, nowFn: makeTickClock(50) });
    const res = await client.processVoice({ input: { text: 'vendi cafe' } });

    assert.equal(callCount, 2);
    assert.equal(res.escalated, true);
    assert.ok(res.escalationReasons.includes('schema_invalid'));
    assert.equal(res.validation.valid, true);
  }
});

test('processVoice does not escalate on auth error and throws sanitized GeminiVoiceProviderError', async () => {
  const fakeKey = 'TEST_AUTH_SECRET_VALUE_42';
  let callCount = 0;
  const sdkClient = {
    interactions: {
      create: async () => {
        callCount += 1;
        const err = new Error(
          `Request failed with ?key=${fakeKey} and x-goog-api-key: ${fakeKey}`
        );
        err.status = 401;
        throw err;
      },
    },
  };

  const client = createGeminiVoiceClient({
    apiKey: fakeKey,
    sdkClient,
    nowFn: makeTickClock(80),
  });

  await assert.rejects(
    () => client.processVoice({ input: { text: 'vendi agua' } }),
    (err) => {
      assert.ok(err instanceof GeminiVoiceProviderError);
      assert.equal(err.escalated, false);
      assert.equal(err.classification.isAuthError, true);
      assert.equal(err.classification.isRecoverableProviderError, false);
      assert.equal(err.classification.shouldRefundQuota, false);
      assert.equal(err.classification.httpsErrorCode, 'failed-precondition');
      assert.equal(err.message.includes(fakeKey), false);
      return true;
    }
  );
  assert.equal(callCount, 1);
});

test('processVoice throws GeminiVoiceProviderError when both primary and fallback fail', async () => {
  const fakeKey = 'TEST_DOUBLE_FAIL_KEY_777';
  const audioB64 = makeFakeAudioBase64(32);
  let callCount = 0;
  const sdkClient = {
    interactions: {
      create: async () => {
        callCount += 1;
        const err = new Error(`DEADLINE_EXCEEDED key=${fakeKey} payload=${audioB64}`);
        err.code = 'DEADLINE_EXCEEDED';
        throw err;
      },
    },
  };

  const client = createGeminiVoiceClient({
    apiKey: fakeKey,
    sdkClient,
    nowFn: makeTickClock(250),
  });

  await assert.rejects(
    () =>
      client.processVoice({
        input: {
          audioBase64: audioB64,
          mimeType: 'audio/webm',
          durationSec: 5,
        },
      }),
    (err) => {
      assert.ok(err instanceof GeminiVoiceProviderError);
      assert.equal(err.escalated, true);
      assert.equal(err.classification.isTimeout, true);
      assert.equal(err.classification.isRecoverableProviderError, true);
      assert.equal(err.classification.shouldRefundQuota, true);
      assert.equal(err.classification.httpsErrorCode, 'deadline-exceeded');
      assert.equal(err.message.includes(fakeKey), false);
      assert.equal(err.message.includes(audioB64), false);
      assert.equal(err.attempts.length, 2);
      assert.equal(err.latencyMs, 500);
      return true;
    }
  );
  assert.equal(callCount, 2);
});
