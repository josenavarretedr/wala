/* eslint-disable */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  assertVoiceBusinessPermission,
  readVoiceFeatureConfig,
  reserveVoiceQuota,
  checkAndConsumeVoiceQuota,
  refundVoiceQuota,
} = require('./voiceQuotaGuard');
const { loadVoiceBusinessCatalog } = require('./voiceCatalogLoader');
const { buildVoiceBusinessContext } = require('./voiceContextBuilder');
const {
  buildVoiceTelemetryEvent,
  logVoiceTelemetry,
  recordVoiceUsageAggregates,
} = require('./voiceTelemetry');

function createMockFieldValue() {
  return {
    serverTimestamp: () => ({ __op: 'serverTimestamp' }),
    increment: (n) => ({ __op: 'increment', value: n }),
  };
}

function createMockFirestore(initialDocs = {}, initialCollections = {}, options = {}) {
  const docs = new Map();
  Object.keys(initialDocs).forEach((path) => {
    docs.set(path, { ...initialDocs[path] });
  });

  const collections = new Map();
  Object.keys(initialCollections).forEach((path) => {
    collections.set(
      path,
      initialCollections[path].map((entry) => ({
        id: entry.id,
        data: { ...entry.data },
      }))
    );
  });

  const reads = [];
  const writes = [];
  let transactionCount = 0;

  function makeSnap(path) {
    const exists = docs.has(path);
    return {
      exists,
      id: path.split('/').pop(),
      data: () => (exists ? { ...docs.get(path) } : undefined),
    };
  }

  function applyMerge(existing, incoming) {
    const base = existing ? { ...existing } : {};
    Object.keys(incoming).forEach((key) => {
      const val = incoming[key];
      if (val && typeof val === 'object' && val.__op === 'increment') {
        const prev = typeof base[key] === 'number' ? base[key] : 0;
        base[key] = prev + val.value;
      } else if (
        val &&
        typeof val === 'object' &&
        !Array.isArray(val) &&
        !val.__op &&
        base[key] &&
        typeof base[key] === 'object' &&
        !Array.isArray(base[key])
      ) {
        base[key] = applyMerge(base[key], val);
      } else {
        base[key] = val;
      }
    });
    return base;
  }

  const db = {
    _docs: docs,
    _reads: reads,
    _writes: writes,
    getTransactionCount: () => transactionCount,
    doc(path) {
      return {
        path,
        async get() {
          reads.push(`doc:${path}`);
          if (options.failGetPath === path) {
            throw new Error(`Simulated get failure on ${path}`);
          }
          return makeSnap(path);
        },
        async set(data, setOpts) {
          if (options.failSetPath === path) {
            throw new Error(`Simulated set failure on ${path}`);
          }
          writes.push({ path, data, opts: setOpts || null });
          if (setOpts && setOpts.merge) {
            docs.set(path, applyMerge(docs.get(path), data));
          } else {
            docs.set(path, { ...data });
          }
        },
      };
    },
    collection(path) {
      return {
        path,
        async get() {
          reads.push(`col:${path}`);
          const list = collections.get(path) || [];
          return {
            empty: list.length === 0,
            docs: list.map((item) => ({
              id: item.id,
              data: () => ({ ...item.data }),
            })),
          };
        },
        where(field, op, value) {
          return {
            limit(n) {
              return {
                async get() {
                  reads.push(`query:${path}:${field}${op}${value}:limit${n}`);
                  const list = collections.get(path) || [];
                  const filtered = list
                    .filter((item) => op === '==' && item.data[field] === value)
                    .slice(0, n);
                  return {
                    empty: filtered.length === 0,
                    docs: filtered.map((item) => ({
                      id: item.id,
                      data: () => ({ ...item.data }),
                    })),
                  };
                },
              };
            },
          };
        },
      };
    },
    async runTransaction(fn) {
      transactionCount += 1;
      const tx = {
        async get(ref) {
          reads.push(`tx.get:${ref.path}`);
          return makeSnap(ref.path);
        },
        set(ref, data, setOpts) {
          writes.push({ path: ref.path, data, opts: setOpts || null, viaTx: true });
          if (setOpts && setOpts.merge) {
            docs.set(ref.path, applyMerge(docs.get(ref.path), data));
          } else {
            docs.set(ref.path, { ...data });
          }
        },
      };
      return fn(tx);
    },
  };

  return db;
}

