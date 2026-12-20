/* eslint-disable */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  VOICE_SCHEMA_VERSION,
  VOICE_STATUS_VALUES,
  AMBIGUITY_CODES,
  UNSUPPORTED_REASONS,
  ALLOWED_INCOME_METHODS,
  ALLOWED_EXPENSE_METHODS,
  ALLOWED_TRANSFER_ACCOUNTS,
  VOICE_RESPONSE_JSON_SCHEMA,
  normalizeVoiceResponse,
  validateVoiceResponse,
} = require('./voiceSchema');

const {
  VOICE_MODEL_DEFAULTS,
  VOICE_PRICING_USD_PER_1M,
  VOICE_SYSTEM_PROMPT,
  buildVoiceUserPrompt,
  buildVoiceInteractionParams,
} = require('./voiceSystemPrompt');

const {
  DEFAULT_CONTEXT_LIMITS,
  DEFAULT_DELIVERY_PLATFORMS,
  estimateTokens,
  buildVoiceBusinessContext,
} = require('./voiceContextBuilder');

const EXPECTED_AMBIGUITY_CODES = [
  'MISSING_PRICE',
  'MISSING_AMOUNT',
  'MISSING_PAYMENT_METHOD',
  'MISSING_CLIENT_FOR_DELIVERY',
  'MISSING_CLIENT_FOR_CREDIT',
  'MISSING_DELIVERY_ADDRESS',
  'MISSING_SUPPLIER',
  'AMBIGUOUS_PRODUCT_MATCH',
  'AMBIGUOUS_CLIENT_MATCH',
  'AMBIGUOUS_SUPPLIER_MATCH',
  'AMBIGUOUS_VARIANT',
  'AMBIGUOUS_TRANSFER_DIRECTION',
  'MISSING_LABOR_ROLE',
  'MISSING_OVERHEAD_USAGE',
  'LOW_CONFIDENCE_TRANSCRIPT',
];

const FORBIDDEN_PHASE0_KEYS = [
  'packagingItems',
  'packagingCost',
  'platformCommissionPct',
  'platformCommissionAmount',
  'detractionAmount',
  'detractionRate',
  'bucket',
  'splits',
  'statementLine',
  'baseQuantity',
  'totalPaid',
  'balance',
];

function walkSchema(node, visitor, path = '$') {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  visitor(node, path);
  if (node.properties && typeof node.properties === 'object') {
    for (const [key, propSchema] of Object.entries(node.properties)) {
      walkSchema(propSchema, visitor, `${path}.properties.${key}`);
    }
  }
  if (node.items && typeof node.items === 'object') {
    walkSchema(node.items, visitor, `${path}.items`);
  }
}

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

