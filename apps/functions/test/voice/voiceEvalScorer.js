/* eslint-disable */

'use strict';

const { validateVoiceResponse } = require('../../src/AI/voice/voiceSchema');
const { VOICE_PRICING_USD_PER_1M } = require('../../src/AI/voice/voiceSystemPrompt');

const FLOAT_TOLERANCE = 0.01;

function toNonNegativeNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function numbersClose(a, b, tolerance = FLOAT_TOLERANCE) {
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= tolerance;
}

function normalizeText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
}

function escapeMarkdownCell(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

function formatPct(rate) {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return '0.0%';
  return `${(rate * 100).toFixed(1)}%`;
}

function formatMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return 'N/A';
  return `${Math.round(ms)} ms`;
}

function formatUsd(usd) {
  if (typeof usd !== 'number' || !Number.isFinite(usd)) return '$0.000000';
  return `$${usd.toFixed(6)}`;
}

/**
 * Computes the p-th percentile (0-100) using linear interpolation.
 * Returns 0 for empty arrays or arrays with no finite numeric values.
 *
 * @param {number[]} values
 * @param {number} p
 * @returns {number}
 */
function percentile(values, p) {
  if (!Array.isArray(values) || values.length === 0) {
    return 0;
  }
  const sorted = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);

  if (sorted.length === 0) {
    return 0;
  }

  const clampedP = Math.max(0, Math.min(100, Number(p) || 0));
  if (sorted.length === 1) {
    return sorted[0];
  }

  const index = (clampedP / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) {
    return sorted[lower];
  }
  const weight = index - lower;
  return sorted[lower] + (sorted[upper] - sorted[lower]) * weight;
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
 * Estimates USD cost for a single call using VOICE_PRICING_USD_PER_1M.
 * Accounts for cached input token discount and avoids double-counting thinking tokens
 * when totalTokens === inputTokens + outputTokens.
 *
 * @param {{ model: string, usage: object|null|undefined }} params
 * @returns {number}
 */
