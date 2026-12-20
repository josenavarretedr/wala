/* eslint-disable */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  processVoiceTransaction,
  handleProcessVoiceTransaction,
  GEMINI_API_KEY,
} = require('./processVoiceTransaction');
const { GeminiVoiceProviderError } = require('./voice/geminiVoiceClient');

/**
 * Minimal in-memory Firestore mock supporting doc/collection paths,
 * subcollection `.get()`, simple `.where()`, and `.runTransaction()`.
 */
function createFakeFirestore(initialDocs = {}) {
  const store = new Map();
  for (const [path, data] of Object.entries(initialDocs)) {
    store.set(path, structuredClone(data));
  }

  function applyFieldValue(existingValue, val) {
    if (val && typeof val === 'object' && val.__op === 'increment') {
      const base = typeof existingValue === 'number' ? existingValue : 0;
      return base + val.delta;
    }
    if (val && typeof val === 'object' && val.__op === 'serverTimestamp') {
      return 'SERVER_TIMESTAMP';
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const out =
        existingValue && typeof existingValue === 'object' && !Array.isArray(existingValue)
          ? structuredClone(existingValue)
          : {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = applyFieldValue(out[k], v);
      }
      return out;
    }
    return structuredClone(val);
  }

  function makeDocSnapshot(path) {
    const exists = store.has(path);
    const segments = path.split('/');
    const id = segments[segments.length - 1];
    return {
      id,
      exists,
      ref: makeDocRef(path),
      data() {
        return exists ? structuredClone(store.get(path)) : undefined;
      },
    };
  }

  function writeDoc(path, data, options) {
    if (options && options.merge) {
      const current = store.has(path) ? structuredClone(store.get(path)) : {};
      const next = applyFieldValue(current, data);
      store.set(path, next);
      return;
    }
    store.set(path, applyFieldValue({}, data));
  }

  function updateDoc(path, data) {
    const current = store.has(path) ? structuredClone(store.get(path)) : {};
    const next = structuredClone(current);
    for (const [key, val] of Object.entries(data)) {
      const parts = key.split('.');
      let cursor = next;
      for (let i = 0; i < parts.length - 1; i += 1) {
        const part = parts[i];
        if (!cursor[part] || typeof cursor[part] !== 'object') {
          cursor[part] = {};
        }
        cursor = cursor[part];
      }
      const leaf = parts[parts.length - 1];
      cursor[leaf] = applyFieldValue(cursor[leaf], val);
    }
    store.set(path, next);
  }

  function makeDocRef(path) {
    const segments = path.split('/');
    const id = segments[segments.length - 1];
    return {
      id,
      path,
      collection(name) {
        return makeCollectionRef(`${path}/${name}`);
      },
      async get() {
        return makeDocSnapshot(path);
      },
      async set(data, options) {
        writeDoc(path, data, options);
      },
      async update(data) {
        updateDoc(path, data);
      },
      async delete() {
        store.delete(path);
      },
    };
  }

  function makeCollectionRef(path, filters = []) {
    const prefix = `${path}/`;
    return {
      path,
      doc(id) {
        const docId = id || `auto_${store.size + 1}`;
        return makeDocRef(`${path}/${docId}`);
      },
      where(field, op, value) {
        return makeCollectionRef(path, filters.concat([{ field, op, value }]));
      },
      limit() {
        return makeCollectionRef(path, filters);
      },
      async get() {
        const docs = [];
        for (const [docPath, data] of store.entries()) {
          if (!docPath.startsWith(prefix)) continue;
          const rest = docPath.slice(prefix.length);
          if (rest.includes('/')) continue;
          const matches = filters.every((f) => {
            if (f.op === '==') return data[f.field] === f.value;
            return true;
          });
          if (matches) {
            docs.push(makeDocSnapshot(docPath));
          }
        }
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
        };
      },
    };
  }

  return {
    _store: store,
    doc(path) {
      return makeDocRef(path);
    },
    collection(name) {
      return makeCollectionRef(name);
    },
    async runTransaction(fn) {
      const tx = {
        async get(ref) {
          return ref.get();
        },
        set(ref, data, options) {
          writeDoc(ref.path, data, options);
        },
        update(ref, data) {
          updateDoc(ref.path, data);
        },
        delete(ref) {
          store.delete(ref.path);
        },
      };
      return fn(tx);
    },
  };
}