function seededShuffle(items, seed) {
  const arr = [...items];
  let state = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function makeIncomeItem(overrides = {}) {
  return {
    rawName: 'Pan francés',
    matchedProductId: 'p1',
    matchedProductName: 'Pan francés',
    matchConfidence: 0.96,
    isNewProduct: false,
    productType: 'PRODUCT',
    quantity: 10,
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
  return {
    operationIndex: 0,
    type: 'income',
    sourceFragment: 'Vendí 10 panes franceses por Yape',
    confidence: 0.95,
    notes: null,
    ambiguities: [],
    income: {
      items: [makeIncomeItem()],
      salesChannel: 'LOCAL',
      deliveryPlatform: null,
      deliveryCost: null,
      isDeliveryFree: null,
      deliveryAddress: null,
      payment: {
        method: 'yape',
        paymentType: 'complete',
        partialAmount: null,
        promisedPaymentDate: null,
      },
      client: null,
    },
    expense: null,
    transfer: null,
    ...overrides,
  };
}

function makeExpenseOp(overrides = {}) {
  return {
    operationIndex: 0,
    type: 'expense',
    sourceFragment: 'Pagué 120 de luz con banco',
    confidence: 0.93,
    notes: 'Pagado con Yape',
    ambiguities: [],
    income: null,
    expense: {
      category: 'overhead',
      description: 'Recibo de luz',
      amount: 120,
      matchedExpenseId: 'e1',
      matchedExpenseName: 'Recibo de luz',
      matchConfidence: 0.92,
      laborDetails: null,
      overheadDetails: { overheadUsage: 'MIXED' },
      ownerDrawDetails: null,
      payment: {
        method: 'bank',
        paymentType: 'complete',
        partialAmount: null,
      },
      supplier: {
        rawName: 'Luz del Sur',
        matchedSupplierId: 's1',
        matchedSupplierName: 'Luz del Sur',
        matchConfidence: 0.97,
      },
    },
    transfer: null,
    ...overrides,
  };
}

function makeTransferOp(overrides = {}) {
  return {
    operationIndex: 0,
    type: 'transfer',
    sourceFragment: 'Deposité 500 soles de caja al banco',
    confidence: 0.94,
    notes: null,
    ambiguities: [],
    income: null,
    expense: null,
    transfer: {
      fromAccount: 'cash',
      toAccount: 'bank',
      amount: 500,
    },
    ...overrides,
  };
}

function makeValidEnvelope(overrides = {}) {
  return {
    schemaVersion: VOICE_SCHEMA_VERSION,
    status: 'ok',
    transcript: 'Vendí 10 panes franceses por Yape',
    overallConfidence: 0.95,
    operations: [makeIncomeOp()],
    unsupportedOperations: [],
    globalAmbiguities: [],
    ...overrides,
  };
}

// ============================================================================
// 1. Schema structure
// ============================================================================

test('voiceSchema: root invariants, version, and inlined compatibility (no $defs/$ref/anyOf)', () => {
  assert.equal(VOICE_SCHEMA_VERSION, '1.0');
  assert.equal(VOICE_RESPONSE_JSON_SCHEMA.type, 'object');
  assert.equal(VOICE_RESPONSE_JSON_SCHEMA.additionalProperties, false);
  assert.deepEqual(VOICE_RESPONSE_JSON_SCHEMA.properties.schemaVersion.enum, ['1.0']);
  assert.deepEqual(VOICE_RESPONSE_JSON_SCHEMA.properties.status.enum, VOICE_STATUS_VALUES);
  assert.deepEqual(ALLOWED_INCOME_METHODS, ['cash', 'bank', 'yape', 'plin']);
  assert.deepEqual(ALLOWED_EXPENSE_METHODS, ['cash', 'bank']);
  assert.deepEqual(ALLOWED_TRANSFER_ACCOUNTS, ['cash', 'bank']);
  assert.deepEqual(UNSUPPORTED_REASONS, [
    'materials_purchase_manual_only',
    'unsupported_operation_type',
  ]);
  assert.equal(Object.isFrozen(VOICE_RESPONSE_JSON_SCHEMA), true);

  let objectNodeCount = 0;
  walkSchema(VOICE_RESPONSE_JSON_SCHEMA, (node, path) => {
    assert.equal(Object.prototype.hasOwnProperty.call(node, '$defs'), false, `Found $defs at ${path}`);
    assert.equal(Object.prototype.hasOwnProperty.call(node, '$ref'), false, `Found $ref at ${path}`);
    assert.equal(Object.prototype.hasOwnProperty.call(node, 'anyOf'), false, `Found anyOf at ${path}`);
    assert.equal(Object.prototype.hasOwnProperty.call(node, 'oneOf'), false, `Found oneOf at ${path}`);
    assert.equal(Object.prototype.hasOwnProperty.call(node, 'allOf'), false, `Found allOf at ${path}`);

    const types = Array.isArray(node.type) ? node.type : [node.type];
    if (types.includes('object')) {
      objectNodeCount += 1;
      assert.equal(
        node.additionalProperties,
        false,
        `Object schema at ${path} must set additionalProperties: false`
      );
      assert.equal(Array.isArray(node.required), true, `Object schema at ${path} must declare required`);
    }
  });

  assert.ok(objectNodeCount >= 12, `Expected at least 12 object schemas, found ${objectNodeCount}`);
});

test('voiceSchema: all 15 AMBIGUITY_CODES present and exact in export and schema enums', () => {
  assert.equal(AMBIGUITY_CODES.length, 15);
  assert.deepEqual(AMBIGUITY_CODES, EXPECTED_AMBIGUITY_CODES);

  const opAmbCodeEnum =
    VOICE_RESPONSE_JSON_SCHEMA.properties.operations.items.properties.ambiguities.items.properties
      .code.enum;
  const globalAmbCodeEnum =
    VOICE_RESPONSE_JSON_SCHEMA.properties.globalAmbiguities.items.properties.code.enum;

  assert.deepEqual(opAmbCodeEnum, EXPECTED_AMBIGUITY_CODES);
  assert.deepEqual(globalAmbCodeEnum, EXPECTED_AMBIGUITY_CODES);
});

test('voiceSchema: excludes all Phase 0 calculated fields and income.amount', () => {
  walkSchema(VOICE_RESPONSE_JSON_SCHEMA, (node, path) => {
    if (!node.properties) return;
    for (const forbiddenKey of FORBIDDEN_PHASE0_KEYS) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(node.properties, forbiddenKey),
        false,
        `Forbidden Phase 0 calculated field "${forbiddenKey}" found at ${path}`
      );
    }
  });

  const incomeProps =
    VOICE_RESPONSE_JSON_SCHEMA.properties.operations.items.properties.income.properties;
  assert.equal(
    Object.prototype.hasOwnProperty.call(incomeProps, 'amount'),
    false,
    'income must not include calculated field "amount"'
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(incomeProps.items.items.properties, 'amount'),
    false,
    'income.items[] must not include calculated field "amount"'
  );
});

// ============================================================================
// 2. validateVoiceResponse
// ============================================================================

test('validateVoiceResponse: accepts valid income (yape & plin), expense (all 3 categories), and transfer', () => {
  for (const method of ['yape', 'plin', 'cash', 'bank']) {
    const op = makeIncomeOp();
    op.income.payment.method = method;
    const res = validateVoiceResponse(makeValidEnvelope({ operations: [op] }));
    assert.equal(res.valid, true, `Expected valid income with method ${method}: ${res.errors.join('; ')}`);
    assert.deepEqual(res.errors, []);
    assert.equal(res.value.operations[0].income.payment.method, method);
  }

  // overhead expense
  const overheadRes = validateVoiceResponse(makeValidEnvelope({ operations: [makeExpenseOp()] }));
  assert.equal(overheadRes.valid, true, overheadRes.errors.join('; '));

  // labor expense
  const laborOp = makeExpenseOp({
    sourceFragment: 'Pagué 800 soles de sueldo a Juan',
    expense: {
      category: 'labor',
      description: 'Sueldo Juan',
      amount: 800,
      matchedExpenseId: 'e2',
      matchedExpenseName: 'Sueldo Juan',
      matchConfidence: 0.9,
      laborDetails: {
        recipient: 'other',
        familyMemberName: null,
        paylabor: 'PRODUCTION_SUPPORT',
      },
      overheadDetails: null,
      ownerDrawDetails: null,
      payment: { method: 'cash', paymentType: 'complete', partialAmount: null },
      supplier: null,
    },
  });
  const laborRes = validateVoiceResponse(makeValidEnvelope({ operations: [laborOp] }));
  assert.equal(laborRes.valid, true, laborRes.errors.join('; '));

  // owner_draw expense
  const ownerDrawOp = makeExpenseOp({
    sourceFragment: 'Saqué 50 soles para mí',
    expense: {
      category: 'owner_draw',
      description: 'Retiro personal',
      amount: 50,
      matchedExpenseId: null,
      matchedExpenseName: null,
      matchConfidence: 0,
      laborDetails: null,
      overheadDetails: null,
      ownerDrawDetails: { withdrawalReason: 'Gasto personal' },
      payment: { method: 'cash', paymentType: 'complete', partialAmount: null },
      supplier: null,
    },
  });
  const ownerDrawRes = validateVoiceResponse(makeValidEnvelope({ operations: [ownerDrawOp] }));
  assert.equal(ownerDrawRes.valid, true, ownerDrawRes.errors.join('; '));

  // transfer cash -> bank
  const transferRes = validateVoiceResponse(makeValidEnvelope({ operations: [makeTransferOp()] }));
  assert.equal(transferRes.valid, true, transferRes.errors.join('; '));
});