test('assertVoiceBusinessPermission rejects missing auth and invalid businessId', async () => {
  const db = createMockFirestore();

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db, uid: '', businessId: 'biz-1' }),
    (err) => err.code === 'unauthenticated'
  );

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db, uid: 'u-1', businessId: '' }),
    (err) => err.code === 'invalid-argument'
  );

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db, uid: 'u-1', businessId: '   ' }),
    (err) => err.code === 'invalid-argument'
  );

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db, uid: 'u-1', businessId: 123 }),
    (err) => err.code === 'invalid-argument'
  );
});

test('assertVoiceBusinessPermission fallback 1: direct membership doc', async () => {
  const db = createMockFirestore({
    'users/u1/businesses/biz1': {
      businessId: 'biz1',
      rol: 'empleado',
      activo: true,
      permissions: { crearMovimientos: true },
    },
    'businesses/biz1': {
      name: 'Bodega Sol',
      settings: { timezone: 'America/Bogota' },
    },
  });

  const res = await assertVoiceBusinessPermission({ db, uid: 'u1', businessId: 'biz1' });
  assert.equal(res.membership.rol, 'empleado');
  assert.equal(res.timezone, 'America/Bogota');
  assert.equal(res.businessData.name, 'Bodega Sol');
});

test('assertVoiceBusinessPermission fallback 2: query by businessId field', async () => {
  const db = createMockFirestore(
    {
      'businesses/biz1': { name: 'Panaderia Sur', timezone: 'America/Lima' },
    },
    {
      'users/u2/businesses': [
        {
          id: 'random-doc-id',
          data: {
            businessId: 'biz1',
            rol: 'vendedor',
            activo: true,
            permissions: { crearMovimientos: true },
          },
        },
      ],
    }
  );

  const res = await assertVoiceBusinessPermission({ db, uid: 'u2', businessId: 'biz1' });
  assert.equal(res.membership.businessId, 'biz1');
  assert.equal(res.membership.rol, 'vendedor');
  assert.equal(res.timezone, 'America/Lima');
});

test('assertVoiceBusinessPermission fallbacks 3 & 4: owner fields create synthetic gerente membership', async () => {
  for (const field of ['owner', 'gerenteId', 'userId', 'createdBy']) {
    const db = createMockFirestore({
      'businesses/biz1': {
        name: 'Cafe Central',
        [field]: 'owner-uid',
      },
    });

    const res = await assertVoiceBusinessPermission({
      db,
      uid: 'owner-uid',
      businessId: 'biz1',
    });
    assert.equal(res.membership.rol, 'gerente');
    assert.equal(res.membership.activo, true);
    assert.equal(res.membership.permissions.admin, true);
    assert.equal(res.timezone, 'America/Lima');
  }
});

test('assertVoiceBusinessPermission fallback 5: collaborator + users/{uid} doc and uData.businessId', async () => {
  const dbCollab = createMockFirestore({
    'businesses/biz1': {
      name: 'Tienda Norte',
      collaborators: ['collab-1'],
    },
    'users/collab-1': {
      rol: 'empleado',
      activo: true,
      permissions: { crearMovimientos: true },
    },
  });

  const resCollab = await assertVoiceBusinessPermission({
    db: dbCollab,
    uid: 'collab-1',
    businessId: 'biz1',
  });
  assert.equal(resCollab.membership.rol, 'empleado');
  assert.equal(resCollab.membership.activo, true);

  const dbUserBiz = createMockFirestore({
    'businesses/biz1': { name: 'Tienda Norte' },
    'users/staff-1': {
      businessId: 'biz1',
      rol: 'dueño',
      activo: true,
      permissions: { crearMovimientos: false },
    },
  });

  const resOwnerRole = await assertVoiceBusinessPermission({
    db: dbUserBiz,
    uid: 'staff-1',
    businessId: 'biz1',
  });
  assert.equal(resOwnerRole.membership.rol, 'dueño');
});

