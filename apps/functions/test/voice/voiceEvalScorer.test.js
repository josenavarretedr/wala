/* eslint-disable */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  percentile,
  normalizeUsage,
  estimateCallCostUsd,
  scoreCase,
  aggregateBenchmarkResults,
  formatMarkdownReport,
} = require('./voiceEvalScorer');
const {
  buildVoiceBusinessContext,
} = require('../../src/AI/voice/voiceContextBuilder');
const {
  VOICE_SCHEMA_VERSION,
  AMBIGUITY_CODES,
} = require('../../src/AI/voice/voiceSchema');
const {
  VOICE_PRICING_USD_PER_1M,
} = require('../../src/AI/voice/voiceSystemPrompt');

function makeBaseResponse(overrides = {}) {
  return {
    schemaVersion: VOICE_SCHEMA_VERSION,
    status: 'ok',
    transcript: 'prueba',
    overallConfidence: 0.95,
    operations: [],
    unsupportedOperations: [],
    globalAmbiguities: [],
    ...overrides,
  };
}

function makeIncomeItem(overrides = {}) {
  return {
    rawName: 'pan francés',
    matchedProductId: 'p_pan_frances',
    matchedProductName: 'Pan Francés',
    matchConfidence: 0.95,
    isNewProduct: false,
    productType: 'PRODUCT',
    quantity: 1,
    unit: 'uni',
    presentationId: null,
    presentationName: null,
    variantId: null,
    variantLabel: null,
    unitPrice: 0.5,
    soldByAmount: null,
    discountType: null,
    discountValue: null,
    negotiatedUnitPrice: null,
    ...overrides,
  };
}

function makeIncomeOp(overrides = {}) {
  const incomeOverrides = overrides.income || {};
  const paymentOverrides = incomeOverrides.payment || {};
  const client =
    incomeOverrides.client !== undefined
      ? incomeOverrides.client
      : null;

  return {
    operationIndex: overrides.operationIndex ?? 0,
    type: 'income',
    sourceFragment: overrides.sourceFragment || 'venta',
    confidence: overrides.confidence ?? 0.95,
    notes: overrides.notes ?? null,
    ambiguities: overrides.ambiguities || [],
    income: {
      items: incomeOverrides.items || [makeIncomeItem()],
      salesChannel: incomeOverrides.salesChannel || 'LOCAL',
      deliveryPlatform: incomeOverrides.deliveryPlatform ?? null,
      deliveryCost: incomeOverrides.deliveryCost ?? null,
      isDeliveryFree: incomeOverrides.isDeliveryFree ?? null,
      deliveryAddress: incomeOverrides.deliveryAddress ?? null,
      payment: {
        method: 'cash',
        paymentType: 'complete',
        partialAmount: null,
        promisedPaymentDate: null,
        ...paymentOverrides,
      },
      client,
    },
    expense: null,
    transfer: null,
  };
}

function makeExpenseOp(overrides = {}) {
  const expenseOverrides = overrides.expense || {};
  const category = expenseOverrides.category || 'overhead';
  const paymentOverrides = expenseOverrides.payment || {};

  return {
    operationIndex: overrides.operationIndex ?? 0,
    type: 'expense',
    sourceFragment: overrides.sourceFragment || 'gasto',
    confidence: overrides.confidence ?? 0.95,
    notes: overrides.notes ?? null,
    ambiguities: overrides.ambiguities || [],
    income: null,
    expense: {
      category,
      description: expenseOverrides.description || 'Pago de servicio',
      amount: expenseOverrides.amount ?? 120,
      matchedExpenseId: expenseOverrides.matchedExpenseId ?? null,
      matchedExpenseName: expenseOverrides.matchedExpenseName ?? null,
      matchConfidence: expenseOverrides.matchConfidence ?? 0,
      laborDetails:
        category === 'labor'
          ? {
              recipient: 'other',
              familyMemberName: null,
              paylabor: 'PRODUCTION_SUPPORT',
              ...(expenseOverrides.laborDetails || {}),
            }
          : null,
      overheadDetails:
        category === 'overhead'
          ? {
              overheadUsage: 'MIXED',
              ...(expenseOverrides.overheadDetails || {}),
            }
          : null,
      ownerDrawDetails:
        category === 'owner_draw'
          ? {
              withdrawalReason: 'gasto personal',
              ...(expenseOverrides.ownerDrawDetails || {}),
            }
          : null,
      payment: {
        method: 'cash',
        paymentType: 'complete',
        partialAmount: null,
        ...paymentOverrides,
      },
      supplier: expenseOverrides.supplier ?? null,
    },
    transfer: null,
  };
}

