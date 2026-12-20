/* eslint-disable */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_VOICE_FALLBACK_CONFIG,
  normalizeUsage,
  estimateModelCostUsd,
  shouldEscalateToFallback,
  executeWithVoiceFallback,
} = require('./voiceFallbackPolicy');

function makeTransferOp(overrides = {}) {
  return {
    operationIndex: 0,
    type: 'transfer',
    sourceFragment: 'Deposité 100 soles de caja al banco',
    confidence: 0.95,
    notes: null,
    ambiguities: [],
    income: null,
    expense: null,
    transfer: {
      fromAccount: 'cash',
      toAccount: 'bank',
      amount: 100,
    },
    ...overrides,
  };
}

function makePayload(overrides = {}) {
  return {
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'Deposité 100 soles de caja al banco',
    overallConfidence: 0.95,
    operations: [makeTransferOp()],
    unsupportedOperations: [],
    globalAmbiguities: [],
    ...overrides,
  };
}

function makeValidResult(overrides = {}) {
  return {
    valid: true,
    errors: [],
    value: makePayload(overrides),
  };
}

test('DEFAULT_VOICE_FALLBACK_CONFIG is frozen with expected defaults', () => {
  assert.equal(Object.isFrozen(DEFAULT_VOICE_FALLBACK_CONFIG), true);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.primaryThinkingLevel, 'minimal');
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackModel, 'gemini-4-hydrogen');
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackThinkingLevel, 'low');
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.minConfidenceThreshold, 0.65);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackOnSchemaError, true);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackOnProviderError, true);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackOnContradictoryStatus, true);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.fallbackOnLongAudioSec, 35);
  assert.equal(DEFAULT_VOICE_FALLBACK_CONFIG.longAudioConfidenceThreshold, 0.8);
});

test('normalizeUsage handles snake_case, camelCase, and nullish values', () => {
  assert.deepEqual(normalizeUsage(null), {
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
  });

  assert.deepEqual(
    normalizeUsage({
      total_input_tokens: 2000,
      total_cached_tokens: 500,
      total_output_tokens: 400,
      total_thought_tokens: 150,
      total_tokens: 2400,
    }),
    {
      inputTokens: 2000,
      cachedTokens: 500,
      outputTokens: 400,
      thinkingTokens: 150,
      totalTokens: 2400,
    }
  );

  assert.deepEqual(
    normalizeUsage({
      inputTokens: 1200,
      cachedTokens: -5,
      outputTokens: 300,
      thinkingTokens: 80,
      totalTokens: 1580,
    }),
    {
      inputTokens: 1200,
      cachedTokens: 0,
      outputTokens: 300,
      thinkingTokens: 80,
      totalTokens: 1580,
    }
  );
});

test('estimateModelCostUsd handles cached discount, thinking double-count guard, and unknown model', () => {
  // Unknown model -> 0
  assert.equal(
    estimateModelCostUsd({
      model: 'unknown-model',
      usage: { inputTokens: 1000, outputTokens: 500 },
    }),
    0
  );

  // gemini-4-hydrogen: input=1.50, inputCached=0.075, output=7.50
  // When totalTokens === inputTokens + outputTokens, outputTokens already includes thinkingTokens
  const costNoDoubleCount = estimateModelCostUsd({
    model: 'gemini-4-hydrogen',
    usage: {
      inputTokens: 10000,
      cachedTokens: 4000,
      outputTokens: 1000,
      thinkingTokens: 300,
      totalTokens: 11000,
    },
  });
  const expectedNoDoubleCount =
    (6000 / 1e6) * 1.5 + (4000 / 1e6) * 0.075 + (1000 / 1e6) * 7.5;
  assert.ok(Math.abs(costNoDoubleCount - expectedNoDoubleCount) < 1e-12);

  // When totalTokens !== inputTokens + outputTokens, bill outputTokens + thinkingTokens
  const costAdditive = estimateModelCostUsd({
    model: 'gemini-4-hydrogen',
    usage: {
      inputTokens: 10000,
      cachedTokens: 0,
      outputTokens: 1000,
      thinkingTokens: 300,
      totalTokens: 11300,
    },
  });
  const expectedAdditive = (10000 / 1e6) * 1.5 + (1300 / 1e6) * 7.5;
  assert.ok(Math.abs(costAdditive - expectedAdditive) < 1e-12);

  // gemini-3.5-flash-lite: input=0.30, inputCached=0.03, output=2.50
  const flashLiteCost = estimateModelCostUsd({
    model: 'gemini-3.5-flash-lite',
    usage: {
      inputTokens: 2000,
      cachedTokens: 1000,
      outputTokens: 400,
      thinkingTokens: 0,
      totalTokens: 2400,
    },
  });
  const expectedFlashLite =
    (1000 / 1e6) * 0.3 + (1000 / 1e6) * 0.03 + (400 / 1e6) * 2.5;
  assert.ok(Math.abs(flashLiteCost - expectedFlashLite) < 1e-12);
});