test('assertVoiceBusinessPermission rejects unauthorized outsider, inactive membership, and crearMovimientos: false', async () => {
  const outsiderDb = createMockFirestore({
    'businesses/biz1': { name: 'Privado', owner: 'other-user' },
    'users/stranger': { businessId: 'other-biz', rol: 'empleado', activo: true },
  });

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db: outsiderDb, uid: 'stranger', businessId: 'biz1' }),
    (err) => err.code === 'permission-denied'
  );

  const inactiveDb = createMockFirestore({
    'users/u-inact/businesses/biz1': {
      businessId: 'biz1',
      rol: 'empleado',
      activo: false,
      permissions: { crearMovimientos: true },
    },
    'businesses/biz1': { name: 'Bodega' },
  });

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db: inactiveDb, uid: 'u-inact', businessId: 'biz1' }),
    (err) => err.code === 'permission-denied'
  );

  const deniedPermDb = createMockFirestore({
    'users/u-ro/businesses/biz1': {
      businessId: 'biz1',
      rol: 'cajero',
      activo: true,
      permissions: { crearMovimientos: false },
    },
    'businesses/biz1': { name: 'Bodega' },
  });

  await assert.rejects(
    () => assertVoiceBusinessPermission({ db: deniedPermDb, uid: 'u-ro', businessId: 'biz1' }),
    (err) => err.code === 'permission-denied'
  );
});

test('readVoiceFeatureConfig handles disabled, missing, default 40, and custom voiceDailyLimit', async () => {
  const missingDb = createMockFirestore({});
  const missingCfg = await readVoiceFeatureConfig({ db: missingDb, businessId: 'biz1' });
  assert.equal(missingCfg.enabled, false);
  assert.equal(missingCfg.dailyLimit, 40);

  const disabledDb = createMockFirestore({
    'businesses/biz1/settings/config': {
      voiceTransactionsEnabled: false,
      voiceDailyLimit: 0,
    },
  });
  const disabledCfg = await readVoiceFeatureConfig({ db: disabledDb, businessId: 'biz1' });
  assert.equal(disabledCfg.enabled, false);
  assert.equal(disabledCfg.dailyLimit, 40);

  const invalidLimitDb = createMockFirestore({
    'businesses/biz1/settings/config': {
      voiceTransactionsEnabled: true,
      voiceDailyLimit: 12.5,
    },
  });
  const invalidLimitCfg = await readVoiceFeatureConfig({
    db: invalidLimitDb,
    businessId: 'biz1',
  });
  assert.equal(invalidLimitCfg.enabled, true);
  assert.equal(invalidLimitCfg.dailyLimit, 40);

  const customDb = createMockFirestore({
    'businesses/biz1/settings/config': {
      voiceTransactionsEnabled: true,
      voiceDailyLimit: 75,
    },
  });
  const customCfg = await readVoiceFeatureConfig({ db: customDb, businessId: 'biz1' });
  assert.equal(customCfg.enabled, true);
  assert.equal(customCfg.dailyLimit, 75);
});