function makeTransferOp(overrides = {}) {
  const transferOverrides = overrides.transfer || {};
  return {
    operationIndex: overrides.operationIndex ?? 0,
    type: 'transfer',
    sourceFragment: overrides.sourceFragment || 'transferencia',
    confidence: overrides.confidence ?? 0.95,
    notes: overrides.notes ?? null,
    ambiguities: overrides.ambiguities || [],
    income: null,
    expense: null,
    transfer: {
      fromAccount: transferOverrides.fromAccount ?? 'cash',
      toAccount: transferOverrides.toAccount ?? 'bank',
      amount: transferOverrides.amount ?? 500,
    },
  };
}

test('percentile handles empty arrays, single values, unsorted inputs, p50, p95', () => {
  assert.equal(percentile([], 50), 0);
  assert.equal(percentile([NaN, null, undefined], 95), 0);
  assert.equal(percentile([250], 50), 250);
  assert.equal(percentile([250], 95), 250);
  assert.equal(percentile([500, 100, 300, 200, 400], 50), 300);
  assert.equal(percentile([100, 200, 300, 400], 50), 250);
  assert.equal(percentile([1000, 2000, 3000, 4000, 5000], 95), 4800);
  assert.equal(percentile([100, 200, 300], 0), 100);
  assert.equal(percentile([100, 200, 300], 100), 300);
});

test('normalizeUsage supports Gemini Interactions snake_case, camelCase, and null', () => {
  assert.deepEqual(normalizeUsage(null), {
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
  });

  assert.deepEqual(
    normalizeUsage({
      total_input_tokens: 1800,
      total_cached_tokens: 600,
      total_output_tokens: 250,
      total_thought_tokens: 90,
      total_tokens: 2050,
    }),
    {
      inputTokens: 1800,
      cachedTokens: 600,
      outputTokens: 250,
      thinkingTokens: 90,
      totalTokens: 2050,
    }
  );

  assert.deepEqual(
    normalizeUsage({
      inputTokens: 1200,
      cachedTokens: 200,
      outputTokens: 150,
      thinkingTokens: 40,
      totalTokens: 1390,
    }),
    {
      inputTokens: 1200,
      cachedTokens: 200,
      outputTokens: 150,
      thinkingTokens: 40,
      totalTokens: 1390,
    }
  );
});

test('estimateCallCostUsd applies cached discount and avoids double-counting thinking tokens', () => {
  assert.equal(estimateCallCostUsd({ model: 'unknown-model', usage: { inputTokens: 1000, outputTokens: 1000 } }), 0);

  const pricing = VOICE_PRICING_USD_PER_1M['gemini-4-hydrogen'];

  // Case 1: totalTokens === inputTokens + outputTokens (thinking already included in outputTokens)
  const costNoDouble = estimateCallCostUsd({
    model: 'gemini-4-hydrogen',
    usage: {
      total_input_tokens: 1_000_000,
      total_cached_tokens: 400_000,
      total_output_tokens: 200_000,
      total_thought_tokens: 50_000,
      total_tokens: 1_200_000,
    },
  });
  const expectedNoDouble =
    0.6 * pricing.input + 0.4 * pricing.inputCached + 0.2 * pricing.output;
  assert.ok(Math.abs(costNoDouble - expectedNoDouble) < 1e-9);

  // Case 2: totalTokens includes thinking separately (totalTokens !== inputTokens + outputTokens)
  const costSeparateThinking = estimateCallCostUsd({
    model: 'gemini-4-hydrogen',
    usage: {
      total_input_tokens: 1_000_000,
      total_cached_tokens: 0,
      total_output_tokens: 200_000,
      total_thought_tokens: 50_000,
      total_tokens: 1_250_000,
    },
  });
  const expectedSeparate = 1.0 * pricing.input + 0.25 * pricing.output;
  assert.ok(Math.abs(costSeparateThinking - expectedSeparate) < 1e-9);

  // Case 3: cachedTokens > inputTokens clamps nonCachedInput to 0
  const costClamped = estimateCallCostUsd({
    model: 'gemini-3.5-flash-lite',
    usage: {
      inputTokens: 100_000,
      cachedTokens: 150_000,
      outputTokens: 0,
      thinkingTokens: 0,
      totalTokens: 100_000,
    },
  });
  const flashPricing = VOICE_PRICING_USD_PER_1M['gemini-3.5-flash-lite'];
  assert.ok(Math.abs(costClamped - 0.15 * flashPricing.inputCached) < 1e-9);
});