test('validateVoiceResponse: accepts multisolicitud with unsupportedOperations, no_operations, inaudible, and JSON string', () => {
  const multisolicitud = makeValidEnvelope({
    transcript: 'Vendí 10 panes por Plin, deposité 500 al banco y compré 2 sacos de harina por 300',
    operations: [
      makeIncomeOp({ operationIndex: 0 }),
      makeTransferOp({ operationIndex: 1 }),
    ],
    unsupportedOperations: [
      {
        operationIndex: 0,
        reason: 'materials_purchase_manual_only',
        sourceFragment: 'compré 2 sacos de harina por 300',
        summary: 'Compra de harina (insumo / materia prima)',
        prefillHint: {
          category: 'materials',
          description: '2 sacos de harina',
          estimatedAmount: 300,
          account: 'cash',
          supplierRawName: null,
          matchedSupplierId: null,
          itemsMentioned: ['harina'],
        },
      },
    ],
  });
  const multiRes = validateVoiceResponse(multisolicitud);
  assert.equal(multiRes.valid, true, multiRes.errors.join('; '));

  const jsonStringRes = validateVoiceResponse(JSON.stringify(multisolicitud));
  assert.equal(jsonStringRes.valid, true, jsonStringRes.errors.join('; '));
  assert.equal(jsonStringRes.value.unsupportedOperations[0].reason, 'materials_purchase_manual_only');

  const noOpsRes = validateVoiceResponse(
    makeValidEnvelope({
      status: 'no_operations',
      transcript: 'Hola probando micrófono uno dos tres',
      overallConfidence: 0.99,
      operations: [],
      unsupportedOperations: [],
      globalAmbiguities: [],
    })
  );
  assert.equal(noOpsRes.valid, true, noOpsRes.errors.join('; '));

  const inaudibleRes = validateVoiceResponse(
    makeValidEnvelope({
      status: 'inaudible',
      transcript: '',
      overallConfidence: 0.1,
      operations: [],
      unsupportedOperations: [],
      globalAmbiguities: [
        {
          field: 'transcript',
          code: 'LOW_CONFIDENCE_TRANSCRIPT',
          message: 'Audio con mucho ruido',
          suggestedOptions: [],
        },
      ],
    })
  );
  assert.equal(inaudibleRes.valid, true, inaudibleRes.errors.join('; '));
});

test('validateVoiceResponse: rejects malformed JSON, unknown keys, wrong version/status, bad ranges/integers', () => {
  const badJson = validateVoiceResponse('{ not valid json');
  assert.equal(badJson.valid, false);
  assert.equal(badJson.value, null);
  assert.match(badJson.errors[0], /Invalid JSON/i);

  const nonObject = validateVoiceResponse([]);
  assert.equal(nonObject.valid, false);

  const extraRootKey = validateVoiceResponse(makeValidEnvelope({ unexpected: true }));
  assert.equal(extraRootKey.valid, false);
  assert.ok(extraRootKey.errors.some((e) => e.includes('unexpected')));

  const extraIncomeKey = makeIncomeOp();
  extraIncomeKey.income.amount = 5;
  const incomeAmtRes = validateVoiceResponse(makeValidEnvelope({ operations: [extraIncomeKey] }));
  assert.equal(incomeAmtRes.valid, false);
  assert.ok(incomeAmtRes.errors.some((e) => e.includes('amount')));

  const badVersion = validateVoiceResponse(makeValidEnvelope({ schemaVersion: '2.0' }));
  assert.equal(badVersion.valid, false);

  const badStatus = validateVoiceResponse(makeValidEnvelope({ status: 'completed' }));
  assert.equal(badStatus.valid, false);

  const confHigh = validateVoiceResponse(makeValidEnvelope({ overallConfidence: 1.05 }));
  assert.equal(confHigh.valid, false);

  const confLow = validateVoiceResponse(makeValidEnvelope({ overallConfidence: -0.1 }));
  assert.equal(confLow.valid, false);

  const badIndex = validateVoiceResponse(
    makeValidEnvelope({ operations: [makeIncomeOp({ operationIndex: 0.5 })] })
  );
  assert.equal(badIndex.valid, false);

  const negQtyOp = makeIncomeOp();
  negQtyOp.income.items[0].quantity = -2;
  assert.equal(validateVoiceResponse(makeValidEnvelope({ operations: [negQtyOp] })).valid, false);

  const negAmtOp = makeExpenseOp();
  negAmtOp.expense.amount = -10;
  assert.equal(validateVoiceResponse(makeValidEnvelope({ operations: [negAmtOp] })).valid, false);

  const negTransferOp = makeTransferOp();
  negTransferOp.transfer.amount = -50;
  assert.equal(
    validateVoiceResponse(makeValidEnvelope({ operations: [negTransferOp] })).valid,
    false
  );
});