const fakeFieldValue = {
  increment(delta) {
    return { __op: 'increment', delta };
  },
  serverTimestamp() {
    return { __op: 'serverTimestamp' };
  },
};

function createBaseSeed({ configOverrides = {}, usageDocs = {} } = {}) {
  const docs = {
    'users/u1/businesses/biz1': {
      businessId: 'biz1',
      rol: 'gerente',
      activo: true,
    },
    'businesses/biz1': {
      name: 'Bodega El Sol',
      businessType: 'bodega',
      settings: { timezone: 'America/Lima' },
    },
    'businesses/biz1/settings/config': Object.assign(
      {
        voiceTransactionsEnabled: true,
        voiceDailyLimit: 40,
      },
      configOverrides
    ),
    'businesses/biz1/settings/businessProfile': {
      businessName: 'Bodega El Sol',
    },
    'businesses/biz1/products/p1': {
      id: 'p1',
      description: 'Pan francés',
      price: 0.5,
      unit: 'uni',
      type: 'PRODUCT',
      isActive: true,
    },
    'businesses/biz1/clients/c1': {
      id: 'c1',
      name: 'María Pérez',
      address: 'Av. Larco 450',
    },
    'businesses/biz1/suppliers/s1': {
      id: 's1',
      name: 'Luz del Sur',
      isActive: true,
    },
    'businesses/biz1/expenses/e1': {
      id: 'e1',
      description: 'Recibo de luz',
      category: 'overhead',
      overheadUsage: 'MIXED',
    },
  };
  for (const [k, v] of Object.entries(usageDocs)) {
    docs[k] = v;
  }
  return docs;
}

function createFakeLogger() {
  const entries = [];
  return {
    entries,
    info(payload, msg) {
      entries.push({ level: 'info', payload, msg });
    },
    warn(payload, msg) {
      entries.push({ level: 'warn', payload, msg });
    },
    error(payload, msg) {
      entries.push({ level: 'error', payload, msg });
    },
  };
}

function makeValidVoiceResult(overrides = {}) {
  return Object.assign(
    {
      schemaVersion: '1.0',
      status: 'ok',
      transcript: 'Vendí 4 panes en efectivo',
      overallConfidence: 0.94,
      operations: [
        {
          operationIndex: 0,
          type: 'income',
          sourceFragment: 'Vendí 4 panes en efectivo',
          confidence: 0.94,
          notes: null,
          ambiguities: [],
          income: {
            items: [
              {
                rawName: 'pan',
                matchedProductId: 'p1',
                matchedProductName: 'Pan francés',
                matchConfidence: 0.95,
                isNewProduct: false,
                productType: 'PRODUCT',
                quantity: 4,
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
              },
            ],
            salesChannel: 'LOCAL',
            deliveryPlatform: null,
            deliveryCost: null,
            isDeliveryFree: null,
            deliveryAddress: null,
            payment: {
              method: 'cash',
              paymentType: 'complete',
              partialAmount: null,
              promisedPaymentDate: null,
            },
            client: null,
          },
          expense: null,
          transfer: null,
        },
      ],
      unsupportedOperations: [],
      globalAmbiguities: [],
    },
    overrides
  );
}

function makeAiResult({
  value = makeValidVoiceResult(),
  rawText = null,
  modelId = 'gemini-3.1-flash-lite',
  primaryModel = 'gemini-3.1-flash-lite',
  finalModel = 'gemini-3.1-flash-lite',
  thinkingLevel = 'minimal',
  escalated = false,
  escalationReasons = [],
  attempts = [],
  latencyMs = 1234,
  usage = { inputTokens: 1200, cachedTokens: 300, outputTokens: 250, thinkingTokens: 0 },
  estimatedCostUsd = 0.00081,
  includeValidation = true,
} = {}) {
  const serialized = rawText !== null ? rawText : JSON.stringify(value);
  return {
    rawText: serialized,
    validation: includeValidation && rawText === null ? { valid: true, errors: [], value } : undefined,
    modelId,
    primaryModel,
    finalModel,
    thinkingLevel,
    escalated,
    escalationReasons,
    attempts,
    latencyMs,
    usage,
    estimatedCostUsd,
  };
}