test('scoreCase passes complete income case with delivery, modifiers, and client matching', () => {
  const testCase = {
    id: 'inc_delivery_full',
    category: 'income_delivery_takeaway',
    description: 'Delivery pagado con modificadores',
    inputText: 'Vendí una docena de pan por WhatsApp con envío de 8 soles',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [
        {
          type: 'income',
          salesChannel: 'DELIVERY',
          deliveryPlatform: 'whatsapp',
          isDeliveryFree: false,
          deliveryCost: 8,
          paymentMethod: 'yape',
          paymentType: 'partial',
          partialAmount: 10,
          matchedProductIds: ['p_pan_frances', 'p_queso_fresco'],
          matchedPresentationIds: ['pres_pan_docena'],
          matchedVariantIds: ['var_cafe_grande'],
          soldByAmount: 10,
          discountType: 'percent',
          hasNewProduct: true,
          matchedClientId: 'c_maria',
        },
      ],
    },
  };

  const response = makeBaseResponse({
    operations: [
      makeIncomeOp({
        income: {
          salesChannel: 'DELIVERY',
          deliveryPlatform: 'whatsapp',
          isDeliveryFree: false,
          deliveryCost: 8,
          deliveryAddress: 'Av. Larco 450, Miraflores',
          payment: {
            method: 'yape',
            paymentType: 'partial',
            partialAmount: 10,
          },
          client: {
            rawName: 'María Pérez',
            matchedClientId: 'c_maria',
            matchedClientName: 'María Pérez',
            matchConfidence: 0.96,
          },
          items: [
            makeIncomeItem({
              matchedProductId: 'p_pan_frances',
              presentationId: 'pres_pan_docena',
              variantId: 'var_cafe_grande',
              discountType: 'percent',
              discountValue: 10,
            }),
            makeIncomeItem({
              rawName: 'queso fresco',
              matchedProductId: 'p_queso_fresco',
              soldByAmount: 10,
              quantity: null,
            }),
            makeIncomeItem({
              rawName: 'galleta artesanal',
              matchedProductId: null,
              matchedProductName: null,
              matchConfidence: 0,
              isNewProduct: true,
            }),
          ],
        },
      }),
    ],
  });

  const result = scoreCase({
    testCase,
    rawResponse: JSON.stringify(response),
    latencyMs: 1200,
    usage: { total_input_tokens: 1500, total_output_tokens: 200, total_tokens: 1700 },
  });

  assert.equal(result.passed, true);
  assert.equal(result.jsonValid, true);
  assert.equal(result.failedChecks.length, 0);
  assert.equal(result.latencyMs, 1200);
});

test('scoreCase detects failing income fields', () => {
  const testCase = {
    id: 'inc_fail',
    category: 'income_local',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [
        {
          type: 'income',
          salesChannel: 'DELIVERY',
          deliveryPlatform: 'rappi',
          isDeliveryFree: true,
          deliveryCost: 0,
          paymentMethod: 'plin',
          paymentType: 'complete',
          matchedProductIds: ['p_empanada_carne'],
          matchedClientId: 'c_maria',
        },
      ],
    },
  };

  const response = makeBaseResponse({
    operations: [
      makeIncomeOp({
        income: {
          salesChannel: 'LOCAL',
          deliveryPlatform: null,
          isDeliveryFree: false,
          deliveryCost: 5,
          payment: { method: 'cash', paymentType: 'complete' },
          items: [makeIncomeItem({ matchedProductId: 'p_empanada_pollo' })],
        },
      }),
    ],
  });

  const result = scoreCase({ testCase, rawResponse: response });
  assert.equal(result.passed, false);
  assert.equal(result.jsonValid, true);
  const failedMetrics = new Set(result.failedChecks.map((c) => c.metric));
  assert.ok(failedMetrics.has('salesChannel'));
  assert.ok(failedMetrics.has('deliveryPlatform'));
  assert.ok(failedMetrics.has('deliveryDetails'));
  assert.ok(failedMetrics.has('paymentMethod'));
  assert.ok(failedMetrics.has('matchedProductId'));
  assert.ok(failedMetrics.has('matchedClientId'));
});

test('scoreCase handles expense passing and failing cases', () => {
  const testCase = {
    id: 'exp_yape',
    category: 'expense',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [
        {
          type: 'expense',
          category: 'overhead',
          amount: 180,
          paymentMethod: 'bank',
          matchedExpenseId: 'e_luz',
          matchedSupplierId: 's_luz_del_sur',
          notesContains: 'yape',
        },
      ],
    },
  };

  const passRes = scoreCase({
    testCase,
    rawResponse: makeBaseResponse({
      operations: [
        makeExpenseOp({
          notes: 'Pagado con Yape',
          expense: {
            category: 'overhead',
            amount: 180,
            matchedExpenseId: 'e_luz',
            matchedExpenseName: 'Luz',
            matchConfidence: 0.95,
            payment: { method: 'bank', paymentType: 'complete' },
            supplier: {
              rawName: 'Luz del Sur',
              matchedSupplierId: 's_luz_del_sur',
              matchedSupplierName: 'Luz del Sur',
              matchConfidence: 0.95,
            },
          },
        }),
      ],
    }),
  });
  assert.equal(passRes.passed, true);

  const failRes = scoreCase({
    testCase,
    rawResponse: makeBaseResponse({
      operations: [
        makeExpenseOp({
          notes: null,
          expense: {
            category: 'labor',
            amount: 100,
            matchedExpenseId: null,
            payment: { method: 'cash', paymentType: 'complete' },
            laborDetails: { recipient: 'other', familyMemberName: null, paylabor: null },
          },
        }),
      ],
    }),
  });
  assert.equal(failRes.passed, false);
  const failedMetrics = new Set(failRes.failedChecks.map((c) => c.metric));
  assert.ok(failedMetrics.has('category'));
  assert.ok(failedMetrics.has('amount'));
  assert.ok(failedMetrics.has('paymentMethod'));
  assert.ok(failedMetrics.has('matchedExpenseId'));
  assert.ok(failedMetrics.has('matchedSupplierId'));
  assert.ok(failedMetrics.has('notes'));
});

