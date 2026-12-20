import test from 'node:test';
import assert from 'node:assert/strict';
import { useVoiceTransactionHydrator } from './useVoiceTransactionHydrator.js';

const sampleProducts = new Map([
  [
    'prod-ceviche',
    {
      uuid: 'prod-ceviche',
      id: 'prod-ceviche',
      description: 'CEVICHE MERO',
      type: 'PRODUCT',
      unit: 'uni',
      price: 23,
      cost: 10,
      trackStock: false,
      costStructure: { materials: 8, mod: 2, cif: 0 },
    },
  ],
]);

const sampleClients = new Map([
  ['cli-rosa', { id: 'cli-rosa', name: 'ROSA', address: 'Av. Balta 123' }],
]);

const sampleExpenses = new Map([
  [
    'exp-agua',
    {
      id: 'exp-agua',
      description: 'AGUA',
      category: 'overhead',
      subcategory: 'Servicios',
      overheadUsage: 'ADMIN',
    },
  ],
]);

function makeIncomeOp(index = 0, method = 'yape') {
  return {
    operationIndex: index,
    type: 'income',
    sourceFragment: `Vendí 2 ceviches por ${method || 'sin método'}`,
    confidence: 0.99,
    notes: null,
    ambiguities: method
      ? []
      : [
          {
            field: 'payment.method',
            code: 'MISSING_PAYMENT_METHOD',
            message: '¿Cómo te pagaron?',
            suggestedOptions: ['cash', 'yape'],
          },
        ],
    income: {
      items: [
        {
          rawName: 'ceviches mero',
          matchedProductId: 'prod-ceviche',
          matchedProductName: 'CEVICHE MERO',
          matchConfidence: 1,
          isNewProduct: false,
          quantity: 2,
        },
      ],
      salesChannel: 'LOCAL',
      payment: { method, paymentType: 'complete' },
      client: { matchedClientId: 'cli-rosa', matchedClientName: 'ROSA', matchConfidence: 1 },
    },
    expense: null,
    transfer: null,
  };
}

function makeExpenseOp(index = 1, amount = 45, method = 'bank') {
  return {
    operationIndex: index,
    type: 'expense',
    sourceFragment: `Pagué ${amount} de agua`,
    confidence: 0.98,
    notes: null,
    ambiguities: [],
    income: null,
    expense: {
      category: 'overhead',
      description: 'recibo de agua',
      amount,
      matchedExpenseId: 'exp-agua',
      matchedExpenseName: 'AGUA',
      matchConfidence: 1,
      overheadDetails: { overheadUsage: 'ADMIN' },
      payment: { method, paymentType: 'complete' },
      supplier: { matchedSupplierId: 'sup-eps', matchedSupplierName: 'EPSEL', matchConfidence: 1 },
    },
    transfer: null,
  };
}

function makeTransferOp(index = 2, amount = 100) {
  return {
    operationIndex: index,
    type: 'transfer',
    sourceFragment: `Deposité ${amount}`,
    confidence: 0.97,
    notes: null,
    ambiguities: [],
    income: null,
    expense: null,
    transfer: {
      fromAccount: 'cash',
      toAccount: 'bank',
      amount,
    },
  };
}

function baseContext(overrides = {}) {
  return {
    businessId: 'biz-peru',
    businessType: 'PRODUCTION',
    productsById: sampleProducts,
    clientsById: sampleClients,
    expensesById: sampleExpenses,
    dailyBalances: { cash: 200, bank: 200 },
    user: { uid: 'u-1', email: 'test@wala.lat' },
    ...overrides,
  };
}

test('single ready operation submits, hydrates, saves, calls onAfterSave, and transitions to done', async () => {
  const afterSaveCalls = [];
  const batchCalls = [];

  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => ({
        requestId: 'req-1',
        quotaRemaining: 39,
        quotaLimit: 40,
        dayKey: '2026-12-19',
        modelId: 'gemini-3.1-flash-lite',
        finalModel: 'gemini-3.1-flash-lite',
        thinkingLevel: 'low',
        escalated: false,
        latencyMs: 650,
        result: {
          status: 'ok',
          transcript: 'Vendí 2 ceviches por Yape',
          overallConfidence: 0.99,
          operations: [makeIncomeOp(0, 'yape')],
          unsupportedOperations: [],
          globalAmbiguities: [],
        },
      }),
    },
    loadContext: async () => baseContext(),
    createAdapters: async () => ({ mock: true }),
    executeBatch: async (payloads) => {
      batchCalls.push(payloads);
      return {
        success: true,
        total: payloads.length,
        succeededCount: payloads.length,
        failedCount: 0,
        results: payloads.map((p, i) => ({
          index: i,
          success: true,
          transactionId: `tx-${i}`,
          transaction: { uuid: `tx-${i}`, type: p.type, amount: 46 },
          linkedTransactions: [],
        })),
        finalBalances: { cash: 200, bank: 246 },
        finalProductsById: sampleProducts,
      };
    },
    onAfterSave: async (info) => {
      afterSaveCalls.push(info);
    },
  });

  const submitRes = await hydrator.submitVoiceInput({ text: 'Vendí 2 ceviches por Yape' });
  assert.equal(submitRes.ok, true);
  assert.equal(hydrator.status.value, 'review');
  assert.equal(hydrator.quotaRemaining.value, 39);
  assert.equal(hydrator.quotaLimit.value, 40);
  assert.equal(hydrator.readyCount.value, 1);
  assert.equal(hydrator.canConfirmSave.value, true);

  const saveReport = await hydrator.confirmAndSaveSelected();
  assert.equal(saveReport.success, true);
  assert.equal(saveReport.succeededCount, 1);
  assert.equal(batchCalls.length, 1);
  assert.equal(afterSaveCalls.length, 1);
  assert.equal(hydrator.status.value, 'done');
  assert.equal(hydrator.draftItems.value[0].saveStatus, 'saved');
  assert.equal(hydrator.draftItems.value[0].selected, false);
});