test('shouldEscalateToFallback triggers on provider error (non-auth) and schema error', () => {
  const err503 = Object.assign(new Error('Service Unavailable'), { status: 503 });
  assert.deepEqual(
    shouldEscalateToFallback({ validationResult: null, primaryError: err503 }),
    { shouldEscalate: true, reasons: ['primary_error'] }
  );

  // Auth errors (401/403) must NOT escalate
  const err401 = Object.assign(new Error('Unauthorized'), { status: 401 });
  assert.deepEqual(
    shouldEscalateToFallback({ validationResult: null, primaryError: err401 }),
    { shouldEscalate: false, reasons: [] }
  );

  const err403 = Object.assign(new Error('PERMISSION_DENIED'), { status: 403 });
  assert.deepEqual(
    shouldEscalateToFallback({ validationResult: null, primaryError: err403 }),
    { shouldEscalate: false, reasons: [] }
  );

  // Respect fallbackOnProviderError: false without falsely triggering schema_invalid
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: null,
      primaryError: err503,
      config: { fallbackOnProviderError: false },
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Schema invalid
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: { valid: false, errors: ['bad'], value: null },
    }),
    { shouldEscalate: true, reasons: ['schema_invalid'] }
  );

  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: null,
      config: { fallbackOnSchemaError: false },
    }),
    { shouldEscalate: false, reasons: [] }
  );
});

test('shouldEscalateToFallback triggers on low confidence and contradictory status', () => {
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ overallConfidence: 0.64 }),
    }),
    { shouldEscalate: true, reasons: ['low_overall_confidence'] }
  );

  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        overallConfidence: 0.9,
        operations: [makeTransferOp({ confidence: 0.5 })],
      }),
    }),
    { shouldEscalate: true, reasons: ['low_operation_confidence'] }
  );

  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'needs_clarification',
        overallConfidence: 0.9,
        globalAmbiguities: [],
        operations: [makeTransferOp({ ambiguities: [] })],
      }),
    }),
    { shouldEscalate: true, reasons: ['clarification_without_ambiguities'] }
  );

  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'ok',
        overallConfidence: 0.9,
        operations: [],
        unsupportedOperations: [],
      }),
    }),
    { shouldEscalate: true, reasons: ['ok_without_operations'] }
  );

  // Disabled contradictory status check
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'ok',
        overallConfidence: 0.9,
        operations: [],
        unsupportedOperations: [],
      }),
      config: { fallbackOnContradictoryStatus: false },
    }),
    { shouldEscalate: false, reasons: [] }
  );
});

test('shouldEscalateToFallback triggers long_complex_audio only for long complex audio', () => {
  const twoOps = [makeTransferOp({ operationIndex: 0 }), makeTransferOp({ operationIndex: 1 })];

  // Long audio with >= 2 ops
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ operations: twoOps }),
      modality: 'audio',
      audioDurationSec: 40,
    }),
    { shouldEscalate: true, reasons: ['long_complex_audio'] }
  );

  // Long audio with ambiguity
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        globalAmbiguities: [
          {
            field: 'payment',
            code: 'MISSING_PAYMENT_METHOD',
            message: 'Falta método de pago',
            suggestedOptions: ['cash', 'bank'],
          },
        ],
      }),
      modality: 'audio',
      audioDurationSec: 36,
    }),
    { shouldEscalate: true, reasons: ['long_complex_audio'] }
  );

  // Long audio with confidence below longAudioConfidenceThreshold (0.8)
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ overallConfidence: 0.79 }),
      modality: 'audio',
      audioDurationSec: 50,
    }),
    { shouldEscalate: true, reasons: ['long_complex_audio'] }
  );

  // Long audio with 1 op, 0 ambiguities, high confidence (0.95) -> NO escalation
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ overallConfidence: 0.95 }),
      modality: 'audio',
      audioDurationSec: 50,
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Short audio with 2 ops -> NO escalation
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ operations: twoOps }),
      modality: 'audio',
      audioDurationSec: 35,
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Text modality with audioDurationSec > 35 -> NO escalation
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({ operations: twoOps }),
      modality: 'text',
      audioDurationSec: 60,
    }),
    { shouldEscalate: false, reasons: [] }
  );
});