test('validateVoiceResponse: enforces discriminated unions, expense methods/sub-details, transfer direction, and unsupported reasons', () => {
  // type: income with expense non-null
  const incomeWithExpense = makeIncomeOp({ expense: makeExpenseOp().expense });
  const r1 = validateVoiceResponse(makeValidEnvelope({ operations: [incomeWithExpense] }));
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.includes('expense: must be null')));

  // type: income with income null
  const incomeNull = makeIncomeOp({ income: null });
  const r2 = validateVoiceResponse(makeValidEnvelope({ operations: [incomeNull] }));
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.includes('income: must be a non-null object')));

  // type: transfer with income non-null
  const transferWithIncome = makeTransferOp({ income: makeIncomeOp().income });
  const r3 = validateVoiceResponse(makeValidEnvelope({ operations: [transferWithIncome] }));
  assert.equal(r3.valid, false);

  // expense payment.method yape / plin rejected
  for (const forbiddenMethod of ['yape', 'plin']) {
    const badExpense = makeExpenseOp();
    badExpense.expense.payment.method = forbiddenMethod;
    const res = validateVoiceResponse(makeValidEnvelope({ operations: [badExpense] }));
    assert.equal(res.valid, false, `Expense must reject method "${forbiddenMethod}"`);
  }

  // category: overhead with laborDetails non-null
  const badOverhead = makeExpenseOp();
  badOverhead.expense.laborDetails = {
    recipient: 'other',
    familyMemberName: null,
    paylabor: 'ADMIN_SUPPORT',
  };
  const r4 = validateVoiceResponse(makeValidEnvelope({ operations: [badOverhead] }));
  assert.equal(r4.valid, false);
  assert.ok(r4.errors.some((e) => e.includes('laborDetails: must be null')));

  // category: labor with overheadDetails non-null
  const badLabor = makeExpenseOp();
  badLabor.expense.category = 'labor';
  badLabor.expense.laborDetails = {
    recipient: 'owner_salary',
    familyMemberName: null,
    paylabor: 'ADMIN_SUPPORT',
  };
  badLabor.expense.overheadDetails = { overheadUsage: 'ADMIN' };
  const r5 = validateVoiceResponse(makeValidEnvelope({ operations: [badLabor] }));
  assert.equal(r5.valid, false);
  assert.ok(r5.errors.some((e) => e.includes('overheadDetails: must be null')));

  // category: owner_draw with laborDetails non-null
  const badOwnerDraw = makeExpenseOp();
  badOwnerDraw.expense.category = 'owner_draw';
  badOwnerDraw.expense.overheadDetails = null;
  badOwnerDraw.expense.ownerDrawDetails = { withdrawalReason: 'Personal' };
  badOwnerDraw.expense.laborDetails = {
    recipient: 'owner_salary',
    familyMemberName: null,
    paylabor: null,
  };
  const r6 = validateVoiceResponse(makeValidEnvelope({ operations: [badOwnerDraw] }));
  assert.equal(r6.valid, false);

  // transfer fromAccount === toAccount
  for (const acct of ['cash', 'bank']) {
    const sameAcct = makeTransferOp();
    sameAcct.transfer.fromAccount = acct;
    sameAcct.transfer.toAccount = acct;
    const res = validateVoiceResponse(makeValidEnvelope({ operations: [sameAcct] }));
    assert.equal(res.valid, false, `Transfer ${acct} -> ${acct} must be rejected`);
  }

  // unsupportedOperations invalid reason
  const badUnsupported = makeValidEnvelope({
    operations: [],
    unsupportedOperations: [
      {
        operationIndex: 0,
        reason: 'some_random_reason',
        sourceFragment: 'compré harina',
        summary: 'Compra',
        prefillHint: null,
      },
    ],
  });
  assert.equal(validateVoiceResponse(badUnsupported).valid, false);
});