test('checkAndConsumeVoiceQuota enforces feature flag, America/Lima dayKey, atomic tx increment, and 40/40 boundary', async () => {
  const fv = createMockFieldValue();

  // Feature flag disabled
  const disabledDb = createMockFirestore({
    'users/u1/businesses/biz1': { rol: 'gerente', activo: true },
    'businesses/biz1': { name: 'Biz 1' },
    'businesses/biz1/settings/config': { voiceTransactionsEnabled: false },
  });

  await assert.rejects(
    () =>
      checkAndConsumeVoiceQuota({
        db: disabledDb,
        uid: 'u1',
        businessId: 'biz1',
        todayStrFn: () => '2026-12-19',
        FieldValueImpl: fv,
      }),
    (err) => err.code === 'failed-precondition'
  );
  assert.equal(disabledDb.getTransactionCount(), 0);

  // Success at 39 -> 40 with America/Lima timezone passed to todayStrFn
  const receivedTimezones = [];
  const okDb = createMockFirestore({
    'users/u1/businesses/biz1': { rol: 'gerente', activo: true },
    'businesses/biz1': { name: 'Biz 1' },
    'businesses/biz1/settings/config': { voiceTransactionsEnabled: true },
    'businesses/biz1/voiceUsage/2026-12-19': { count: 39 },
  });

  const consumed = await checkAndConsumeVoiceQuota({
    db: okDb,
    uid: 'u1',
    businessId: 'biz1',
    todayStrFn: (tz) => {
      receivedTimezones.push(tz);
      return '2026-12-19';
    },
    FieldValueImpl: fv,
  });

  assert.deepEqual(receivedTimezones, ['America/Lima']);
  assert.equal(okDb.getTransactionCount(), 1);
  assert.equal(consumed.dayKey, '2026-12-19');
  assert.equal(consumed.dailyLimit, 40);
  assert.equal(consumed.used, 40);
  assert.equal(consumed.quotaRemaining, 0);

  const savedDoc = okDb._docs.get('businesses/biz1/voiceUsage/2026-12-19');
  assert.equal(savedDoc.count, 40);
  assert.equal(savedDoc.dayKey, '2026-12-19');
  assert.equal(savedDoc.dailyLimit, 40);
  assert.equal(savedDoc.lastUid, 'u1');
  assert.deepEqual(savedDoc.updatedAt, { __op: 'serverTimestamp' });

  // Boundary 40/40 -> resource-exhausted
  await assert.rejects(
    () =>
      reserveVoiceQuota({
        db: okDb,
        businessId: 'biz1',
        dayKey: '2026-12-19',
        dailyLimit: 40,
        uid: 'u1',
        FieldValueImpl: fv,
      }),
    (err) =>
      err.code === 'resource-exhausted' &&
      err.details &&
      err.details.used === 40 &&
      err.details.quotaRemaining === 0 &&
      err.details.dailyLimit === 40
  );
});

test('refundVoiceQuota decrements count, increments refundedCount, and handles errors safely', async () => {
  const fv = createMockFieldValue();
  const db = createMockFirestore({
    'businesses/biz1/voiceUsage/2026-12-19': { count: 10, refundedCount: 1 },
  });

  const okRes = await refundVoiceQuota({
    db,
    businessId: 'biz1',
    dayKey: '2026-12-19',
    FieldValueImpl: fv,
  });
  assert.deepEqual(okRes, { refunded: true });
  const updated = db._docs.get('businesses/biz1/voiceUsage/2026-12-19');
  assert.equal(updated.count, 9);
  assert.equal(updated.refundedCount, 2);

  const failDb = createMockFirestore(
    {},
    {},
    { failSetPath: 'businesses/biz1/voiceUsage/2026-12-19' }
  );
  const failRes = await refundVoiceQuota({
    db: failDb,
    businessId: 'biz1',
    dayKey: '2026-12-19',
    FieldValueImpl: fv,
  });
  assert.equal(failRes.refunded, false);
  assert.match(failRes.error, /Simulated set failure/);

  const missingRes = await refundVoiceQuota({ db, businessId: '', dayKey: '2026-12-19' });
  assert.equal(missingRes.refunded, false);
});