function makeDeps({ db, voiceClient, loggerImpl, apiKey = 'test-key-not-real' } = {}) {
  return {
    db: db || createFakeFirestore(createBaseSeed()),
    voiceClient,
    loggerImpl: loggerImpl || createFakeLogger(),
    FieldValueImpl: fakeFieldValue,
    todayStrFn: () => '2026-12-19',
    requestIdFn: () => 'req-test-123',
    apiKey,
  };
}

test('processVoiceTransaction is exported cleanly with Cloud Function metadata', () => {
  assert.equal(typeof processVoiceTransaction, 'function');
  assert.equal(typeof handleProcessVoiceTransaction, 'function');
  assert.ok(GEMINI_API_KEY);
});

test('audio success normalizes audio/mp4 and never leaks audioBase64 in logs, response, or aggregates', async () => {
  const fakeAudioBase64 = Buffer.from('fake-audio-binary-content').toString('base64');
  let capturedInput = null;
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  const res = await handleProcessVoiceTransaction(
    {
      auth: { uid: 'u1' },
      data: {
        businessId: 'biz1',
        modality: 'audio',
        audioBase64: fakeAudioBase64,
        mimeType: 'audio/mp4;codecs=mp4a.40.2',
        durationSec: 5,
      },
    },
    makeDeps({
      db,
      loggerImpl: logger,
      voiceClient: {
        async processVoice({ input, contextText }) {
          capturedInput = input;
          assert.ok(contextText.includes('Pan francés'));
          return makeAiResult();
        },
      },
    })
  );

  assert.equal(capturedInput.mimeType, 'audio/m4a');
  assert.equal(res.requestId, 'req-test-123');
  assert.equal(res.modelId, 'gemini-3.1-flash-lite');
  assert.equal(res.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(res.finalModel, 'gemini-3.1-flash-lite');
  assert.equal(res.escalated, false);
  assert.equal(res.quotaRemaining, 39);
  assert.equal(res.quotaLimit, 40);
  assert.equal(res.dayKey, '2026-12-19');
  assert.equal(res.result.status, 'ok');
  assert.ok(res.contextStats.productsIncluded >= 1);

  const responseJson = JSON.stringify(res);
  const logsJson = JSON.stringify(logger.entries);
  const usageDoc = db._store.get('businesses/biz1/voiceUsage/2026-12-19');
  const usageJson = JSON.stringify(usageDoc);

  assert.equal(responseJson.includes(fakeAudioBase64), false);
  assert.equal(logsJson.includes(fakeAudioBase64), false);
  assert.equal(usageJson.includes(fakeAudioBase64), false);
  assert.equal(logsJson.includes('test-key-not-real'), false);
  assert.equal(usageDoc.count, 1);
});

test('text success returns structured result and updates usage count', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  const res = await handleProcessVoiceTransaction(
    {
      auth: { uid: 'u1' },
      data: {
        businessId: 'biz1',
        modality: 'text',
        text: 'Vendí 4 panes en efectivo',
      },
    },
    makeDeps({
      db,
      loggerImpl: logger,
      voiceClient: {
        async processVoice({ input }) {
          assert.equal(input.modality, 'text');
          assert.equal(input.text, 'Vendí 4 panes en efectivo');
          return makeAiResult();
        },
      },
    })
  );

  assert.equal(res.result.status, 'ok');
  assert.equal(res.result.operations.length, 1);
  assert.equal(res.quotaRemaining, 39);
  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 1);
  assert.equal(JSON.stringify(logger.entries).includes('Vendí 4 panes en efectivo'), false);
});