test('scoreCase handles laborRecipient and transfer direction pass/fail', () => {
  const laborCase = {
    id: 'exp_labor',
    category: 'expense',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [
        {
          type: 'expense',
          category: 'labor',
          laborRecipient: 'family_salary',
          amount: 300,
          paymentMethod: 'cash',
        },
      ],
    },
  };

  assert.equal(
    scoreCase({
      testCase: laborCase,
      rawResponse: makeBaseResponse({
        operations: [
          makeExpenseOp({
            expense: {
              category: 'labor',
              amount: 300,
              laborDetails: { recipient: 'family_salary', familyMemberName: 'Ana', paylabor: 'ADMIN_SUPPORT' },
              payment: { method: 'cash', paymentType: 'complete' },
            },
          }),
        ],
      }),
    }).passed,
    true
  );

  const transferCase = {
    id: 'tr_deposit',
    category: 'transfer',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [
        { type: 'transfer', fromAccount: 'cash', toAccount: 'bank', amount: 500 },
      ],
    },
  };

  assert.equal(
    scoreCase({
      testCase: transferCase,
      rawResponse: makeBaseResponse({
        operations: [makeTransferOp({ transfer: { fromAccount: 'cash', toAccount: 'bank', amount: 500 } })],
      }),
    }).passed,
    true
  );

  const reversedTransfer = scoreCase({
    testCase: transferCase,
    rawResponse: makeBaseResponse({
      operations: [makeTransferOp({ transfer: { fromAccount: 'bank', toAccount: 'cash', amount: 500 } })],
    }),
  });
  assert.equal(reversedTransfer.passed, false);
  assert.ok(reversedTransfer.failedChecks.some((c) => c.metric === 'transferDirection'));
});

test('scoreCase matches multisolicitud operations order-independently', () => {
  const testCase = {
    id: 'multi_reversed',
    category: 'multisolicitud',
    expected: {
      status: 'ok',
      operationsCount: 3,
      unsupportedCount: 0,
      operations: [
        { type: 'income', paymentMethod: 'cash', matchedProductIds: ['p_pan_frances'] },
        { type: 'income', paymentMethod: 'yape', matchedProductIds: ['p_torta_choco'] },
        { type: 'transfer', fromAccount: 'cash', toAccount: 'bank', amount: 200 },
      ],
    },
  };

  // Deliberately return operations in completely different order
  const response = makeBaseResponse({
    operations: [
      makeTransferOp({ operationIndex: 0, transfer: { fromAccount: 'cash', toAccount: 'bank', amount: 200 } }),
      makeIncomeOp({
        operationIndex: 1,
        income: {
          payment: { method: 'yape', paymentType: 'complete' },
          items: [makeIncomeItem({ matchedProductId: 'p_torta_choco' })],
        },
      }),
      makeIncomeOp({
        operationIndex: 2,
        income: {
          payment: { method: 'cash', paymentType: 'complete' },
          items: [makeIncomeItem({ matchedProductId: 'p_pan_frances' })],
        },
      }),
    ],
  });

  const result = scoreCase({ testCase, rawResponse: response });
  assert.equal(result.passed, true);
  assert.equal(result.failedChecks.length, 0);
});