test('shouldEscalateToFallback does NOT escalate clean ok, clarification-with-ambiguities, no_operations, or inaudible', () => {
  // Clean ok
  assert.deepEqual(
    shouldEscalateToFallback({ validationResult: makeValidResult() }),
    { shouldEscalate: false, reasons: [] }
  );

  // High-confidence ok with only unsupportedOperations
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'ok',
        operations: [],
        unsupportedOperations: [
          {
            operationIndex: 0,
            reason: 'materials_purchase_manual_only',
            sourceFragment: 'Compré harina',
            summary: 'Compra de harina',
            prefillHint: null,
          },
        ],
      }),
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Clean needs_clarification WITH op ambiguity
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'needs_clarification',
        overallConfidence: 0.9,
        operations: [
          makeTransferOp({
            ambiguities: [
              {
                field: 'transfer',
                code: 'AMBIGUOUS_TRANSFER_DIRECTION',
                message: 'Dirección poco clara',
                suggestedOptions: ['cash->bank', 'bank->cash'],
              },
            ],
          }),
        ],
      }),
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Clean no_operations
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'no_operations',
        overallConfidence: 0.92,
        operations: [],
        unsupportedOperations: [],
      }),
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Inaudible with low overallConfidence
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: makeValidResult({
        status: 'inaudible',
        transcript: '',
        overallConfidence: 0.1,
        operations: [],
      }),
    }),
    { shouldEscalate: false, reasons: [] }
  );

  // Defensive: raw unnormalized object with omitted optional arrays
  assert.deepEqual(
    shouldEscalateToFallback({
      validationResult: {
        valid: true,
        errors: [],
        value: {
          schemaVersion: '1.0',
          status: 'no_operations',
          transcript: 'Hola',
          overallConfidence: 0.95,
        },
      },
    }),
    { shouldEscalate: false, reasons: [] }
  );
});

test('executeWithVoiceFallback returns primary without escalating when clean', async () => {
  const calls = [];
  const primaryPayload = makePayload();
  const res = await executeWithVoiceFallback({
    invokeModel: async (req) => {
      calls.push(req);
      return {
        rawText: JSON.stringify(primaryPayload),
        latencyMs: 1200,
        usage: {
          total_input_tokens: 2000,
          total_cached_tokens: 0,
          total_output_tokens: 400,
          total_thought_tokens: 0,
          total_tokens: 2400,
        },
      };
    },
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  });

  assert.equal(calls.length, 1);
  assert.equal(res.escalated, false);
  assert.deepEqual(res.escalationReasons, []);
  assert.equal(res.model, 'gemini-3.5-flash-lite');
  assert.equal(res.thinkingLevel, 'minimal');
  assert.equal(res.attempts.length, 1);
  assert.equal(res.totalLatencyMs, 1200);
  assert.equal(res.validation.valid, true);
  assert.equal(res.error, null);
  assert.deepEqual(res.combinedUsage, {
    inputTokens: 2000,
    cachedTokens: 0,
    outputTokens: 400,
    thinkingTokens: 0,
    totalTokens: 2400,
  });

  const expectedCost = (2000 / 1e6) * 0.3 + (400 / 1e6) * 2.5;
  assert.ok(Math.abs(res.totalEstimatedCostUsd - expectedCost) < 1e-12);
});

test('executeWithVoiceFallback escalates and combines latency, usage, and per-model cost', async () => {
  const calls = [];
  const lowConfPrimary = makePayload({ overallConfidence: 0.4 });
  const highConfFallback = makePayload({ overallConfidence: 0.98 });

  const res = await executeWithVoiceFallback({
    invokeModel: async (req) => {
      calls.push(req.model);
      if (req.model === 'gemini-3.5-flash-lite') {
        return {
          rawText: JSON.stringify(lowConfPrimary),
          latencyMs: 1500,
          usage: {
            total_input_tokens: 2000,
            total_cached_tokens: 0,
            total_output_tokens: 300,
            total_thought_tokens: 0,
            total_tokens: 2300,
          },
        };
      }
      return {
        rawText: JSON.stringify(highConfFallback),
        latencyMs: 3200,
        usage: {
          total_input_tokens: 5000,
          total_cached_tokens: 1000,
          total_output_tokens: 500,
          total_thought_tokens: 200,
          total_tokens: 5500,
        },
      };
    },
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  });

  assert.deepEqual(calls, ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.equal(res.escalated, true);
  assert.deepEqual(res.escalationReasons, ['low_overall_confidence']);
  assert.equal(res.model, 'gemini-4-hydrogen');
  assert.equal(res.thinkingLevel, 'low');
  assert.equal(res.attempts.length, 2);
  assert.equal(res.totalLatencyMs, 4700);
  assert.equal(res.error, null);
  assert.equal(res.validation.value.overallConfidence, 0.98);
  assert.deepEqual(res.combinedUsage, {
    inputTokens: 7000,
    cachedTokens: 1000,
    outputTokens: 800,
    thinkingTokens: 200,
    totalTokens: 7800,
  });

  const primaryCost = (2000 / 1e6) * 0.3 + (300 / 1e6) * 2.5;
  const fallbackCost = (4000 / 1e6) * 1.5 + (1000 / 1e6) * 0.075 + (500 / 1e6) * 7.5;
  assert.ok(Math.abs(res.totalEstimatedCostUsd - (primaryCost + fallbackCost)) < 1e-12);
});

test('executeWithVoiceFallback does not escalate when fallbackRequest is missing', async () => {
  const res = await executeWithVoiceFallback({
    invokeModel: async () => ({
      rawText: JSON.stringify(makePayload({ overallConfidence: 0.3 })),
      latencyMs: 900,
      usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 },
    }),
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: null,
  });

  assert.equal(res.escalated, false);
  assert.deepEqual(res.escalationReasons, []);
  assert.equal(res.attempts.length, 1);
  assert.equal(res.model, 'gemini-3.5-flash-lite');
});