test('batch of 3 operations saves sequentially and partial failure retries ONLY the failed item without duplicating saved ones', async () => {
  const executedBatches = [];
  const afterSaveCalls = [];

  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => ({
        requestId: 'req-batch',
        quotaRemaining: 35,
        quotaLimit: 40,
        result: {
          status: 'ok',
          transcript: 'Vendí 2 ceviches, pagué 45 de agua y deposité 100',
          overallConfidence: 0.98,
          operations: [makeIncomeOp(0, 'yape'), makeExpenseOp(1, 45, 'bank'), makeTransferOp(2, 100)],
          unsupportedOperations: [],
          globalAmbiguities: [],
        },
      }),
    },
    loadContext: async () => baseContext(),
    createAdapters: async () => ({ mock: true }),
    executeBatch: async (payloads) => {
      executedBatches.push(payloads.map((p) => p.type));
      // First run: income + expense succeed, transfer fails
      if (executedBatches.length === 1) {
        return {
          success: false,
          total: 3,
          succeededCount: 2,
          failedCount: 1,
          results: [
            {
              index: 0,
              success: true,
              transactionId: 'tx-inc',
              transaction: { uuid: 'tx-inc', type: 'income', amount: 46 },
              linkedTransactions: [],
            },
            {
              index: 1,
              success: true,
              transactionId: 'tx-exp',
              transaction: { uuid: 'tx-exp', type: 'expense', amount: 45 },
              linkedTransactions: [],
            },
            {
              index: 2,
              success: false,
              error: new Error('Firestore timeout'),
            },
          ],
          finalBalances: { cash: 200, bank: 201 },
          finalProductsById: sampleProducts,
        };
      }
      // Second run (retry): ONLY transfer arrives
      return {
        success: true,
        total: payloads.length,
        succeededCount: payloads.length,
        failedCount: 0,
        results: [
          {
            index: 0,
            success: true,
            transactionId: 'tx-tr',
            transaction: { uuid: 'tx-tr', type: 'transfer', amount: 100 },
            linkedTransactions: [],
          },
        ],
        finalBalances: { cash: 100, bank: 301 },
        finalProductsById: sampleProducts,
      };
    },
    onAfterSave: async (info) => {
      afterSaveCalls.push(info.savedResults.map((r) => r.transactionId));
    },
  });

  await hydrator.submitVoiceInput({ text: 'lote 3' });
  assert.equal(hydrator.draftItems.value.length, 3);
  assert.equal(hydrator.canConfirmSave.value, true);

  const firstReport = await hydrator.confirmAndSaveSelected();
  assert.equal(firstReport.success, false);
  assert.equal(firstReport.succeededCount, 2);
  assert.equal(firstReport.failedCount, 1);
  assert.equal(hydrator.status.value, 'review');
  assert.equal(hydrator.hasFailedItems.value, true);
  assert.equal(hydrator.draftItems.value[0].saveStatus, 'saved');
  assert.equal(hydrator.draftItems.value[1].saveStatus, 'saved');
  assert.equal(hydrator.draftItems.value[2].saveStatus, 'failed');
  assert.deepEqual(executedBatches[0], ['income', 'expense', 'transfer']);

  const retryReport = await hydrator.retryFailedItems();
  assert.equal(retryReport.success, true);
  assert.equal(retryReport.succeededCount, 1);
  // CRITICAL: Only the failed transfer was re-executed; saved income/expense were NEVER duplicated.
  assert.deepEqual(executedBatches[1], ['transfer']);
  assert.equal(hydrator.hasFailedItems.value, false);
  assert.equal(hydrator.status.value, 'done');
  assert.deepEqual(afterSaveCalls, [['tx-inc', 'tx-exp'], ['tx-tr']]);
});