test('scoreCase evaluates materials_purchase_manual_only (true positive, false negative, false positive)', () => {
  const matCase = {
    id: 'mat_only',
    category: 'edge_negative',
    expected: {
      status: ['ok', 'no_operations'],
      operationsCount: 0,
      unsupportedCount: 1,
      unsupportedReasons: ['materials_purchase_manual_only'],
    },
  };

  const passRes = scoreCase({
    testCase: matCase,
    rawResponse: makeBaseResponse({
      status: 'no_operations',
      unsupportedOperations: [
        {
          operationIndex: 0,
          reason: 'materials_purchase_manual_only',
          sourceFragment: 'compré un saco de harina',
          summary: 'Compra de harina',
          prefillHint: {
            category: 'materials',
            description: 'Harina',
            estimatedAmount: 120,
            account: 'cash',
            supplierRawName: null,
            matchedSupplierId: null,
            itemsMentioned: ['harina'],
          },
        },
      ],
    }),
  });
  assert.equal(passRes.passed, true);
  assert.ok(passRes.checks.some((c) => c.metric === 'materialsDetection' && c.passed));

  const fnRes = scoreCase({
    testCase: matCase,
    rawResponse: makeBaseResponse({
      status: 'ok',
      operations: [makeExpenseOp()],
      unsupportedOperations: [],
    }),
  });
  assert.equal(fnRes.passed, false);
  assert.ok(fnRes.failedChecks.some((c) => c.metric === 'materialsDetection'));

  // False positive on a regular overhead expense
  const nonMatCase = {
    id: 'non_mat',
    category: 'expense',
    expected: {
      status: 'ok',
      operationsCount: 1,
      unsupportedCount: 0,
      operations: [{ type: 'expense', category: 'overhead' }],
    },
  };
  const fpRes = scoreCase({
    testCase: nonMatCase,
    rawResponse: makeBaseResponse({
      operations: [makeExpenseOp()],
      unsupportedOperations: [
        {
          operationIndex: 0,
          reason: 'materials_purchase_manual_only',
          sourceFragment: 'luz',
          summary: 'Falso positivo',
          prefillHint: null,
        },
      ],
    }),
  });
  assert.equal(fpRes.passed, false);
  assert.ok(fpRes.failedChecks.some((c) => c.metric === 'materialsDetection'));
});

test('scoreCase checks ambiguities across both op.ambiguities and globalAmbiguities', () => {
  const testCase = {
    id: 'amb_case',
    category: 'edge_negative',
    expected: {
      status: 'needs_clarification',
      operationsCount: 1,
      unsupportedCount: 0,
      expectedAmbiguities: ['AMBIGUOUS_VARIANT', 'MISSING_PAYMENT_METHOD'],
    },
  };

  const passRes = scoreCase({
    testCase,
    rawResponse: makeBaseResponse({
      status: 'needs_clarification',
      operations: [
        makeIncomeOp({
          ambiguities: [
            {
              field: 'items[0].variantId',
              code: 'AMBIGUOUS_VARIANT',
              message: 'Especifica chico o grande',
              suggestedOptions: ['Chico', 'Grande'],
            },
          ],
        }),
      ],
      globalAmbiguities: [
        {
          field: 'payment.method',
          code: 'MISSING_PAYMENT_METHOD',
          message: 'Falta método de pago',
          suggestedOptions: ['cash', 'yape'],
        },
      ],
    }),
  });
  assert.equal(passRes.passed, true);

  const failRes = scoreCase({
    testCase,
    rawResponse: makeBaseResponse({
      status: 'needs_clarification',
      operations: [makeIncomeOp()],
      globalAmbiguities: [],
    }),
  });
  assert.equal(failRes.passed, false);
  assert.equal(
    failRes.failedChecks.filter((c) => c.metric === 'ambiguities').length,
    2
  );
});

test('scoreCase fails cleanly on malformed JSON, schema error, empty response, and provider error', () => {
  const tc = {
    id: 'err_case',
    category: 'income_local',
    expected: { status: 'ok', operationsCount: 1 },
  };

  const badJson = scoreCase({ testCase: tc, rawResponse: '{not valid json' });
  assert.equal(badJson.passed, false);
  assert.equal(badJson.jsonValid, false);
  assert.ok(badJson.schemaErrors.length > 0);
  assert.ok(badJson.failedChecks.length > 0);

  const badSchema = scoreCase({
    testCase: tc,
    rawResponse: JSON.stringify({ ...makeBaseResponse(), unexpectedProp: 123 }),
  });
  assert.equal(badSchema.passed, false);
  assert.equal(badSchema.jsonValid, false);
  assert.ok(badSchema.schemaErrors.length > 0);

  const empty = scoreCase({ testCase: tc, rawResponse: '   ' });
  assert.equal(empty.passed, false);
  assert.equal(empty.jsonValid, false);

  const providerErr = scoreCase({
    testCase: tc,
    rawResponse: null,
    error: new Error('503 Service Unavailable'),
    latencyMs: 320,
  });
  assert.equal(providerErr.passed, false);
  assert.equal(providerErr.jsonValid, false);
  assert.equal(providerErr.error, '503 Service Unavailable');
  assert.equal(providerErr.latencyMs, 320);
});