test('validateVoiceResponse + normalizeVoiceResponse: compact payloads expand to canonical v1.0 without mutation', () => {
  const compactIncome = deepFreeze({
    schemaVersion: VOICE_SCHEMA_VERSION,
    status: 'ok',
    transcript: 'Vendí 10 panes franceses por Yape',
    overallConfidence: 0.95,
    operations: [
      {
        operationIndex: 0,
        type: 'income',
        sourceFragment: 'Vendí 10 panes franceses por Yape',
        confidence: 0.95,
        income: {
          items: [
            {
              rawName: 'Pan francés',
              matchedProductId: 'p1',
              matchedProductName: 'Pan francés',
              matchConfidence: 0.96,
              isNewProduct: false,
              productType: 'PRODUCT',
              quantity: 10,
              unit: 'uni',
              unitPrice: 0.5,
            },
          ],
          salesChannel: 'LOCAL',
          payment: {
            method: 'yape',
            paymentType: 'complete',
          },
        },
      },
    ],
  });

  const compactRes = validateVoiceResponse(compactIncome);
  const fullRes = validateVoiceResponse(makeValidEnvelope({ operations: [makeIncomeOp()] }));
  assert.equal(compactRes.valid, true, compactRes.errors.join('; '));
  assert.equal(fullRes.valid, true, fullRes.errors.join('; '));
  assert.deepEqual(compactRes.value, fullRes.value);
  assert.equal(compactRes.value.operations[0].expense, null);
  assert.equal(compactRes.value.operations[0].transfer, null);
  assert.equal(compactRes.value.operations[0].notes, null);
  assert.deepEqual(compactRes.value.operations[0].ambiguities, []);
  assert.equal(compactRes.value.operations[0].income.client, null);
  assert.equal(compactRes.value.operations[0].income.items[0].presentationId, null);
  assert.equal(compactRes.value.operations[0].income.items[0].soldByAmount, null);
  assert.deepEqual(compactRes.value.unsupportedOperations, []);
  assert.deepEqual(compactRes.value.globalAmbiguities, []);

  // Compact no_operations & inaudible & unsupportedOperations without prefillHint / with sparse prefillHint
  const compactNoOps = validateVoiceResponse({
    schemaVersion: '1.0',
    status: 'no_operations',
    transcript: 'Hola probando',
    overallConfidence: 0.99,
  });
  assert.equal(compactNoOps.valid, true, compactNoOps.errors.join('; '));
  assert.deepEqual(compactNoOps.value.operations, []);
  assert.deepEqual(compactNoOps.value.unsupportedOperations, []);
  assert.deepEqual(compactNoOps.value.globalAmbiguities, []);

  const compactUnsupported = validateVoiceResponse({
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'Compré harina y pagué sueldo a Juan',
    overallConfidence: 0.92,
    operations: [
      {
        operationIndex: 0,
        type: 'expense',
        sourceFragment: 'pagué sueldo a Juan',
        confidence: 0.91,
        expense: {
          category: 'labor',
          description: 'Sueldo Juan',
          amount: 800,
          matchConfidence: 0.9,
          laborDetails: { recipient: 'other' },
          payment: { method: 'cash', paymentType: 'complete' },
          supplier: { rawName: 'Juan', matchConfidence: 0.8 },
        },
      },
      {
        operationIndex: 1,
        type: 'transfer',
        sourceFragment: 'deposité 200 al banco',
        confidence: 0.95,
        transfer: { fromAccount: 'cash', toAccount: 'bank', amount: 200 },
      },
    ],
    unsupportedOperations: [
      {
        operationIndex: 0,
        reason: 'materials_purchase_manual_only',
        sourceFragment: 'Compré harina',
        summary: 'Compra de harina',
        prefillHint: { category: 'materials', estimatedAmount: 150 },
      },
    ],
    globalAmbiguities: [
      { field: 'transcript', code: 'LOW_CONFIDENCE_TRANSCRIPT', message: 'Ruido leve' },
    ],
  });
  assert.equal(compactUnsupported.valid, true, compactUnsupported.errors.join('; '));
  const normLabor = compactUnsupported.value.operations[0];
  assert.equal(normLabor.income, null);
  assert.equal(normLabor.transfer, null);
  assert.equal(normLabor.expense.overheadDetails, null);
  assert.equal(normLabor.expense.ownerDrawDetails, null);
  assert.deepEqual(normLabor.expense.laborDetails, {
    recipient: 'other',
    familyMemberName: null,
    paylabor: null,
  });
  assert.deepEqual(normLabor.expense.supplier, {
    rawName: 'Juan',
    matchedSupplierId: null,
    matchedSupplierName: null,
    matchConfidence: 0.8,
  });
  assert.deepEqual(compactUnsupported.value.unsupportedOperations[0].prefillHint, {
    category: 'materials',
    description: null,
    estimatedAmount: 150,
    account: null,
    supplierRawName: null,
    matchedSupplierId: null,
    itemsMentioned: [],
  });
  assert.deepEqual(compactUnsupported.value.globalAmbiguities[0].suggestedOptions, []);

  // normalizeVoiceResponse returns a new object and never mutates input
  const rawInput = deepFreeze({
    schemaVersion: '1.0',
    status: 'no_operations',
    transcript: 'ok',
    overallConfidence: 1,
  });
  const normalized = normalizeVoiceResponse(rawInput);
  assert.notEqual(normalized, rawInput);
  assert.deepEqual(normalized.operations, []);

  // Discriminated-union violations & extra keys still rejected on compact payloads
  const badCompactUnion = validateVoiceResponse({
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'test',
    overallConfidence: 0.9,
    operations: [
      {
        operationIndex: 0,
        type: 'income',
        sourceFragment: 'vendí pan',
        confidence: 0.9,
        income: {
          items: [{ rawName: 'Pan', matchConfidence: 0.9, isNewProduct: false }],
          salesChannel: 'LOCAL',
          payment: { paymentType: 'complete' },
        },
        expense: {
          category: 'overhead',
          description: 'Luz',
          matchConfidence: 0.5,
          payment: { paymentType: 'complete' },
        },
      },
    ],
  });
  assert.equal(badCompactUnion.valid, false);
  assert.ok(badCompactUnion.errors.some((e) => e.includes('expense: must be null')));

  const badCompactExtraKey = validateVoiceResponse({
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'test',
    overallConfidence: 0.9,
    operations: [
      {
        operationIndex: 0,
        type: 'income',
        sourceFragment: 'vendí pan',
        confidence: 0.9,
        income: {
          items: [{ rawName: 'Pan', matchConfidence: 0.9, isNewProduct: false }],
          salesChannel: 'LOCAL',
          payment: { paymentType: 'complete' },
          amount: 10,
        },
      },
    ],
  });
  assert.equal(badCompactExtraKey.valid, false);
  assert.ok(badCompactExtraKey.errors.some((e) => e.includes('amount')));
});

// ============================================================================
// 3. voiceSystemPrompt & buildVoiceInteractionParams
// ============================================================================

test('voiceSystemPrompt: hybrid Flash-Lite + Gemini 4 Hydrogen defaults, pricing, and prompt budget/content', () => {
  assert.equal(VOICE_MODEL_DEFAULTS.model, 'gemini-3.1-flash-lite');
  assert.equal(VOICE_MODEL_DEFAULTS.thinkingLevel, 'minimal');
  assert.equal(VOICE_MODEL_DEFAULTS.fallbackModel, 'gemini-4-hydrogen');
  assert.equal(VOICE_MODEL_DEFAULTS.fallbackThinkingLevel, 'low');
  assert.equal(VOICE_MODEL_DEFAULTS.store, false);
  assert.deepEqual(VOICE_MODEL_DEFAULTS.supportedThinkingLevels, ['minimal', 'low', 'medium', 'high']);
  assert.equal(VOICE_MODEL_DEFAULTS.fallbackSupportedThinkingLevels.includes('minimal'), false);
  assert.deepEqual(VOICE_MODEL_DEFAULTS.fallbackSupportedThinkingLevels, [
    'low',
    'medium',
    'high',
    'xhigh',
  ]);

  assert.deepEqual(VOICE_PRICING_USD_PER_1M['gemini-4-hydrogen'], {
    input: 1.50,
    inputAudio: 1.50,
    inputCached: 0.075,
    output: 7.50,
  });

  const estPromptTokens = estimateTokens(VOICE_SYSTEM_PROMPT);
  assert.ok(
    estPromptTokens >= 800 && estPromptTokens <= 1600,
    `Expected prompt ~800-1600 est. tokens, got ${estPromptTokens}`
  );

  for (const requiredTerm of [
    'REGLA DE ORO',
    'materials_purchase_manual_only',
    'unsupported_operation_type',
    'Yape',
    'Plin',
    'bank',
    'products',
    'clients',
    'suppliers',
    'expenses',
    'sba',
    'ou',
    'pl',
    'JSON COMPACTO',
    'owner_salary',
    'family_salary',
    'NUNCA conviertas Yape ni Plin',
    'isNewProduct: true',
    ...EXPECTED_AMBIGUITY_CODES,
  ]) {
    assert.ok(
      VOICE_SYSTEM_PROMPT.includes(requiredTerm),
      `VOICE_SYSTEM_PROMPT missing required term "${requiredTerm}"`
    );
  }
});