test('loadVoiceBusinessCatalog reuses existing docs, applies all filters, and feeds buildVoiceBusinessContext', async () => {
  const db = createMockFirestore(
    {
      'businesses/biz1': { name: 'Should Not Be Read' },
      'businesses/biz1/settings/config': { voiceTransactionsEnabled: false },
      'businesses/biz1/settings/businessProfile': {
        businessName: 'Panaderia La Espiga',
        ownerSalaryAmount: 2500,
      },
    },
    {
      'businesses/biz1/products': [
        { id: 'p1', data: { description: 'Pan frances', price: 0.5, type: 'PRODUCT' } },
        { id: 'p2', data: { id: 'custom-p2', description: 'Torta', price: 45, type: 'MERCH' } },
        { id: 'p3', data: { description: 'Harina', price: 10, type: 'RAW_MATERIAL' } },
        { id: 'p4', data: { description: 'Viejo', price: 5, type: 'MERCH', isActive: false } },
      ],
      'businesses/biz1/clients': [
        { id: 'c1', data: { name: 'Maria' } },
        { id: 'anonymous-client', data: { name: 'Anonimo' } },
        { id: 'c2', data: { uuid: 'anonymous-client', name: 'Anonimo UUID' } },
        { id: 'c3', data: { id: 'anonymous-client', name: 'Anonimo ID' } },
      ],
      'businesses/biz1/suppliers': [
        { id: 's1', data: { name: 'Molinos Peru' } },
        { id: 's2', data: { name: 'Inactivo SAC', isActive: false } },
      ],
      'businesses/biz1/expenses': [
        { id: 'e1', data: { description: 'Luz', category: 'overhead' } },
        { id: 'e2', data: { description: 'Sueldo panadero', category: 'labor' } },
        { id: 'e3', data: { description: 'Harina compra', category: 'materials' } },
      ],
    }
  );

  const catalog = await loadVoiceBusinessCatalog({
    db,
    businessId: 'biz1',
    existingBusinessData: { name: 'Cached Biz', businessType: 'bakery' },
    existingConfigData: { voiceTransactionsEnabled: true, deliveryPlatforms: [] },
  });

  // Existing business/config docs were reused without reading Firestore
  assert.ok(!db._reads.includes('doc:businesses/biz1'));
  assert.ok(!db._reads.includes('doc:businesses/biz1/settings/config'));
  assert.ok(db._reads.includes('doc:businesses/biz1/settings/businessProfile'));

  assert.equal(catalog.business.name, 'Cached Biz');
  assert.equal(catalog.config.voiceTransactionsEnabled, true);
  assert.equal(catalog.businessProfile.businessName, 'Panaderia La Espiga');
  assert.deepEqual(catalog.products.map((p) => p.id), ['p1', 'custom-p2']);
  assert.deepEqual(catalog.clients.map((c) => c.id), ['c1']);
  assert.deepEqual(catalog.suppliers.map((s) => s.id), ['s1']);
  assert.deepEqual(catalog.expenses.map((e) => e.id), ['e1', 'e2']);

  const ctx = buildVoiceBusinessContext(catalog);
  assert.equal(ctx.stats.productsIncluded, 2);
  assert.equal(ctx.stats.clientsIncluded, 1);
  assert.equal(ctx.stats.suppliersIncluded, 1);
  assert.equal(ctx.stats.expensesIncluded, 2);
});