test('aggregateBenchmarkResults and formatMarkdownReport compute Stage 1B KPIs and Markdown', () => {
  const passCase = scoreCase({
    testCase: {
      id: 'c1',
      category: 'multisolicitud',
      expected: {
        status: 'ok',
        operationsCount: 1,
        unsupportedCount: 1,
        operations: [{ type: 'expense', category: 'overhead' }],
        unsupportedReasons: ['materials_purchase_manual_only'],
      },
    },
    rawResponse: makeBaseResponse({
      operations: [makeExpenseOp()],
      unsupportedOperations: [
        {
          operationIndex: 0,
          reason: 'materials_purchase_manual_only',
          sourceFragment: 'harina',
          summary: 'Harina',
          prefillHint: null,
        },
      ],
    }),
    latencyMs: 1200,
    usage: { total_input_tokens: 1000, total_output_tokens: 200, total_tokens: 1200 },
  });

  const failCase = scoreCase({
    testCase: {
      id: 'c2',
      category: 'expense',
      expected: {
        status: 'ok',
        operationsCount: 1,
        operations: [{ type: 'expense', category: 'labor' }],
      },
    },
    rawResponse: makeBaseResponse({
      operations: [makeExpenseOp({ expense: { category: 'overhead' } })],
    }),
    latencyMs: 4500,
    usage: { total_input_tokens: 1000, total_output_tokens: 300, total_tokens: 1300 },
  });

  const summary = aggregateBenchmarkResults({
    caseResults: [passCase, failCase],
    model: 'gemini-4-hydrogen',
    thinkingLevel: 'low',
    runAt: '2026-12-19T18:00:00Z',
  });

  assert.equal(summary.totalCases, 2);
  assert.equal(summary.passedCases, 1);
  assert.equal(summary.overallPassRate, 0.5);
  assert.equal(summary.jsonValidCount, 2);
  assert.equal(summary.jsonValidRate, 1);
  assert.equal(summary.targets.jsonValid.passed, true);
  // typeAndCategory: 2 type checks passed + 1 category passed + 1 category failed = 3/4 = 0.75
  assert.equal(summary.fieldAccuracy.typeAndCategory.passed, 3);
  assert.equal(summary.fieldAccuracy.typeAndCategory.total, 4);
  assert.equal(summary.fieldAccuracy.typeAndCategory.rate, 0.75);
  assert.equal(summary.targets.typeAndCategory.passed, false);
  assert.equal(summary.targets.materialsDetection.passed, true);
  assert.ok(summary.latency.p95Ms > 4000);
  assert.equal(summary.targets.latencyP95.passed, false);
  assert.equal(summary.allTargetsPassed, false);
  assert.equal(summary.failedCases.length, 1);
  assert.equal(summary.failedCases[0].id, 'c2');
  assert.ok(summary.cost.totalEstimatedCostUsd > 0);

  const md = formatMarkdownReport(summary);
  assert.match(md, /# Voice Transaction Benchmark Report/);
  assert.match(md, /gemini-4-hydrogen/);
  assert.match(md, /## Acceptance Targets/);
  assert.match(md, /## Accuracy by Field/);
  assert.match(md, /## Latency, Tokens & Cost/);
  assert.match(md, /## Failed Cases/);
  assert.match(md, /\| c2 \| expense \|/);
  assert.doesNotMatch(md, /Fallback model:/);
  assert.doesNotMatch(md, /## Escalated Cases/);
  assert.equal(summary.fallback.enabled, false);
  assert.equal(summary.fallback.fallbackModel, null);
  assert.equal(summary.fallback.fallbackThinkingLevel, null);
  assert.equal(summary.fallback.escalatedCount, 0);
  assert.equal(summary.fallback.escalationRate, 0);
  assert.deepEqual(summary.fallback.escalatedCases, []);
});

test('scoreCase, aggregateBenchmarkResults, and formatMarkdownReport support hybrid fallback runs', () => {
  const simpleCase = (id) => ({
    id,
    category: 'income_local',
    expected: { status: 'ok', operationsCount: 1, operations: [{ type: 'income' }] },
  });

  // Primary-only case with explicit exact costUsd
  const r1 = scoreCase({
    testCase: simpleCase('h1'),
    rawResponse: makeBaseResponse({ operations: [makeIncomeOp()] }),
    latencyMs: 1100,
    usage: { total_input_tokens: 1000, total_output_tokens: 200, total_tokens: 1200 },
    escalated: false,
    finalModel: 'gemini-3.5-flash-lite',
    costUsd: 0.0008,
  });
  assert.equal(r1.escalated, false);
  assert.deepEqual(r1.escalationReasons, []);
  assert.equal(r1.finalModel, 'gemini-3.5-flash-lite');
  assert.equal(r1.costUsd, 0.0008);

  // Escalated case with explicit hybrid costUsd (must NOT be recalculated at primary rate)
  const r2 = scoreCase({
    testCase: simpleCase('h2'),
    rawResponse: makeBaseResponse({ operations: [makeIncomeOp()] }),
    latencyMs: 3200,
    usage: { total_input_tokens: 3000, total_output_tokens: 500, total_tokens: 3500 },
    escalated: true,
    escalationReasons: ['low_overall_confidence', 'schema_invalid'],
    finalModel: 'gemini-4-hydrogen',
    costUsd: 0.0125,
  });
  assert.equal(r2.escalated, true);
  assert.deepEqual(r2.escalationReasons, ['low_overall_confidence', 'schema_invalid']);
  assert.equal(r2.finalModel, 'gemini-4-hydrogen');
  assert.equal(r2.costUsd, 0.0125);

  // Legacy caller omitting costUsd -> falls back to estimateCallCostUsd using primary model
  const r3Usage = { total_input_tokens: 1_000_000, total_output_tokens: 0, total_tokens: 1_000_000 };
  const r3 = scoreCase({
    testCase: simpleCase('h3'),
    rawResponse: makeBaseResponse({ operations: [makeIncomeOp()] }),
    latencyMs: 1500,
    usage: r3Usage,
  });
  assert.equal(r3.escalated, false);
  assert.deepEqual(r3.escalationReasons, []);
  assert.equal(r3.finalModel, null);
  assert.equal(r3.costUsd, null);

  // Provider error still preserves fallback metadata
  const r4 = scoreCase({
    testCase: simpleCase('h4'),
    rawResponse: null,
    error: '503 unavailable',
    escalated: true,
    escalationReasons: ['primary_error'],
    finalModel: 'gemini-4-hydrogen',
    costUsd: 0.005,
  });
  assert.equal(r4.passed, false);
  assert.equal(r4.escalated, true);
  assert.deepEqual(r4.escalationReasons, ['primary_error']);
  assert.equal(r4.finalModel, 'gemini-4-hydrogen');
  assert.equal(r4.costUsd, 0.005);

  const summary = aggregateBenchmarkResults({
    caseResults: [r1, r2, r3, r4],
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'minimal',
    fallbackModel: 'gemini-4-hydrogen',
    fallbackThinkingLevel: 'low',
    runAt: '2026-12-19T19:00:00Z',
  });

  const expectedR3Cost = estimateCallCostUsd({ model: 'gemini-3.5-flash-lite', usage: r3Usage });
  const expectedTotalCost = 0.0008 + 0.0125 + expectedR3Cost + 0.005;
  assert.ok(Math.abs(summary.cost.totalEstimatedCostUsd - expectedTotalCost) < 1e-12);
  assert.ok(Math.abs(summary.cost.avgEstimatedCostUsd - expectedTotalCost / 4) < 1e-12);

  assert.deepEqual(summary.fallback, {
    enabled: true,
    fallbackModel: 'gemini-4-hydrogen',
    fallbackThinkingLevel: 'low',
    escalatedCount: 2,
    escalationRate: 0.5,
    escalatedCases: [
      {
        id: 'h2',
        reasons: ['low_overall_confidence', 'schema_invalid'],
        finalModel: 'gemini-4-hydrogen',
      },
      {
        id: 'h4',
        reasons: ['primary_error'],
        finalModel: 'gemini-4-hydrogen',
      },
    ],
  });

  const md = formatMarkdownReport(summary);
  assert.match(md, /- \*\*Fallback model:\*\* `gemini-4-hydrogen` \(thinking: `low`\)/);
  assert.match(md, /- \*\*Escalated cases:\*\* 2 \/ 4 \(50\.0%\)/);
  assert.match(md, /## Escalated Cases/);
  assert.match(md, /\| h2 \| gemini-4-hydrogen \| low_overall_confidence, schema_invalid \|/);
  assert.match(md, /\| h4 \| gemini-4-hydrogen \| primary_error \|/);

  // Fallback enabled with zero escalations shows metadata but omits Escalated Cases table
  const zeroEscSummary = aggregateBenchmarkResults({
    caseResults: [r1],
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'minimal',
    fallbackModel: 'gemini-4-hydrogen',
    fallbackThinkingLevel: 'low',
  });
  const zeroEscMd = formatMarkdownReport(zeroEscSummary);
  assert.match(zeroEscMd, /- \*\*Fallback model:\*\* `gemini-4-hydrogen` \(thinking: `low`\)/);
  assert.match(zeroEscMd, /- \*\*Escalated cases:\*\* 0 \/ 1 \(0\.0%\)/);
  assert.doesNotMatch(zeroEscMd, /## Escalated Cases/);
});

test('voiceEvalDataset.json integrity: size, categories, token budget, and fixture IDs', () => {
  const datasetPath = path.resolve(__dirname, 'voiceEvalDataset.json');
  assert.ok(fs.existsSync(datasetPath), `Dataset file missing: ${datasetPath}`);

  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  assert.ok(Array.isArray(dataset.cases), 'dataset.cases must be an array');
  assert.ok(
    dataset.cases.length >= 28 && dataset.cases.length <= 30,
    `Expected 28-30 cases, got ${dataset.cases.length}`
  );

  // Unique IDs
  const seenIds = new Set();
  for (const tc of dataset.cases) {
    assert.ok(tc.id && typeof tc.id === 'string', 'Every case needs a string id');
    assert.ok(!seenIds.has(tc.id), `Duplicate case id: ${tc.id}`);
    seenIds.add(tc.id);
    assert.ok(tc.inputText && typeof tc.inputText === 'string', `Missing inputText in ${tc.id}`);
    assert.ok(tc.expected && typeof tc.expected === 'object', `Missing expected in ${tc.id}`);
  }

  // All 8 required categories present with minimums
  const counts = {};
  for (const tc of dataset.cases) {
    counts[tc.category] = (counts[tc.category] || 0) + 1;
  }
  const requiredCategories = [
    'income_local',
    'income_special',
    'income_delivery_takeaway',
    'income_credit_partial',
    'expense',
    'transfer',
    'multisolicitud',
    'edge_negative',
  ];
  for (const cat of requiredCategories) {
    assert.ok((counts[cat] || 0) > 0, `Missing category: ${cat}`);
  }
  assert.ok(
    counts.multisolicitud >= 6,
    `Expected >= 6 multisolicitud cases, got ${counts.multisolicitud}`
  );
  assert.ok(
    counts.edge_negative >= 4,
    `Expected >= 4 edge_negative cases, got ${counts.edge_negative}`
  );

  // Fixture context token & char budget
  const { stats } = buildVoiceBusinessContext(dataset.fixture);
  assert.ok(
    stats.estimatedContextTokens <= 3500,
    `Context exceeds 3500 tokens: ${stats.estimatedContextTokens}`
  );
  assert.ok(
    stats.contextChars <= 14000,
    `Context exceeds 14000 chars: ${stats.contextChars}`
  );

  // All referenced fixture IDs exist
  const fixture = dataset.fixture;
  const sellableProducts = (fixture.products || []).filter(
    (p) => p && p.type !== 'RAW_MATERIAL' && p.isActive !== false
  );
  const productIds = new Set(sellableProducts.map((p) => p.id));
  const presentationIds = new Set();
  const variantIds = new Set();
  for (const p of sellableProducts) {
    for (const pr of p.presentations || []) {
      if (pr && pr.id) presentationIds.add(pr.id);
    }
    for (const v of p.variantCombos || p.variants || []) {
      if (v && v.id) variantIds.add(v.id);
    }
  }
  const clientIds = new Set((fixture.clients || []).map((c) => c.id));
  const supplierIds = new Set((fixture.suppliers || []).map((s) => s.id));
  const expenseIds = new Set((fixture.expenses || []).map((e) => e.id));
  const platformIds = new Set(
    ((fixture.config && fixture.config.deliveryPlatforms) || []).map((pl) => pl.id)
  );
  const ambiguitySet = new Set(AMBIGUITY_CODES);

  for (const tc of dataset.cases) {
    const exp = tc.expected;
    for (const op of exp.operations || []) {
      for (const pid of op.matchedProductIds || []) {
        assert.ok(productIds.has(pid), `${tc.id}: unknown productId "${pid}"`);
      }
      for (const prid of op.matchedPresentationIds || []) {
        assert.ok(presentationIds.has(prid), `${tc.id}: unknown presentationId "${prid}"`);
      }
      for (const vid of op.matchedVariantIds || []) {
        assert.ok(variantIds.has(vid), `${tc.id}: unknown variantId "${vid}"`);
      }
      if (op.matchedClientId) {
        assert.ok(clientIds.has(op.matchedClientId), `${tc.id}: unknown clientId "${op.matchedClientId}"`);
      }
      if (op.matchedSupplierId) {
        assert.ok(supplierIds.has(op.matchedSupplierId), `${tc.id}: unknown supplierId "${op.matchedSupplierId}"`);
      }
      if (op.matchedExpenseId) {
        assert.ok(expenseIds.has(op.matchedExpenseId), `${tc.id}: unknown expenseId "${op.matchedExpenseId}"`);
      }
      if (op.deliveryPlatform) {
        assert.ok(platformIds.has(op.deliveryPlatform), `${tc.id}: unknown deliveryPlatform "${op.deliveryPlatform}"`);
      }
    }
    for (const code of exp.expectedAmbiguities || []) {
      assert.ok(ambiguitySet.has(code), `${tc.id}: unknown ambiguity code "${code}"`);
    }
  }
});