test('buildVoiceUserPrompt & buildVoiceInteractionParams: text/audio contracts and guards', () => {
  const ctx = '{"biz":{"name":"Panadería Sol"},"products":[]}';

  const textPrompt = buildVoiceUserPrompt({
    modality: 'text',
    contextText: ctx,
    userText: 'Vendí 2 panes en efectivo',
  });
  assert.ok(textPrompt.includes(ctx));
  assert.ok(textPrompt.includes('Vendí 2 panes en efectivo'));

  const audioPrompt = buildVoiceUserPrompt({ modality: 'audio', contextText: ctx });
  assert.ok(audioPrompt.includes(ctx));
  assert.match(audioPrompt, /audio/i);

  assert.throws(() => buildVoiceUserPrompt({ modality: 'video', contextText: ctx }));
  assert.throws(() => buildVoiceUserPrompt({ modality: 'text', contextText: ctx, userText: '   ' }));

  const textParams = buildVoiceInteractionParams({
    modality: 'text',
    contextText: ctx,
    userText: 'Vendí 2 panes en efectivo',
  });
  assert.equal(textParams.model, 'gemini-3.1-flash-lite');
  assert.equal(textParams.store, false);
  assert.equal(textParams.system_instruction, VOICE_SYSTEM_PROMPT);
  assert.equal(textParams.generation_config.thinking_level, 'minimal');
  assert.equal(textParams.generation_config.temperature, 0.1);
  assert.deepEqual(textParams.response_format, {
    type: 'text',
    mime_type: 'application/json',
    schema: VOICE_RESPONSE_JSON_SCHEMA,
  });
  assert.equal(textParams.input.length, 1);
  assert.equal(textParams.input[0].type, 'text');
  assert.ok(textParams.input[0].text.includes('Vendí 2 panes en efectivo'));

  const audioParams = buildVoiceInteractionParams({
    modality: 'audio',
    contextText: ctx,
    audioBase64: 'AAAA',
    mimeType: 'audio/m4a',
  });
  assert.equal(audioParams.model, 'gemini-3.1-flash-lite');
  assert.equal(audioParams.store, false);
  assert.equal(audioParams.generation_config.thinking_level, 'minimal');
  assert.equal(audioParams.input.length, 2);
  assert.equal(audioParams.input[0].type, 'text');
  assert.deepEqual(audioParams.input[1], {
    type: 'audio',
    data: 'AAAA',
    mime_type: 'audio/m4a',
  });

  // Reject minimal thinkingLevel on Gemini 4 models
  assert.throws(
    () =>
      buildVoiceInteractionParams({
        modality: 'text',
        contextText: ctx,
        userText: 'Hola',
        model: 'gemini-4-hydrogen',
        thinkingLevel: 'minimal',
      }),
    /minimal/i
  );
  assert.throws(
    () =>
      buildVoiceInteractionParams({
        modality: 'text',
        contextText: ctx,
        userText: 'Hola',
        model: 'gemini-4-argon',
        thinkingLevel: 'minimal',
      }),
    /minimal/i
  );

  // Missing audio fields
  assert.throws(() =>
    buildVoiceInteractionParams({ modality: 'audio', contextText: ctx, mimeType: 'audio/m4a' })
  );
  assert.throws(() =>
    buildVoiceInteractionParams({ modality: 'audio', contextText: ctx, audioBase64: 'AAAA' })
  );
});

// ============================================================================
// 4. buildVoiceBusinessContext
// ============================================================================

test('buildVoiceBusinessContext: empty/null inputs produce valid minimal JSON with default platforms', () => {
  const res = buildVoiceBusinessContext();
  assert.equal(res.stats.truncated, false);
  assert.deepEqual(res.stats.truncatedSteps, []);
  assert.equal(res.stats.productsIncluded, 0);
  assert.equal(res.stats.clientsIncluded, 0);
  assert.equal(res.stats.suppliersIncluded, 0);
  assert.equal(res.stats.expensesIncluded, 0);
  assert.equal(res.contextText, JSON.stringify(res.contextObject));

  assert.deepEqual(res.contextObject.biz.platforms, [
    { id: 'rappi', name: 'Rappi', pct: 30 },
    { id: 'pedidosya', name: 'PedidosYa', pct: 25 },
    { id: 'ubereats', name: 'Uber Eats', pct: 30 },
    { id: 'glovo', name: 'Glovo', pct: 28 },
    { id: 'whatsapp', name: 'WhatsApp Directo', pct: 0 },
  ]);
  assert.equal(DEFAULT_DELIVERY_PLATFORMS.length, 5);
  assert.equal(DEFAULT_CONTEXT_LIMITS.targetMaxTokens, 3500);
  assert.equal(DEFAULT_CONTEXT_LIMITS.targetMaxChars, 14000);

  const nullRes = buildVoiceBusinessContext({
    business: null,
    config: null,
    businessProfile: null,
    products: null,
    clients: null,
    suppliers: null,
    expenses: null,
  });
  assert.equal(nullRes.contextText, res.contextText);
});

