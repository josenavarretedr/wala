import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDeterministicId,
  createTransactionExecutionState,
  ensureCheckpointEntry,
  runIdempotentStep,
} from './transactionIdempotency.js';

const createSequentialIdGenerator = (prefix = 'uuid') => {
  let counter = 0;
  return () => {
    counter += 1;
    return `${prefix}-${counter}`;
  };
};

test('buildDeterministicId genera IDs estables y seguros', () => {
  const idA = buildDeterministicId('Stock Log!', 'tx-1', 0, 'prod-9');
  const idB = buildDeterministicId('Stock Log!', 'tx-1', 0, 'prod-9');
  const idC = buildDeterministicId('Stock Log!', 'tx-1', 1, 'prod-9');

  assert.equal(idA, idB);
  assert.notEqual(idA, idC);
  assert.match(idA, /^stock_log__[0-9a-f]{16}$/);
});

test('createTransactionExecutionState pre-genera todos los UUIDs y respeta expenseId existente', () => {
  const idGen = createSequentialIdGenerator('id');
  const incomeSnapshot = {
    uuid: 'tx-income-1',
    type: 'income',
    items: [
      {
        uuid: 'prod-1',
        composition: [{ productId: 'mat-1' }, { productId: 'mat-2' }],
      },
      { uuid: 'prod-2' },
    ],
    packagingItems: [{ productId: 'pkg-1' }, { productId: 'pkg-1' }],
  };

  const state = createTransactionExecutionState(incomeSnapshot, { idGenerator: idGen });

  assert.equal(state.transactionId, 'tx-income-1');
  assert.ok(state.stockLogsByItemIndex['0'].stockLogUuid);
  assert.ok(state.stockLogsByItemIndex['0'].materialLogUuids['mat-1']);
  assert.ok(state.stockLogsByItemIndex['0'].materialLogUuids['mat-2']);
  assert.ok(state.stockLogsByItemIndex['1'].stockLogUuid);
  assert.ok(state.packagingLogsByProductId['pkg-1'].stockLogUuid);
  assert.equal(Object.keys(state.packagingLogsByProductId).length, 1);
  assert.ok(state.expenseId);
  assert.ok(state.commissionExpenseUuid);
  assert.ok(state.commissionExpenseId);
  assert.ok(state.deliveryExpenseUuid);
  assert.ok(state.deliveryExpenseId);
  assert.equal(state.mainTransactionWritten, false);
  assert.equal(state.commissionWritten, false);
  assert.equal(state.deliveryWritten, false);

  const oldExpenseSnapshot = {
    uuid: 'tx-exp-1',
    type: 'expense',
    category: 'overhead',
    oldOrNewExpense: 'old',
    expenseId: 'existing-exp-42',
  };
  const expState = createTransactionExecutionState(oldExpenseSnapshot, {
    idGenerator: createSequentialIdGenerator('exp'),
  });
  assert.equal(expState.expenseId, 'existing-exp-42');
  assert.equal(expState.expenseLogAdded, false);
});

test('ensureCheckpointEntry reutiliza la misma entrada entre reintentos', () => {
  const map = {};
  const first = ensureCheckpointEntry(map, 'item-0', () => ({ stockLogUuid: 'u-1', done: false }));
  first.done = true;
  const second = ensureCheckpointEntry(map, 'item-0', () => ({ stockLogUuid: 'u-2', done: false }));

  assert.equal(first, second);
  assert.equal(second.stockLogUuid, 'u-1');
  assert.equal(second.done, true);
});