test('patchDraftItem transitions needs_input -> ready with ZERO extra Gemini calls', async () => {
  let apiCalls = 0;

  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => {
        apiCalls += 1;
        return {
          requestId: 'req-patch',
          quotaRemaining: 30,
          quotaLimit: 40,
          result: {
            status: 'needs_clarification',
            transcript: 'Vendí 2 ceviches',
            overallConfidence: 0.9,
            operations: [makeIncomeOp(0, null)],
            unsupportedOperations: [],
            globalAmbiguities: [],
          },
        };
      },
    },
    loadContext: async () => baseContext(),
  });

  await hydrator.submitVoiceInput({ text: 'Vendí 2 ceviches' });
  assert.equal(apiCalls, 1);
  assert.equal(hydrator.needsInputCount.value, 1);
  assert.equal(hydrator.canConfirmSave.value, false);

  hydrator.patchDraftItem(0, { paymentMethod: 'cash' });
  assert.equal(apiCalls, 1); // ZERO extra API calls!
  assert.equal(hydrator.needsInputCount.value, 0);
  assert.equal(hydrator.readyCount.value, 1);
  assert.equal(hydrator.canConfirmSave.value, true);
});

test('cumulative batch balance deficit blocks canConfirmSave until item is deselected', async () => {
  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => ({
        requestId: 'req-bal',
        quotaRemaining: 28,
        quotaLimit: 40,
        result: {
          status: 'ok',
          transcript: 'Pagué dos gastos en efectivo',
          overallConfidence: 0.97,
          operations: [makeExpenseOp(0, 80, 'cash'), makeExpenseOp(1, 80, 'cash')],
          unsupportedOperations: [],
          globalAmbiguities: [],
        },
      }),
    },
    loadContext: async () => baseContext({ dailyBalances: { cash: 100, bank: 500 } }),
  });

  await hydrator.submitVoiceInput({ text: 'Dos gastos de 80' });
  // Each expense individually fits in 100, so both are ready, but combined 160 > 100!
  assert.equal(hydrator.readyCount.value, 2);
  assert.equal(hydrator.batchBalanceValidation.value.valid, false);
  assert.equal(hydrator.canConfirmSave.value, false);

  hydrator.toggleDraftSelection(1, false);
  assert.equal(hydrator.batchBalanceValidation.value.valid, true);
  assert.equal(hydrator.canConfirmSave.value, true);
});

test('callable quota error updates quotaRemaining to 0 and sets status to error', async () => {
  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => {
        const err = new Error('Limit hit');
        err.code = 'functions/resource-exhausted';
        err.details = { dayKey: '2026-12-19', dailyLimit: 40, used: 40, quotaRemaining: 0 };
        throw err;
      },
    },
  });

  const res = await hydrator.submitVoiceInput({ text: 'Vendí 1 ceviche' });
  assert.equal(res.ok, false);
  assert.equal(hydrator.status.value, 'error');
  assert.equal(hydrator.quotaRemaining.value, 0);
  assert.equal(hydrator.quotaLimit.value, 40);
  assert.match(hydrator.error.value.userMessage, /40 registros por voz hoy/i);
});

test('openDraftInManualWizard and openUnsupportedInManualWizard delegate properly to wizardNavigator', async () => {
  const navigated = [];

  const hydrator = useVoiceTransactionHydrator({
    businessId: 'biz-peru',
    api: {
      processVoiceTransaction: async () => ({
        requestId: 'req-wiz',
        quotaRemaining: 25,
        quotaLimit: 40,
        result: {
          status: 'ok',
          transcript: 'Vendí 2 ceviches y compré harina',
          overallConfidence: 0.96,
          operations: [makeIncomeOp(0, 'yape')],
          unsupportedOperations: [
            {
              operationIndex: 0,
              reason: 'materials_purchase_manual_only',
              sourceFragment: 'compré 5 kilos de harina por 30 soles',
              summary: 'Compra de harina',
              prefillHint: {
                category: 'materials',
                description: 'Harina',
                estimatedAmount: 30,
                account: 'cash',
              },
            },
          ],
          globalAmbiguities: [],
        },
      }),
    },
    loadContext: async () => baseContext(),
    wizardNavigator: async (wizardState) => {
      navigated.push(wizardState);
    },
  });

  await hydrator.submitVoiceInput({ text: 'Vendí y compré harina' });

  await hydrator.openDraftInManualWizard(0);
  assert.equal(navigated[0].type, 'income');
  assert.equal(navigated[0].targetStepLabel, 'Preview ingreso');
  assert.deepEqual(navigated[0].route.query, { fromVoice: '1' });

  await hydrator.openUnsupportedInManualWizard(0);
  assert.equal(navigated[1].type, 'expense');
  assert.equal(navigated[1].transactionPatch.category, 'materials');
  assert.equal(navigated[1].transactionPatch.amount, 30);
  assert.equal(navigated[1].targetStepLabel, 'Detalles egreso');
  assert.deepEqual(navigated[1].route.query, { fromVoice: '1' });
});