test('executeWithVoiceFallback rethrows auth errors immediately on primary and fallback', async () => {
  const err401 = Object.assign(new Error('Invalid API key'), { status: 401 });
  let fallbackCalled = false;

  await assert.rejects(
    executeWithVoiceFallback({
      invokeModel: async (req) => {
        if (req.model === 'gemini-4-hydrogen') fallbackCalled = true;
        throw err401;
      },
      primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
    }),
    (err) => err === err401
  );
  assert.equal(fallbackCalled, false);

  const err403 = Object.assign(new Error('Forbidden'), { status: 403 });
  await assert.rejects(
    executeWithVoiceFallback({
      invokeModel: async (req) => {
        if (req.model === 'gemini-3.5-flash-lite') {
          return { rawText: '{bad json', latencyMs: 500, usage: null };
        }
        throw err403;
      },
      primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
    }),
    (err) => err === err403
  );
});

test('executeWithVoiceFallback keeps valid primary when fallback fails, and surfaces fallback error when primary was invalid', async () => {
  const fallbackErr = Object.assign(new Error('Upstream timeout'), { status: 504 });

  // Case A: primary is schema-valid (just low confidence), fallback errors -> keep primary
  const resKeepPrimary = await executeWithVoiceFallback({
    invokeModel: async (req) => {
      if (req.model === 'gemini-3.5-flash-lite') {
        return {
          rawText: JSON.stringify(makePayload({ overallConfidence: 0.5 })),
          latencyMs: 1000,
          usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 },
        };
      }
      fallbackErr.latencyMs = 2000;
      throw fallbackErr;
    },
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  });

  assert.equal(resKeepPrimary.escalated, true);
  assert.equal(resKeepPrimary.model, 'gemini-3.5-flash-lite');
  assert.equal(resKeepPrimary.validation.valid, true);
  assert.equal(resKeepPrimary.error, null);
  assert.equal(resKeepPrimary.totalLatencyMs, 3000);
  assert.equal(resKeepPrimary.attempts.length, 2);

  // Case B: primary errored (503), fallback succeeds -> recover cleanly
  const err503 = Object.assign(new Error('Unavailable'), { status: 503 });
  const resRecovered = await executeWithVoiceFallback({
    invokeModel: async (req) => {
      if (req.model === 'gemini-3.5-flash-lite') {
        throw err503;
      }
      return {
        rawText: JSON.stringify(makePayload()),
        latencyMs: 2500,
        usage: { inputTokens: 4000, outputTokens: 400, totalTokens: 4400 },
      };
    },
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  });

  assert.equal(resRecovered.escalated, true);
  assert.deepEqual(resRecovered.escalationReasons, ['primary_error']);
  assert.equal(resRecovered.model, 'gemini-4-hydrogen');
  assert.equal(resRecovered.validation.valid, true);
  assert.equal(resRecovered.error, null);

  // Case C: primary invalid JSON, fallback errors -> return fallback error
  const resBothFailed = await executeWithVoiceFallback({
    invokeModel: async (req) => {
      if (req.model === 'gemini-3.5-flash-lite') {
        return { rawText: 'not json', latencyMs: 700, usage: null };
      }
      throw new Error('Fallback down');
    },
    primaryRequest: { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    fallbackRequest: { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  });

  assert.equal(resBothFailed.escalated, true);
  assert.equal(resBothFailed.model, 'gemini-4-hydrogen');
  assert.equal(resBothFailed.validation, null);
  assert.equal(resBothFailed.error.message, 'Fallback down');
});

test('executeWithVoiceFallback throws TypeError when invokeModel is not a function', async () => {
  await assert.rejects(
    executeWithVoiceFallback({ invokeModel: null, primaryRequest: {} }),
    TypeError
  );
});