test('voiceTelemetry excludes sensitive fields, routes log level by status, and updates aggregates safely', async () => {
  const event = buildVoiceTelemetryEvent({
    requestId: 'req-123',
    businessId: 'biz1',
    uid: 'u1',
    dayKey: '2026-12-19',
    modality: 'audio',
    audioDurationSec: 4.5,
    audioBytes: 24576,
    mimeType: 'audio/m4a',
    primaryModel: 'gemini-3.1-flash-lite',
    finalModel: 'gemini-4-hydrogen',
    thinkingLevel: 'low',
    escalated: true,
    escalationReasons: ['low_confidence', 42],
    contextStats: {
      productsTotal: 10,
      productsIncluded: 10,
      truncated: false,
      truncatedSteps: ['none'],
      unexpectedSecret: 'should-be-dropped',
    },
    usage: {
      inputTokens: 1200,
      cachedTokens: 200,
      outputTokens: 150,
      thinkingTokens: 50,
      totalTokens: 1400,
    },
    latencyMs: 920,
    estimatedCostUsd: 0.0042,
    status: 'ok',
    operationsCount: 2,
    unsupportedCount: 0,
    quotaRefunded: false,
    // Attempted leaks that must never appear in the built event
    audioBase64: 'AAAABBBBCCCC',
    transcript: 'Vendi dos panes a Juan',
    userText: 'Vendi dos panes',
    apiKey: 'AIzaSecretKeyValue',
  });

  assert.equal(event.event, 'voice_transaction_processed');
  assert.equal('audioBase64' in event, false);
  assert.equal('transcript' in event, false);
  assert.equal('userText' in event, false);
  assert.equal('apiKey' in event, false);
  assert.deepEqual(event.escalationReasons, ['low_confidence']);
  assert.equal(event.contextStats.productsTotal, 10);
  assert.equal('unexpectedSecret' in event.contextStats, false);
  assert.equal(event.inputTokens, 1200);
  assert.equal(event.totalTokens, 1400);

  const infoCalls = [];
  const errorCalls = [];
  const warnCalls = [];
  const mockLogger = {
    info: (msg, data) => infoCalls.push({ msg, data }),
    error: (msg, data) => errorCalls.push({ msg, data }),
    warn: (msg, data) => warnCalls.push({ msg, data }),
  };

  logVoiceTelemetry(
    {
      ...event,
      audioBase64: 'LEAK_BASE64',
      apiKey: 'LEAK_KEY',
      nested: { transcript: 'LEAK_TRANSCRIPT', okField: 1 },
    },
    { loggerImpl: mockLogger }
  );

  assert.equal(infoCalls.length, 1);
  assert.equal(errorCalls.length, 0);
  assert.equal('audioBase64' in infoCalls[0].data, false);
  assert.equal('apiKey' in infoCalls[0].data, false);
  assert.equal('transcript' in infoCalls[0].data.nested, false);
  assert.equal(infoCalls[0].data.nested.okField, 1);

  logVoiceTelemetry(
    { ...event, status: 'schema_validation_failed' },
    { loggerImpl: mockLogger }
  );
  assert.equal(errorCalls.length, 1);

  // Aggregates
  const fv = createMockFieldValue();
  const db = createMockFirestore({
    'businesses/biz1/voiceUsage/2026-12-19': {
      count: 1,
      totalInputTokens: 100,
      byModality: { audio: 1 },
    },
  });

  const aggRes = await recordVoiceUsageAggregates({
    db,
    businessId: 'biz1',
    dayKey: '2026-12-19',
    event,
    FieldValueImpl: fv,
    loggerImpl: mockLogger,
  });
  assert.deepEqual(aggRes, { updated: true });

  const aggDoc = db._docs.get('businesses/biz1/voiceUsage/2026-12-19');
  assert.equal(aggDoc.count, 1);
  assert.equal(aggDoc.totalInputTokens, 1300);
  assert.equal(aggDoc.totalCachedTokens, 200);
  assert.equal(aggDoc.totalOutputTokens, 150);
  assert.equal(aggDoc.totalThinkingTokens, 50);
  assert.equal(aggDoc.totalEstimatedCostUsd, 0.0042);
  assert.equal(aggDoc.escalatedCount, 1);
  assert.equal(aggDoc.byModality.audio, 2);
  assert.equal(aggDoc.lastFinalModel, 'gemini-4-hydrogen');
  assert.equal(aggDoc.lastEscalated, true);
  assert.deepEqual(aggDoc.lastEscalationReasons, ['low_confidence']);
  assert.equal(aggDoc.lastStatus, 'ok');
  assert.deepEqual(aggDoc.lastRequestAt, { __op: 'serverTimestamp' });

  // Best-effort failure does not throw
  const failDb = createMockFirestore(
    {},
    {},
    { failSetPath: 'businesses/biz1/voiceUsage/2026-12-19' }
  );
  const failAggRes = await recordVoiceUsageAggregates({
    db: failDb,
    businessId: 'biz1',
    dayKey: '2026-12-19',
    event,
    FieldValueImpl: fv,
    loggerImpl: mockLogger,
  });
  assert.equal(failAggRes.updated, false);
  assert.equal(warnCalls.length, 1);
});