test('handles explicit statuses: no_operations, inaudible, needs_clarification', async () => {
  const cases = [
    { status: 'no_operations', transcript: 'Hola buenos días', overallConfidence: 0.9 },
    { status: 'inaudible', transcript: '', overallConfidence: 0.1 },
    {
      status: 'needs_clarification',
      transcript: 'Vendí dos cafés',
      overallConfidence: 0.55,
      globalAmbiguities: [
        {
          field: 'payment.method',
          code: 'MISSING_PAYMENT_METHOD',
          message: '¿Cómo pagó?',
          suggestedOptions: ['cash', 'yape'],
        },
      ],
    },
  ];

  for (const tc of cases) {
    const db = createFakeFirestore(createBaseSeed());
    const logger = createFakeLogger();
    const res = await handleProcessVoiceTransaction(
      {
        auth: { uid: 'u1' },
        data: { businessId: 'biz1', modality: 'text', text: 'Prueba estado' },
      },
      makeDeps({
        db,
        loggerImpl: logger,
        voiceClient: {
          async processVoice() {
            return makeAiResult({
              value: makeValidVoiceResult(
                Object.assign(
                  {
                    operations: [],
                    unsupportedOperations: [],
                    globalAmbiguities: [],
                  },
                  tc
                )
              ),
            });
          },
        },
      })
    );
    assert.equal(res.result.status, tc.status);
    assert.ok(logger.entries.length >= 1);
  }
});

test('preserves materials_purchase_manual_only in unsupportedOperations', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  const res = await handleProcessVoiceTransaction(
    {
      auth: { uid: 'u1' },
      data: {
        businessId: 'biz1',
        modality: 'text',
        text: 'Compré bolsas en La Casera por 50 soles en efectivo',
      },
    },
    makeDeps({
      db,
      loggerImpl: logger,
      voiceClient: {
        async processVoice() {
          return makeAiResult({
            value: makeValidVoiceResult({
              status: 'ok',
              transcript: 'Compré bolsas en La Casera por 50 soles en efectivo',
              operations: [],
              unsupportedOperations: [
                {
                  operationIndex: 0,
                  reason: 'materials_purchase_manual_only',
                  sourceFragment: 'Compré bolsas en La Casera por 50 soles en efectivo',
                  summary: 'Compra de materiales/empaques requiere flujo manual.',
                  prefillHint: {
                    category: 'materials',
                    description: 'Bolsas',
                    estimatedAmount: 50,
                    account: 'cash',
                    supplierRawName: 'La Casera',
                    matchedSupplierId: null,
                    itemsMentioned: ['bolsas'],
                  },
                },
              ],
            }),
          });
        },
      },
    })
  );

  assert.equal(res.result.unsupportedOperations.length, 1);
  assert.equal(res.result.unsupportedOperations[0].reason, 'materials_purchase_manual_only');
});

test('rejects unauthenticated, missing businessId, and invalid payload WITHOUT consuming quota', async () => {
  const db = createFakeFirestore(createBaseSeed());

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        { data: { businessId: 'biz1', modality: 'text', text: 'hola' } },
        makeDeps({ db })
      ),
    (err) => err.code === 'unauthenticated'
  );

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        { auth: { uid: 'u1' }, data: { modality: 'text', text: 'hola' } },
        makeDeps({ db })
      ),
    (err) => err.code === 'invalid-argument'
  );

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: '   ' },
        },
        makeDeps({ db })
      ),
    (err) => err.code === 'invalid-argument'
  );

  assert.equal(db._store.has('businesses/biz1/voiceUsage/2026-12-19'), false);
});

test('rejects when feature flag is disabled (failed-precondition)', async () => {
  const db = createFakeFirestore(
    createBaseSeed({ configOverrides: { voiceTransactionsEnabled: false } })
  );

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          voiceClient: {
            async processVoice() {
              throw new Error('should not be called');
            },
          },
        })
      ),
    (err) => err.code === 'failed-precondition'
  );
});

test('rejects when daily quota is exhausted (resource-exhausted)', async () => {
  const db = createFakeFirestore(
    createBaseSeed({
      usageDocs: {
        'businesses/biz1/voiceUsage/2026-12-19': { count: 40 },
      },
    })
  );

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          voiceClient: {
            async processVoice() {
              throw new Error('should not be called');
            },
          },
        })
      ),
    (err) => err.code === 'resource-exhausted'
  );

  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 40);
});