function estimateCallCostUsd({ model, usage } = {}) {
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

function getIncomeItems(actOp) {
  return Array.isArray(actOp?.income?.items) ? actOp.income.items : [];
}

function getPaymentObject(actOp, opType) {
  if (opType === 'income') return actOp?.income?.payment || null;
  if (opType === 'expense') return actOp?.expense?.payment || null;
  return null;
}

function computeOperationMatchScore(expOp, actOp) {
  let score = 0;
  if (!expOp || !actOp) return score;

  if (expOp.type === actOp.type) {
    score += 100;
  } else {
    return 0;
  }

  if (expOp.type === 'expense' && actOp.expense) {
    if (expOp.category !== undefined && actOp.expense.category === expOp.category) {
      score += 40;
    }
    if (
      expOp.matchedExpenseId !== undefined &&
      (actOp.expense.matchedExpenseId ?? null) === expOp.matchedExpenseId
    ) {
      score += 15;
    }
    if (
      expOp.matchedSupplierId !== undefined &&
      (actOp.expense.supplier?.matchedSupplierId ?? null) === expOp.matchedSupplierId
    ) {
      score += 15;
    }
    if (
      expOp.laborRecipient !== undefined &&
      (actOp.expense.laborDetails?.recipient ?? null) === expOp.laborRecipient
    ) {
      score += 15;
    }
    if (expOp.amount !== undefined && numbersClose(actOp.expense.amount, expOp.amount)) {
      score += 10;
    }
    if (
      expOp.paymentMethod !== undefined &&
      (actOp.expense.payment?.method ?? null) === expOp.paymentMethod
    ) {
      score += 10;
    }
    if (
      expOp.paymentType !== undefined &&
      actOp.expense.payment?.paymentType === expOp.paymentType
    ) {
      score += 5;
    }
    if (
      expOp.notesContains &&
      typeof actOp.notes === 'string' &&
      normalizeText(actOp.notes).includes(normalizeText(expOp.notesContains))
    ) {
      score += 5;
    }
  } else if (expOp.type === 'income' && actOp.income) {
    if (
      expOp.salesChannel !== undefined &&
      actOp.income.salesChannel === expOp.salesChannel
    ) {
      score += 25;
    }
    if (
      expOp.paymentMethod !== undefined &&
      (actOp.income.payment?.method ?? null) === expOp.paymentMethod
    ) {
      score += 15;
    }
    if (
      expOp.paymentType !== undefined &&
      actOp.income.payment?.paymentType === expOp.paymentType
    ) {
      score += 15;
    }
    if (expOp.deliveryPlatform !== undefined) {
      const expPlat = expOp.deliveryPlatform === null ? null : normalizeText(expOp.deliveryPlatform);
      const actPlat = actOp.income.deliveryPlatform === null ? null : normalizeText(actOp.income.deliveryPlatform);
      if (expPlat === actPlat) score += 10;
    }
    if (
      expOp.matchedClientId !== undefined &&
      (actOp.income.client?.matchedClientId ?? null) === expOp.matchedClientId
    ) {
      score += 10;
    }
    const items = getIncomeItems(actOp);
    if (Array.isArray(expOp.matchedProductIds)) {
      const actualIds = new Set(items.map((item) => item.matchedProductId).filter(Boolean));
      for (const id of expOp.matchedProductIds) {
        if (actualIds.has(id)) score += 5;
      }
    }
    if (Array.isArray(expOp.matchedPresentationIds)) {
      const actualPresIds = new Set(items.map((item) => item.presentationId).filter(Boolean));
      for (const id of expOp.matchedPresentationIds) {
        if (actualPresIds.has(id)) score += 5;
      }
    }
    if (Array.isArray(expOp.matchedVariantIds)) {
      const actualVarIds = new Set(items.map((item) => item.variantId).filter(Boolean));
      for (const id of expOp.matchedVariantIds) {
        if (actualVarIds.has(id)) score += 5;
      }
    }
    if (
      expOp.soldByAmount !== undefined &&
      items.some((item) => numbersClose(item.soldByAmount, expOp.soldByAmount))
    ) {
      score += 5;
    }
    if (
      expOp.discountType !== undefined &&
      items.some((item) => item.discountType === expOp.discountType)
    ) {
      score += 5;
    }
    if (
      expOp.hasNewProduct !== undefined &&
      items.some((item) => item.isNewProduct === true) === expOp.hasNewProduct
    ) {
      score += 5;
    }
  } else if (expOp.type === 'transfer' && actOp.transfer) {
    if (
      expOp.fromAccount !== undefined &&
      actOp.transfer.fromAccount === expOp.fromAccount
    ) {
      score += 25;
    }
    if (
      expOp.toAccount !== undefined &&
      actOp.transfer.toAccount === expOp.toAccount
    ) {
      score += 25;
    }
    if (expOp.amount !== undefined && numbersClose(actOp.transfer.amount, expOp.amount)) {
      score += 20;
    }
  }

  return score;
}

/**
 * Greedily matches expected operations to actual operations by best similarity
 * score so operation ordering differences in multisolicitud responses do not
 * cause false failures.
 *
 * @param {object[]} expectedOps
 * @param {object[]} actualOps
 * @returns {Array<{ expected: object, actual: object|null, expectedIndex: number, actualIndex: number }>}
 */
function matchOperations(expectedOps, actualOps) {
  const candidates = [];
  for (let ei = 0; ei < expectedOps.length; ei += 1) {
    for (let ai = 0; ai < actualOps.length; ai += 1) {
      candidates.push({
        ei,
        ai,
        score: computeOperationMatchScore(expectedOps[ei], actualOps[ai]),
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.ei !== b.ei) return a.ei - b.ei;
    return a.ai - b.ai;
  });

  const usedExpected = new Set();
  const usedActual = new Set();
  const assigned = new Map();

  for (const pair of candidates) {
    if (usedExpected.has(pair.ei) || usedActual.has(pair.ai)) {
      continue;
    }
    usedExpected.add(pair.ei);
    usedActual.add(pair.ai);
    assigned.set(pair.ei, pair.ai);
  }

  return expectedOps.map((expOp, ei) => {
    const ai = assigned.has(ei) ? assigned.get(ei) : -1;
    return {
      expected: expOp,
      actual: ai >= 0 ? actualOps[ai] : null,
      expectedIndex: ei,
      actualIndex: ai,
    };
  });
}

function scoreMatchedOperation(expOp, actOp, expectedIndex, checks) {
  const prefix = `operations[${expectedIndex}]`;
  const pushCheck = (metric, field, expected, actual, passed) => {
    checks.push({ metric, field, expected, actual, passed: Boolean(passed) });
  };

  const actualType = actOp ? actOp.type : null;
  pushCheck('type', `${prefix}.type`, expOp.type, actualType, actualType === expOp.type);

  const typeMatches = actOp !== null && actOp.type === expOp.type;

  if (expOp.category !== undefined) {
    const actualCategory = typeMatches ? (actOp.expense?.category ?? null) : null;
    pushCheck(
      'category',
      `${prefix}.expense.category`,
      expOp.category,
      actualCategory,
      actualCategory === expOp.category
    );
  }

  if (expOp.salesChannel !== undefined) {
    const actualChannel = typeMatches ? (actOp.income?.salesChannel ?? null) : null;
    pushCheck(
      'salesChannel',
      `${prefix}.income.salesChannel`,
      expOp.salesChannel,
      actualChannel,
      actualChannel === expOp.salesChannel
    );
  }

  if (expOp.deliveryPlatform !== undefined) {
    const actualPlatform = typeMatches ? (actOp.income?.deliveryPlatform ?? null) : null;
    const passed =
      expOp.deliveryPlatform === null
        ? actualPlatform === null
        : typeof actualPlatform === 'string' &&
          normalizeText(actualPlatform) === normalizeText(expOp.deliveryPlatform);
    pushCheck(
      'deliveryPlatform',
      `${prefix}.income.deliveryPlatform`,
      expOp.deliveryPlatform,
      actualPlatform,
      passed
    );
  }

  if (expOp.isDeliveryFree !== undefined) {
    const actualIsFree = typeMatches ? (actOp.income?.isDeliveryFree ?? null) : null;
    pushCheck(
      'deliveryDetails',
      `${prefix}.income.isDeliveryFree`,
      expOp.isDeliveryFree,
      actualIsFree,
      actualIsFree === expOp.isDeliveryFree
    );
  }

  if (expOp.deliveryCost !== undefined) {
    const actualCost = typeMatches ? (actOp.income?.deliveryCost ?? null) : null;
    pushCheck(
      'deliveryDetails',
      `${prefix}.income.deliveryCost`,
      expOp.deliveryCost,
      actualCost,
      numbersClose(actualCost, expOp.deliveryCost)
    );
  }

  if (expOp.paymentMethod !== undefined) {
    const payment = typeMatches ? getPaymentObject(actOp, expOp.type) : null;
    const actualMethod = payment ? (payment.method ?? null) : null;
    pushCheck(
      'paymentMethod',
      `${prefix}.${expOp.type}.payment.method`,
      expOp.paymentMethod,
      actualMethod,
      actualMethod === expOp.paymentMethod
    );
  }

  if (expOp.paymentType !== undefined) {
    const payment = typeMatches ? getPaymentObject(actOp, expOp.type) : null;
    const actualPaymentType = payment ? (payment.paymentType ?? null) : null;
    pushCheck(
      'paymentType',
      `${prefix}.${expOp.type}.payment.paymentType`,
      expOp.paymentType,
      actualPaymentType,
      actualPaymentType === expOp.paymentType
    );
  }

  if (expOp.partialAmount !== undefined) {
    const payment = typeMatches ? getPaymentObject(actOp, expOp.type) : null;
    const actualPartial = payment ? (payment.partialAmount ?? null) : null;
    pushCheck(
      'amount',
      `${prefix}.${expOp.type}.payment.partialAmount`,
      expOp.partialAmount,
      actualPartial,
      numbersClose(actualPartial, expOp.partialAmount)
    );
  }

  if (expOp.amount !== undefined) {
    let actualAmount = null;
    if (typeMatches) {
      if (expOp.type === 'expense') actualAmount = actOp.expense?.amount ?? null;
      else if (expOp.type === 'transfer') actualAmount = actOp.transfer?.amount ?? null;
    }
    pushCheck(
      'amount',
      `${prefix}.${expOp.type}.amount`,
      expOp.amount,
      actualAmount,
      numbersClose(actualAmount, expOp.amount)
    );
  }

  if (expOp.fromAccount !== undefined) {
    const actualFrom = typeMatches ? (actOp.transfer?.fromAccount ?? null) : null;
    pushCheck(
      'transferDirection',
      `${prefix}.transfer.fromAccount`,
      expOp.fromAccount,
      actualFrom,
      actualFrom === expOp.fromAccount
    );
  }

  if (expOp.toAccount !== undefined) {
    const actualTo = typeMatches ? (actOp.transfer?.toAccount ?? null) : null;
    pushCheck(
      'transferDirection',
      `${prefix}.transfer.toAccount`,
      expOp.toAccount,
      actualTo,
      actualTo === expOp.toAccount
    );
  }

  const items = typeMatches && expOp.type === 'income' ? getIncomeItems(actOp) : [];

  if (Array.isArray(expOp.matchedProductIds)) {
    const actualProductIds = items.map((item) => item.matchedProductId).filter(Boolean);
    for (const expectedId of expOp.matchedProductIds) {
      pushCheck(
        'matchedProductId',
        `${prefix}.income.items.matchedProductId`,
        expectedId,
        actualProductIds,
        actualProductIds.includes(expectedId)
      );
    }
  }

  if (Array.isArray(expOp.matchedPresentationIds)) {
    const actualPresIds = items.map((item) => item.presentationId).filter(Boolean);
    for (const expectedId of expOp.matchedPresentationIds) {
      pushCheck(
        'matchedPresentationId',
        `${prefix}.income.items.presentationId`,
        expectedId,
        actualPresIds,
        actualPresIds.includes(expectedId)
      );
    }
  }

  if (Array.isArray(expOp.matchedVariantIds)) {
    const actualVarIds = items.map((item) => item.variantId).filter(Boolean);
    for (const expectedId of expOp.matchedVariantIds) {
      pushCheck(
        'matchedVariantId',
        `${prefix}.income.items.variantId`,
        expectedId,
        actualVarIds,
        actualVarIds.includes(expectedId)
      );
    }
  }

  if (expOp.soldByAmount !== undefined) {
    const actualValues = items.map((item) => item.soldByAmount);
    const matched = items.some((item) => numbersClose(item.soldByAmount, expOp.soldByAmount));
    pushCheck(
      'itemModifiers',
      `${prefix}.income.items.soldByAmount`,
      expOp.soldByAmount,
      actualValues,
      matched
    );
  }

  if (expOp.discountType !== undefined) {
    const actualValues = items.map((item) => item.discountType);
    const matched = items.some((item) => item.discountType === expOp.discountType);
    pushCheck(
      'itemModifiers',
      `${prefix}.income.items.discountType`,
      expOp.discountType,
      actualValues,
      matched
    );
  }

  if (expOp.hasNewProduct !== undefined) {
    const actualHasNew = typeMatches && items.some((item) => item.isNewProduct === true);
    pushCheck(
      'itemModifiers',
      `${prefix}.income.items.isNewProduct`,
      expOp.hasNewProduct,
      typeMatches ? actualHasNew : null,
      typeMatches && actualHasNew === expOp.hasNewProduct
    );
  }

  if (expOp.matchedClientId !== undefined) {
    const actualClientId = typeMatches ? (actOp.income?.client?.matchedClientId ?? null) : null;
    pushCheck(
      'matchedClientId',
      `${prefix}.income.client.matchedClientId`,
      expOp.matchedClientId,
      actualClientId,
      typeMatches && actualClientId === expOp.matchedClientId
    );
  }

  if (expOp.matchedExpenseId !== undefined) {
    const actualExpenseId = typeMatches ? (actOp.expense?.matchedExpenseId ?? null) : null;
    pushCheck(
      'matchedExpenseId',
      `${prefix}.expense.matchedExpenseId`,
      expOp.matchedExpenseId,
      actualExpenseId,
      typeMatches && actualExpenseId === expOp.matchedExpenseId
    );
  }

  if (expOp.matchedSupplierId !== undefined) {
    const actualSupplierId = typeMatches
      ? (actOp.expense?.supplier?.matchedSupplierId ?? null)
      : null;
    pushCheck(
      'matchedSupplierId',
      `${prefix}.expense.supplier.matchedSupplierId`,
      expOp.matchedSupplierId,
      actualSupplierId,
      typeMatches && actualSupplierId === expOp.matchedSupplierId
    );
  }

  if (expOp.laborRecipient !== undefined) {
    const actualRecipient = typeMatches
      ? (actOp.expense?.laborDetails?.recipient ?? null)
      : null;
    pushCheck(
      'laborRecipient',
      `${prefix}.expense.laborDetails.recipient`,
      expOp.laborRecipient,
      actualRecipient,
      typeMatches && actualRecipient === expOp.laborRecipient
    );
  }

  if (expOp.notesContains !== undefined) {
    const actualNotes = typeMatches ? (actOp.notes ?? null) : null;
    const passed =
      typeof actualNotes === 'string' &&
      normalizeText(actualNotes).includes(normalizeText(expOp.notesContains));
    pushCheck(
      'notes',
      `${prefix}.notes`,
      expOp.notesContains,
      actualNotes,
      passed
    );
  }
}

/**
 * Scores a single voice eval test case against the model's raw response.
 *
 * @param {object} params
 * @param {object} params.testCase
 * @param {string|object|null|undefined} params.rawResponse
 * @param {number|null} [params.latencyMs=null]
 * @param {object|null} [params.usage=null]
 * @param {string|Error|null} [params.error=null]
 * @returns {object}
 */
function scoreCase({
  testCase,
  rawResponse,
  latencyMs = null,
  usage = null,
  error = null,
  escalated = false,
  escalationReasons = [],
  finalModel = null,
  costUsd = null,
} = {}) {
  const id = testCase?.id || 'unknown';
  const category = testCase?.category || 'unknown';
  const normalizedLatency =
    typeof latencyMs === 'number' && Number.isFinite(latencyMs) && latencyMs >= 0
      ? latencyMs
      : null;
  const normalizedUsage = normalizeUsage(usage);
  const errorMessage = error
    ? typeof error === 'string'
      ? error
      : error.message || String(error)
    : null;
  const fallbackMeta = {
    escalated: Boolean(escalated),
    escalationReasons: Array.isArray(escalationReasons) ? escalationReasons : [],
    finalModel: finalModel || null,
    costUsd: Number.isFinite(costUsd) ? costUsd : null,
  };

  const checks = [];

  if (errorMessage) {
    checks.push({
      metric: 'jsonValid',
      field: 'response',
      expected: true,
      actual: errorMessage,
      passed: false,
    });
    return {
      id,
      category,
      passed: false,
      jsonValid: false,
      schemaErrors: [errorMessage],
      checks,
      failedChecks: checks.filter((c) => !c.passed),
      latencyMs: normalizedLatency,
      usage: normalizedUsage,
      error: errorMessage,
      ...fallbackMeta,
    };
  }

  if (
    rawResponse === null ||
    rawResponse === undefined ||
    (typeof rawResponse === 'string' && !rawResponse.trim())
  ) {
    const schemaErrors = ['Empty or null response'];
    checks.push({
      metric: 'jsonValid',
      field: 'response',
      expected: true,
      actual: schemaErrors[0],
      passed: false,
    });
    return {
      id,
      category,
      passed: false,
      jsonValid: false,
      schemaErrors,
      checks,
      failedChecks: checks.filter((c) => !c.passed),
      latencyMs: normalizedLatency,
      usage: normalizedUsage,
      error: null,
      ...fallbackMeta,
    };
  }

  const validation = validateVoiceResponse(rawResponse);
  if (!validation.valid) {
    checks.push({
      metric: 'jsonValid',
      field: 'response',
      expected: true,
      actual: validation.errors.join('; '),
      passed: false,
    });
    return {
      id,
      category,
      passed: false,
      jsonValid: false,
      schemaErrors: validation.errors,
      checks,
      failedChecks: checks.filter((c) => !c.passed),
      latencyMs: normalizedLatency,
      usage: normalizedUsage,
      error: null,
      ...fallbackMeta,
    };
  }

  checks.push({
    metric: 'jsonValid',
    field: 'response',
    expected: true,
    actual: true,
    passed: true,
  });

  const actual = validation.value;
  const expected = testCase?.expected || {};

  // 1. status
  if (expected.status !== undefined) {
    const allowedStatuses = Array.isArray(expected.status)
      ? expected.status
      : [expected.status];
    checks.push({
      metric: 'status',
      field: 'status',
      expected: expected.status,
      actual: actual.status,
      passed: allowedStatuses.includes(actual.status),
    });
  }

  // 2. operationsCount
  const actualOps = Array.isArray(actual.operations) ? actual.operations : [];
  if (expected.operationsCount !== undefined) {
    checks.push({
      metric: 'operationsCount',
      field: 'operations.length',
      expected: expected.operationsCount,
      actual: actualOps.length,
      passed: actualOps.length === expected.operationsCount,
    });
  }

  // 3. operations (order-independent greedy matching)
  const expectedOps = Array.isArray(expected.operations) ? expected.operations : [];
  if (expectedOps.length > 0) {
    const pairs = matchOperations(expectedOps, actualOps);
    for (const pair of pairs) {
      scoreMatchedOperation(pair.expected, pair.actual, pair.expectedIndex, checks);
    }
  }

  // 4. unsupportedOperations
  const actualUnsupported = Array.isArray(actual.unsupportedOperations)
    ? actual.unsupportedOperations
    : [];
  const actualReasons = actualUnsupported.map((entry) => entry.reason);

  if (expected.unsupportedCount !== undefined) {
    checks.push({
      metric: 'unsupportedCount',
      field: 'unsupportedOperations.length',
      expected: expected.unsupportedCount,
      actual: actualUnsupported.length,
      passed: actualUnsupported.length === expected.unsupportedCount,
    });
  }

  const expectedReasons = Array.isArray(expected.unsupportedReasons)
    ? expected.unsupportedReasons
    : [];
  if (expectedReasons.length > 0) {
    const remainingReasons = [...actualReasons];
    for (const reason of expectedReasons) {
      const idx = remainingReasons.indexOf(reason);
      const found = idx !== -1;
      if (found) {
        remainingReasons.splice(idx, 1);
      }
      checks.push({
        metric: 'unsupportedDetection',
        field: 'unsupportedOperations.reason',
        expected: reason,
        actual: actualReasons,
        passed: found,
      });
      if (reason === 'materials_purchase_manual_only') {
        checks.push({
          metric: 'materialsDetection',
          field: 'unsupportedOperations.materials_purchase_manual_only',
          expected: 'materials_purchase_manual_only',
          actual: actualReasons,
          passed: found,
        });
      }
    }
  }

  // Flag false-positive materials_purchase_manual_only detections
  if (
    !expectedReasons.includes('materials_purchase_manual_only') &&
    actualReasons.includes('materials_purchase_manual_only')
  ) {
    checks.push({
      metric: 'materialsDetection',
      field: 'unsupportedOperations.materials_purchase_manual_only',
      expected: 'absent',
      actual: actualReasons,
      passed: false,
    });
  }

  // 5. ambiguities (collect from both op.ambiguities[] and globalAmbiguities[])
  if (Array.isArray(expected.expectedAmbiguities) && expected.expectedAmbiguities.length > 0) {
    const actualAmbiguityCodes = new Set();
    if (Array.isArray(actual.globalAmbiguities)) {
      for (const amb of actual.globalAmbiguities) {
        if (amb && amb.code) actualAmbiguityCodes.add(amb.code);
      }
    }
    for (const op of actualOps) {
      if (Array.isArray(op?.ambiguities)) {
        for (const amb of op.ambiguities) {
          if (amb && amb.code) actualAmbiguityCodes.add(amb.code);
        }
      }
    }
    const actualCodesList = [...actualAmbiguityCodes];
    for (const code of expected.expectedAmbiguities) {
      checks.push({
        metric: 'ambiguities',
        field: 'ambiguities.code',
        expected: code,
        actual: actualCodesList,
        passed: actualAmbiguityCodes.has(code),
      });
    }
  }

  const failedChecks = checks.filter((c) => !c.passed);

  return {
    id,
    category,
    passed: failedChecks.length === 0,
    jsonValid: true,
    schemaErrors: [],
    checks,
    failedChecks,
    latencyMs: normalizedLatency,
    usage: normalizedUsage,
    error: null,
    ...fallbackMeta,
  };
}

/**
 * Aggregates scored case results into Stage 1B benchmark metrics and target KPIs.
 *
 * @param {object} params
 * @param {object[]} params.caseResults
 * @param {string} [params.model]
 * @param {string} [params.thinkingLevel]
 * @param {string|null} [params.fallbackModel=null]
 * @param {string|null} [params.fallbackThinkingLevel=null]
 * @param {string} [params.runAt]
 * @returns {object}
 */
function aggregateBenchmarkResults({
  caseResults = [],
  model = 'unknown',
  thinkingLevel = 'unknown',
  fallbackModel = null,
  fallbackThinkingLevel = null,
  runAt = new Date().toISOString(),
} = {}) {
  const results = Array.isArray(caseResults) ? caseResults : [];
  const totalCases = results.length;
  const passedCases = results.filter((r) => r && r.passed).length;
  const overallPassRate = totalCases > 0 ? passedCases / totalCases : 0;
  const jsonValidCount = results.filter((r) => r && r.jsonValid).length;
  const jsonValidRate = totalCases > 0 ? jsonValidCount / totalCases : 0;

  // Field accuracy grouped by metric
  const metricCounts = new Map();
  let tcPassed = 0;
  let tcTotal = 0;

  for (const res of results) {
    const checks = Array.isArray(res?.checks) ? res.checks : [];
    for (const check of checks) {
      if (!check || !check.metric) continue;
      if (!metricCounts.has(check.metric)) {
        metricCounts.set(check.metric, { passed: 0, total: 0 });
      }
      const entry = metricCounts.get(check.metric);
      entry.total += 1;
      if (check.passed) entry.passed += 1;

      if (check.metric === 'type' || check.metric === 'category') {
        tcTotal += 1;
        if (check.passed) tcPassed += 1;
      }
    }
  }

  const fieldAccuracy = {};
  for (const [metric, counts] of metricCounts.entries()) {
    fieldAccuracy[metric] = {
      passed: counts.passed,
      total: counts.total,
      rate: counts.total > 0 ? counts.passed / counts.total : 1,
    };
  }
  fieldAccuracy.typeAndCategory = {
    passed: tcPassed,
    total: tcTotal,
    rate: tcTotal > 0 ? tcPassed / tcTotal : 1,
  };

  // Latency statistics
  const latencies = results
    .map((r) => r?.latencyMs)
    .filter((ms) => typeof ms === 'number' && Number.isFinite(ms) && ms >= 0);
  const latencyCount = latencies.length;
  const latencySum = latencies.reduce((acc, v) => acc + v, 0);
  const latency = {
    count: latencyCount,
    minMs: latencyCount > 0 ? Math.min(...latencies) : 0,
    avgMs: latencyCount > 0 ? latencySum / latencyCount : 0,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: latencyCount > 0 ? Math.max(...latencies) : 0,
  };

  // Token and cost statistics
  let totalInputTokens = 0;
  let totalCachedTokens = 0;
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;
  let totalTokens = 0;
  let totalEstimatedCostUsd = 0;

  for (const res of results) {
    const usage = normalizeUsage(res?.usage);
    totalInputTokens += usage.inputTokens;
    totalCachedTokens += usage.cachedTokens;
    totalOutputTokens += usage.outputTokens;
    totalThinkingTokens += usage.thinkingTokens;
    totalTokens += usage.totalTokens;
    totalEstimatedCostUsd += Number.isFinite(res?.costUsd)
      ? res.costUsd
      : estimateCallCostUsd({ model, usage });
  }

  const escalatedCases = results
    .filter((r) => r && r.escalated)
    .map((r) => ({
      id: r.id,
      reasons: Array.isArray(r.escalationReasons) ? r.escalationReasons : [],
      finalModel: r.finalModel || null,
    }));
  const escalatedCount = escalatedCases.length;
  const escalationRate = totalCases > 0 ? escalatedCount / totalCases : 0;
  const fallback = {
    enabled: Boolean(fallbackModel),
    fallbackModel: fallbackModel || null,
    fallbackThinkingLevel: fallbackModel ? (fallbackThinkingLevel || null) : null,
    escalatedCount,
    escalationRate,
    escalatedCases,
  };

  const tokens = {
    totalInputTokens,
    avgInputTokens: totalCases > 0 ? totalInputTokens / totalCases : 0,
    totalCachedTokens,
    avgCachedTokens: totalCases > 0 ? totalCachedTokens / totalCases : 0,
    totalOutputTokens,
    avgOutputTokens: totalCases > 0 ? totalOutputTokens / totalCases : 0,
    totalThinkingTokens,
    avgThinkingTokens: totalCases > 0 ? totalThinkingTokens / totalCases : 0,
    totalTokens,
    avgTotalTokens: totalCases > 0 ? totalTokens / totalCases : 0,
  };

  const cost = {
    totalEstimatedCostUsd,
    avgEstimatedCostUsd: totalCases > 0 ? totalEstimatedCostUsd / totalCases : 0,
  };

  const failedCases = results
    .filter((r) => r && !r.passed)
    .map((r) => ({
      id: r.id,
      category: r.category,
      jsonValid: r.jsonValid,
      error: r.error || null,
      schemaErrors: Array.isArray(r.schemaErrors) ? r.schemaErrors : [],
      failedChecks: Array.isArray(r.failedChecks) ? r.failedChecks : [],
    }));

  const typeAndCategoryRate = fieldAccuracy.typeAndCategory.rate;
  const materialsDetectionRate = fieldAccuracy.materialsDetection
    ? fieldAccuracy.materialsDetection.rate
    : 1;

  const targets = {
    jsonValid: {
      label: 'JSON válido / schema',
      threshold: '>= 98%',
      actual: jsonValidRate,
      passed: jsonValidRate >= 0.98,
    },
    typeAndCategory: {
      label: 'Tipo y categoría',
      threshold: '>= 92%',
      actual: typeAndCategoryRate,
      passed: typeAndCategoryRate >= 0.92,
    },
    materialsDetection: {
      label: 'Detección materials (manual only)',
      threshold: '= 100%',
      actual: materialsDetectionRate,
      passed: materialsDetectionRate === 1,
    },
    latencyP95: {
      label: 'Latencia p95',
      threshold: '< 4000 ms',
      actual: latency.count > 0 ? latency.p95Ms : null,
      passed: latency.count > 0 ? latency.p95Ms < 4000 : false,
    },
  };

  const allTargetsPassed = Object.values(targets).every((t) => t.passed);

  return {
    model,
    thinkingLevel,
    runAt,
    totalCases,
    passedCases,
    overallPassRate,
    jsonValidCount,
    jsonValidRate,
    fieldAccuracy,
    latency,
    tokens,
    cost,
    fallback,
    targets,
    allTargetsPassed,
    failedCases,
  };
}

/**
 * Formats an aggregated benchmark summary as a Markdown report.
 *
 * @param {object} summary
 * @returns {string}
 */
function formatMarkdownReport(summary) {
  const s = summary || {};
  const lines = [];

  lines.push('# Voice Transaction Benchmark Report (Stage 1B)');
  lines.push('');
  lines.push('## Metadata');
  lines.push('');
  lines.push(`- **Model:** \`${escapeMarkdownCell(s.model || 'unknown')}\``);
  lines.push(`- **Thinking level:** \`${escapeMarkdownCell(s.thinkingLevel || 'unknown')}\``);
  if (s.fallback && s.fallback.enabled) {
    lines.push(
      `- **Fallback model:** \`${escapeMarkdownCell(s.fallback.fallbackModel || 'unknown')}\` (thinking: \`${escapeMarkdownCell(s.fallback.fallbackThinkingLevel || 'unknown')}\`)`
    );
    lines.push(
      `- **Escalated cases:** ${s.fallback.escalatedCount ?? 0} / ${s.totalCases ?? 0} (${formatPct(s.fallback.escalationRate)})`
    );
  }
  lines.push(`- **Run at:** ${escapeMarkdownCell(s.runAt || '')}`);
  lines.push(`- **Cases passed:** ${s.passedCases ?? 0} / ${s.totalCases ?? 0} (${formatPct(s.overallPassRate)})`);
  lines.push(`- **Overall target status:** ${s.allTargetsPassed ? 'PASS' : 'FAIL'}`);
  lines.push('');

  // Stage 1B acceptance targets table
  lines.push('## Acceptance Targets (Stage 1B)');
  lines.push('');
  lines.push('| Target | Threshold | Actual | Status |');
  lines.push('| --- | --- | --- | --- |');
  const targets = s.targets || {};
  const targetRows = [
    targets.jsonValid
      ? [targets.jsonValid.label, targets.jsonValid.threshold, formatPct(targets.jsonValid.actual), targets.jsonValid.passed ? 'PASS' : 'FAIL']
      : null,
    targets.typeAndCategory
      ? [targets.typeAndCategory.label, targets.typeAndCategory.threshold, formatPct(targets.typeAndCategory.actual), targets.typeAndCategory.passed ? 'PASS' : 'FAIL']
      : null,
    targets.materialsDetection
      ? [targets.materialsDetection.label, targets.materialsDetection.threshold, formatPct(targets.materialsDetection.actual), targets.materialsDetection.passed ? 'PASS' : 'FAIL']
      : null,
    targets.latencyP95
      ? [targets.latencyP95.label, targets.latencyP95.threshold, targets.latencyP95.actual === null ? 'N/A' : formatMs(targets.latencyP95.actual), targets.latencyP95.passed ? 'PASS' : 'FAIL']
      : null,
  ].filter(Boolean);
  for (const row of targetRows) {
    lines.push(`| ${row.map(escapeMarkdownCell).join(' | ')} |`);
  }
  lines.push('');

  // Field accuracy table
  lines.push('## Accuracy by Field');
  lines.push('');
  lines.push('| Metric | Passed | Total | Rate |');
  lines.push('| --- | ---: | ---: | ---: |');
  const fieldAccuracy = s.fieldAccuracy || {};
  const sortedMetrics = Object.keys(fieldAccuracy).sort((a, b) => {
    if (a === 'typeAndCategory') return -1;
    if (b === 'typeAndCategory') return 1;
    return a.localeCompare(b);
  });
  for (const metric of sortedMetrics) {
    const entry = fieldAccuracy[metric];
    lines.push(
      `| ${escapeMarkdownCell(metric)} | ${entry.passed} | ${entry.total} | ${formatPct(entry.rate)} |`
    );
  }
  lines.push('');

  // Latency, tokens, and cost table
  const latency = s.latency || {};
  const tokens = s.tokens || {};
  const cost = s.cost || {};
  lines.push('## Latency, Tokens & Cost');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| --- | ---: |');
  lines.push(`| Latency samples | ${latency.count ?? 0} |`);
  lines.push(`| Latency min | ${formatMs(latency.minMs)} |`);
  lines.push(`| Latency avg | ${formatMs(latency.avgMs)} |`);
  lines.push(`| Latency p50 | ${formatMs(latency.p50Ms)} |`);
  lines.push(`| Latency p95 | ${formatMs(latency.p95Ms)} |`);
  lines.push(`| Latency max | ${formatMs(latency.maxMs)} |`);
  lines.push(`| Avg input tokens | ${Math.round(tokens.avgInputTokens ?? 0)} |`);
  lines.push(`| Avg cached tokens | ${Math.round(tokens.avgCachedTokens ?? 0)} |`);
  lines.push(`| Avg output tokens | ${Math.round(tokens.avgOutputTokens ?? 0)} |`);
  lines.push(`| Avg thinking tokens | ${Math.round(tokens.avgThinkingTokens ?? 0)} |`);
  lines.push(`| Total tokens | ${Math.round(tokens.totalTokens ?? 0)} |`);
  lines.push(`| Avg estimated cost (USD) | ${formatUsd(cost.avgEstimatedCostUsd)} |`);
  lines.push(`| Total estimated cost (USD) | ${formatUsd(cost.totalEstimatedCostUsd)} |`);
  lines.push('');

  // Failed cases table
  const failedCases = Array.isArray(s.failedCases) ? s.failedCases : [];
  lines.push('## Failed Cases');
  lines.push('');
  if (failedCases.length === 0) {
    lines.push('All cases passed.');
  } else {
    lines.push('| Case ID | Category | Details |');
    lines.push('| --- | --- | --- |');
    for (const fc of failedCases) {
      let details;
      if (fc.error) {
        details = `error: ${fc.error}`;
      } else if (!fc.jsonValid && Array.isArray(fc.schemaErrors) && fc.schemaErrors.length > 0) {
        details = `schema: ${fc.schemaErrors.join('; ')}`;
      } else if (Array.isArray(fc.failedChecks) && fc.failedChecks.length > 0) {
        details = fc.failedChecks
          .map(
            (c) =>
              `${c.field}: expected ${JSON.stringify(c.expected)}, got ${JSON.stringify(c.actual)}`
          )
          .join('; ');
      } else {
        details = 'failed';
      }
      lines.push(
        `| ${escapeMarkdownCell(fc.id)} | ${escapeMarkdownCell(fc.category)} | ${escapeMarkdownCell(details)} |`
      );
    }
  }
  lines.push('');

  if (
    s.fallback &&
    s.fallback.enabled &&
    s.fallback.escalatedCount > 0 &&
    Array.isArray(s.fallback.escalatedCases)
  ) {
    lines.push('## Escalated Cases');
    lines.push('');
    lines.push('| Case ID | Final Model | Reasons |');
    lines.push('| --- | --- | --- |');
    for (const ec of s.fallback.escalatedCases) {
      const reasons = Array.isArray(ec.reasons) ? ec.reasons.join(', ') : '';
      lines.push(
        `| ${escapeMarkdownCell(ec.id)} | ${escapeMarkdownCell(ec.finalModel || '')} | ${escapeMarkdownCell(reasons)} |`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

module.exports = {
  percentile,
  normalizeUsage,
  estimateCallCostUsd,
  scoreCase,
  aggregateBenchmarkResults,
  formatMarkdownReport,
};