test('Simulación de reintentos x3: ningún stockLog, expense, transacción ni gasto enlazado se duplica', async () => {
  const snapshot = {
    uuid: 'tx-delivery-1',
    type: 'income',
    salesChannel: 'DELIVERY',
    deliveryPlatform: 'whatsapp',
    deliveryCost: 8,
    platformCommissionPct: 20,
    items: [{ uuid: 'prod-A', quantity: 2, price: 25 }],
    packagingItems: [{ productId: 'pkg-box', quantity: 2 }],
  };

  const executionState = createTransactionExecutionState(snapshot, {
    idGenerator: createSequentialIdGenerator('chk'),
  });

  // Fake Firestore collections
  const stockLogs = new Map();
  const productStock = { 'prod-A': 10, 'pkg-box': 20 };
  const transactions = new Map();
  const expenses = new Map();
  const counters = {
    itemStockCalls: 0,
    pkgStockCalls: 0,
    mainTxCalls: 0,
    commissionExpenseCalls: 0,
    commissionTxCalls: 0,
    deliveryExpenseCalls: 0,
    deliveryTxCalls: 0,
  };

  const writeStockLogIdempotent = (productId, logUuid, qty) => {
    if (stockLogs.has(logUuid)) return logUuid;
    stockLogs.set(logUuid, { productId, qty });
    productStock[productId] -= qty;
    return logUuid;
  };

  const runAttempt = async (attempt) => {
    // 1. Item stockLog
    const itemChk = ensureCheckpointEntry(executionState.stockLogsByItemIndex, 0, () => ({
      stockLogUuid: 'fallback-item',
      completed: false,
      result: null,
    }));
    if (!itemChk.completed) {
      counters.itemStockCalls += 1;
      writeStockLogIdempotent('prod-A', itemChk.stockLogUuid, 2);
      itemChk.result = { itemUuid: 'prod-A', stockLogUuid: itemChk.stockLogUuid };
      itemChk.completed = true;
    }

    // 2. Packaging stockLog
    const pkgChk = ensureCheckpointEntry(executionState.packagingLogsByProductId, 'pkg-box', () => ({
      stockLogUuid: 'fallback-pkg',
      completed: false,
      result: null,
    }));
    if (!pkgChk.completed) {
      counters.pkgStockCalls += 1;
      writeStockLogIdempotent('pkg-box', pkgChk.stockLogUuid, 2);
      pkgChk.result = { materialId: 'pkg-box', stockLogUuid: pkgChk.stockLogUuid };
      pkgChk.completed = true;
    }

    // 3. Main transaction (falla en intento 1)
    await runIdempotentStep(executionState, 'mainTransactionWritten', async () => {
      counters.mainTxCalls += 1;
      if (attempt === 1) throw new Error('Simulated timeout writing main transaction');
      transactions.set(snapshot.uuid, { uuid: snapshot.uuid, type: 'income' });
    });

    // 4. Commission linked expense (falla en intento 2 después de escribir expense)
    await runIdempotentStep(executionState, 'commissionExpenseWritten', async () => {
      counters.commissionExpenseCalls += 1;
      expenses.set(executionState.commissionExpenseId, {
        uuid: executionState.commissionExpenseId,
        logId: executionState.commissionLogId,
      });
    });

    await runIdempotentStep(executionState, 'commissionWritten', async () => {
      counters.commissionTxCalls += 1;
      if (attempt === 2) throw new Error('Simulated timeout writing commission transaction');
      transactions.set(executionState.commissionExpenseUuid, {
        uuid: executionState.commissionExpenseUuid,
        type: 'expense',
        isDeliveryCommission: true,
      });
    });

    // 5. Delivery linked expense (se completa en intento 3)
    await runIdempotentStep(executionState, 'deliveryExpenseWritten', async () => {
      counters.deliveryExpenseCalls += 1;
      expenses.set(executionState.deliveryExpenseId, {
        uuid: executionState.deliveryExpenseId,
        logId: executionState.deliveryLogId,
      });
    });

    await runIdempotentStep(executionState, 'deliveryWritten', async () => {
      counters.deliveryTxCalls += 1;
      transactions.set(executionState.deliveryExpenseUuid, {
        uuid: executionState.deliveryExpenseUuid,
        type: 'expense',
        isDeliveryCostExpense: true,
      });
    });
  };

  // Intento 1 falla al escribir transacción principal
  await assert.rejects(() => runAttempt(1), /Simulated timeout writing main transaction/);
  // Intento 2 falla al escribir transacción de comisión
  await assert.rejects(() => runAttempt(2), /Simulated timeout writing commission transaction/);
  // Intento 3 completa con éxito
  await runAttempt(3);

  // Verificaciones de idempotencia estricta
  assert.equal(productStock['prod-A'], 8);
  assert.equal(productStock['pkg-box'], 18);
  assert.equal(stockLogs.size, 2);
  assert.equal(transactions.size, 3);
  assert.equal(expenses.size, 2);

  assert.equal(counters.itemStockCalls, 1);
  assert.equal(counters.pkgStockCalls, 1);
  assert.equal(counters.mainTxCalls, 2);
  assert.equal(counters.commissionExpenseCalls, 1);
  assert.equal(counters.commissionTxCalls, 2);
  assert.equal(counters.deliveryExpenseCalls, 1);
  assert.equal(counters.deliveryTxCalls, 1);
});

test('runIdempotentStep preserva valor cacheado y no oculta errores antes de marcar flag', async () => {
  const state = { expenseWritten: false, expenseId: null };
  let calls = 0;

  await assert.rejects(
    () =>
      runIdempotentStep(
        state,
        'expenseWritten',
        async () => {
          calls += 1;
          throw new Error('transient');
        },
        'expenseId'
      ),
    /transient/
  );
  assert.equal(state.expenseWritten, false);
  assert.equal(calls, 1);

  const created = await runIdempotentStep(
    state,
    'expenseWritten',
    async () => {
      calls += 1;
      return 'exp-999';
    },
    'expenseId'
  );
  assert.equal(created, 'exp-999');
  assert.equal(state.expenseWritten, true);
  assert.equal(state.expenseId, 'exp-999');

  const cached = await runIdempotentStep(
    state,
    'expenseWritten',
    async () => {
      calls += 1;
      return 'exp-should-not-run';
    },
    'expenseId'
  );
  assert.equal(cached, 'exp-999');
  assert.equal(calls, 2);
});