test('recoverable provider 5xx error triggers refundVoiceQuota and throws unavailable', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          loggerImpl: logger,
          voiceClient: {
            async processVoice() {
              throw new GeminiVoiceProviderError('503 Service Unavailable', {
                classification: {
                  isRecoverableProviderError: true,
                  isTimeout: false,
                  isAuthError: false,
                  shouldRefundQuota: true,
                  httpsErrorCode: 'unavailable',
                },
                latencyMs: 500,
                primaryModel: 'gemini-3.1-flash-lite',
                finalModel: 'gemini-4-hydrogen',
                escalated: true,
                escalationReasons: ['provider_error'],
              });
            },
          },
        })
      ),
    (err) => err.code === 'unavailable' && err.details && err.details.quotaRefunded === true
  );

  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 0);
  assert.ok(logger.entries.length >= 1);
});

test('recoverable provider timeout triggers refundVoiceQuota and throws deadline-exceeded', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          loggerImpl: logger,
          voiceClient: {
            async processVoice() {
              const err = new Error('Request timed out');
              err.name = 'AbortError';
              throw err;
            },
          },
        })
      ),
    (err) => err.code === 'deadline-exceeded' && err.details && err.details.quotaRefunded === true
  );

  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 0);
});

test('auth error (401) does NOT refund quota', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          loggerImpl: logger,
          voiceClient: {
            async processVoice() {
              throw new GeminiVoiceProviderError('401 Unauthorized', {
                classification: {
                  isRecoverableProviderError: false,
                  isTimeout: false,
                  isAuthError: true,
                  shouldRefundQuota: false,
                  httpsErrorCode: 'internal',
                },
                latencyMs: 120,
                primaryModel: 'gemini-3.1-flash-lite',
                finalModel: 'gemini-3.1-flash-lite',
                escalated: false,
                escalationReasons: [],
              });
            },
          },
        })
      ),
    (err) => err.details && err.details.quotaRefunded === false
  );

  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 1);
});

test('schema validation failure logs schema_validation_failed and throws internal', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  await assert.rejects(
    () =>
      handleProcessVoiceTransaction(
        {
          auth: { uid: 'u1' },
          data: { businessId: 'biz1', modality: 'text', text: 'Vendí un pan' },
        },
        makeDeps({
          db,
          loggerImpl: logger,
          voiceClient: {
            async processVoice() {
              return makeAiResult({
                rawText: '{"schemaVersion":"1.0","status":"invalid_status"}',
                includeValidation: false,
              });
            },
          },
        })
      ),
    (err) => err.code === 'internal'
  );

  assert.ok(
    JSON.stringify(logger.entries).includes('schema_validation_failed'),
    'expected telemetry log to contain schema_validation_failed'
  );
  assert.equal(db._store.get('businesses/biz1/voiceUsage/2026-12-19').count, 1);
});

test('records escalation telemetry (finalModel, escalated, escalationReasons)', async () => {
  const db = createFakeFirestore(createBaseSeed());
  const logger = createFakeLogger();

  const res = await handleProcessVoiceTransaction(
    {
      auth: { uid: 'u1' },
      data: { businessId: 'biz1', modality: 'text', text: 'Audio largo complejo' },
    },
    makeDeps({
      db,
      loggerImpl: logger,
      voiceClient: {
        async processVoice() {
          return makeAiResult({
            modelId: 'gemini-4-hydrogen',
            primaryModel: 'gemini-3.1-flash-lite',
            finalModel: 'gemini-4-hydrogen',
            thinkingLevel: 'low',
            escalated: true,
            escalationReasons: ['low_confidence'],
            usage: { inputTokens: 1800, cachedTokens: 0, outputTokens: 420, thinkingTokens: 180 },
            estimatedCostUsd: 0.00585,
          });
        },
      },
    })
  );

  assert.equal(res.finalModel, 'gemini-4-hydrogen');
  assert.equal(res.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(res.escalated, true);
  assert.deepEqual(res.escalationReasons, ['low_confidence']);

  const logsJson = JSON.stringify(logger.entries);
  assert.ok(logsJson.includes('gemini-4-hydrogen'));
  assert.ok(logsJson.includes('low_confidence'));
});