test('buildVoiceBusinessContext: filters, compacts, truncates address to 60 chars, caps variants at 12', () => {
  const longAddress = 'Av. José Larco 1234 Departamento 501 Urbanización Miraflores Lima Perú';
  assert.ok(longAddress.length > 60);

  const manyVariants = Array.from({ length: 16 }, (_, idx) => ({
    id: `var_${idx}`,
    label: `Talla ${idx}`,
    isActive: idx !== 1,
  }));

  const input = {
    business: { name: 'Bodega Sol', businessType: 'COMMERCE', industry: 'bodega' },
    businessProfile: { businessName: 'Bodega Sol SAC', ownerSalaryAmount: 2200 },
    config: {
      deliveryPlatforms: [
        { id: 'rappi', name: 'Rappi', defaultCommission: 30, enabled: true },
        { id: 'glovo', name: 'Glovo', defaultCommission: 28, enabled: false },
        { id: 'whatsapp', name: 'WhatsApp Directo', defaultCommission: 0, enabled: true },
      ],
    },
    products: [
      {
        id: 'p_raw',
        description: 'Harina cruda',
        type: 'RAW_MATERIAL',
        price: 5,
        unit: 'kg',
        isActive: true,
      },
      {
        id: 'p_inactive',
        description: 'Gaseosa antigua',
        type: 'MERCH',
        price: 3,
        unit: 'uni',
        isActive: false,
      },
      {
        id: 'p_simple',
        description: 'Agua Mineral',
        type: 'MERCH',
        price: 2.5,
        unit: 'uni',
        isActive: true,
        presentations: [{ id: 'base', name: 'UNI', factor: 1, isBase: true, price: 2.5 }],
        variantCombos: [{ id: 'v_off', label: 'Desactivada', isActive: false }],
        lastSaleAt: 3000,
      },
      {
        id: 'p_sba',
        description: 'Queso fresco',
        type: 'MERCH',
        price: 24,
        unit: 'kg',
        isActive: true,
        presentations: [
          {
            id: 'base_kg',
            name: 'KG',
            factor: 1,
            isBase: true,
            price: 24,
            allowSellByAmount: true,
          },
        ],
        lastSaleAt: 2000,
      },
      {
        id: 'p_variants',
        description: 'Polo básico',
        type: 'PRODUCT',
        price: 35,
        unit: 'uni',
        isActive: true,
        variantCombos: manyVariants,
        lastSaleAt: 1000,
      },
    ],
    clients: [
      { id: 'anonymous-client', name: 'Anónimo' },
      { uuid: 'anonymous-client', name: 'Anónimo UUID' },
      { id: 'c1', name: 'María Pérez', address: longAddress, lastPurchase: 5000 },
      { id: 'c2', name: 'Luis Gómez', address: '   ', lastPurchase: 4000 },
    ],
    suppliers: [
      { id: 's1', name: 'Luz del Sur', lastExpense: 2000 },
      { id: 's_inactive', name: 'Viejo Proveedor', isActive: false },
      { id: 's_noname', name: '' },
      { name: 'Sin ID' },
    ],
    expenses: [
      {
        id: 'e1',
        description: 'Recibo de luz',
        category: 'overhead',
        subcategory: 'Servicios',
        overheadUsage: 'MIXED',
      },
      {
        id: 'e2',
        description: 'Sueldo Juan',
        category: 'labor',
        paylabor: 'PRODUCTION_SUPPORT',
      },
      { id: 'e3', description: 'Harina', category: 'materials' },
      { id: 'e4', description: 'Retiro personal', category: 'owner_draw' },
    ],
  };

  deepFreeze(input);
  const { contextObject, stats } = buildVoiceBusinessContext(input);

  assert.equal(stats.truncated, false);
  assert.deepEqual(contextObject.biz, {
    name: 'Bodega Sol SAC',
    type: 'COMMERCE',
    industry: 'bodega',
    ownerSalary: 2200,
    platforms: [
      { id: 'rappi', name: 'Rappi', pct: 30 },
      { id: 'whatsapp', name: 'WhatsApp Directo', pct: 0 },
    ],
  });

  // Products filtered & projected
  assert.deepEqual(
    contextObject.products.map((p) => p.id),
    ['p_simple', 'p_sba', 'p_variants']
  );
  assert.equal(Object.prototype.hasOwnProperty.call(contextObject.products[0], 'pr'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(contextObject.products[0], 'v'), false);
  assert.deepEqual(contextObject.products[1].pr, [
    { id: 'base_kg', n: 'KG', f: 1, p: 24, sba: true },
  ]);
  assert.equal(contextObject.products[2].v.length, 12);
  assert.equal(
    contextObject.products[2].v.some((v) => v.id === 'var_1'),
    false,
    'Inactive variant must be excluded'
  );

  // Clients filtered & address truncated to 60 chars
  assert.deepEqual(
    contextObject.clients.map((c) => c.id),
    ['c1', 'c2']
  );
  assert.ok(contextObject.clients[0].a.length <= 60);
  assert.equal(Object.prototype.hasOwnProperty.call(contextObject.clients[1], 'a'), false);

  // Suppliers filtered
  assert.deepEqual(contextObject.suppliers, [{ id: 's1', n: 'Luz del Sur' }]);

  // Expenses filtered
  assert.deepEqual(contextObject.expenses, [
    { id: 'e1', n: 'Recibo de luz', c: 'overhead', sub: 'Servicios', ou: 'MIXED' },
    { id: 'e2', n: 'Sueldo Juan', c: 'labor', pl: 'PRODUCTION_SUPPORT' },
  ]);
});

test('buildVoiceBusinessContext: stress test (350 products, 220 clients, 100 suppliers, 100 expenses) stays <= 3500 tokens / 14000 chars', () => {
  const products = Array.from({ length: 350 }, (_, i) => ({
    id: `prod_${String(i).padStart(3, '0')}`,
    description: `Producto Especial de Panadería Número ${i} Artesanal`,
    type: i % 3 === 0 ? 'PRODUCT' : 'MERCH',
    price: 10 + (i % 50),
    unit: 'uni',
    isActive: true,
    lastSaleAt: 1700000000000 + i * 60000,
    presentations:
      i % 2 === 0
        ? [
            { id: `pres_${i}_b`, name: 'Unidad', factor: 1, price: 10, isBase: true },
            { id: `pres_${i}_d`, name: 'Docena', factor: 12, price: 108 },
          ]
        : undefined,
    variantCombos:
      i % 4 === 0
        ? Array.from({ length: 5 }, (_, v) => ({
            id: `v_${i}_${v}`,
            label: `Presentación Variante ${v}`,
            isActive: true,
          }))
        : undefined,
  }));

  const clients = Array.from({ length: 220 }, (_, i) => ({
    id: `cli_${String(i).padStart(3, '0')}`,
    name: `Cliente Frecuente ${i} Apellido`,
    address: `Av. Principal ${i} Urbanización Las Flores Distrito de Miraflores Lima`,
    lastPurchase: 1700000000000 + i * 30000,
    transactionCount: i,
  }));

  const suppliers = Array.from({ length: 100 }, (_, i) => ({
    id: `sup_${String(i).padStart(3, '0')}`,
    name: `Proveedor Comercial ${i} SAC`,
    lastExpense: 1700000000000 + i * 10000,
    transactionCount: i,
  }));

  const expenses = Array.from({ length: 100 }, (_, i) => ({
    id: `exp_${String(i).padStart(3, '0')}`,
    description: `Gasto Operativo Recurrente ${i}`,
    category: i % 2 === 0 ? 'overhead' : 'labor',
    subcategory: i % 2 === 0 ? 'Servicios' : undefined,
    overheadUsage: i % 2 === 0 ? 'MIXED' : undefined,
    paylabor: i % 2 === 1 ? 'PRODUCTION_SUPPORT' : undefined,
    metadata: { lastUsedAt: 1700000000000 + i * 5000, occurrences: i },
  }));

  const { contextText, contextObject, stats } = buildVoiceBusinessContext({
    business: { name: 'Gran Panadería Central', businessType: 'PRODUCTION', industry: 'panaderia' },
    products,
    clients,
    suppliers,
    expenses,
  });

  assert.equal(contextText.length, stats.contextChars);
  assert.ok(stats.estimatedContextTokens <= 3500, `Expected <= 3500 tokens, got ${stats.estimatedContextTokens}`);
  assert.ok(stats.contextChars <= 14000, `Expected <= 14000 chars, got ${stats.contextChars}`);
  assert.equal(stats.truncated, true);
  assert.ok(stats.truncatedSteps.length > 0);
  assert.equal(stats.productsTotal, 350);
  assert.equal(stats.productsIncluded, contextObject.products.length);
  assert.equal(stats.clientsTotal, 220);
  assert.equal(stats.clientsIncluded, contextObject.clients.length);
  assert.equal(stats.suppliersTotal, 100);
  assert.equal(stats.suppliersIncluded, contextObject.suppliers.length);
  assert.equal(stats.expensesTotal, 100);
  assert.equal(stats.expensesIncluded, contextObject.expenses.length);
});

test('buildVoiceBusinessContext: deterministic output when input arrays are shuffled and non-mutating', () => {
  const products = [
    { id: 'p1', description: 'Alfa', type: 'MERCH', price: 5, lastSaleAt: { toMillis: () => 1700000005000 } },
    { id: 'p2', description: 'Beta', type: 'MERCH', price: 6, lastSaleAt: { seconds: 1700000005, nanoseconds: 0 } },
    { id: 'p3', description: 'Gamma', type: 'PRODUCT', price: 7, lastSaleAt: { _seconds: 1700000002, _nanoseconds: 0 } },
    { id: 'p4', description: 'Delta', type: 'SERVICE', price: 8, updatedAt: new Date(1700000001000) },
    { id: 'p5', description: 'Épsilon', type: 'MERCH', price: 9, updatedAt: '2023-11-14T22:13:20.000Z' },
  ];
  const clients = [
    { id: 'c1', name: 'Ana', lastPurchase: 1700000000, transactionCount: 3 },
    { id: 'c2', name: 'Beto', lastPurchase: 1700000000, transactionCount: 3 },
    { id: 'c3', name: 'Carla', lastPurchase: 1700000001000, transactionCount: 1 },
  ];
  const suppliers = [
    { id: 's1', name: 'Prov A', lastExpense: 100, transactionCount: 2 },
    { id: 's2', name: 'Prov B', lastExpense: 100, transactionCount: 2 },
  ];
  const expenses = [
    { id: 'e1', description: 'Luz', category: 'overhead', metadata: { lastUsedAt: 500, occurrences: 10 } },
    { id: 'e2', description: 'Agua', category: 'overhead', metadata: { lastUsedAt: 500, occurrences: 10 } },
    { id: 'e3', description: 'Sueldo', category: 'labor', metadata: { lastUsedAt: 900, occurrences: 2 } },
  ];

  deepFreeze(products);
  deepFreeze(clients);
  deepFreeze(suppliers);
  deepFreeze(expenses);

  const baseline = buildVoiceBusinessContext({ products, clients, suppliers, expenses });
  const shuffled = buildVoiceBusinessContext({
    products: seededShuffle(products, 42),
    clients: seededShuffle(clients, 99),
    suppliers: seededShuffle(suppliers, 7),
    expenses: seededShuffle(expenses, 1234),
  });

  assert.equal(shuffled.contextText, baseline.contextText);
  assert.deepEqual(shuffled.stats, baseline.stats);
});
