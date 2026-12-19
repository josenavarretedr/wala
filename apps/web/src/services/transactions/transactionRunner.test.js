import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';
import {
  TransactionValidationError,
  hydrateTransactionPayload,
  executeTransactionPayload,
  executeTransactionBatch,
} from './transactionRunner.js';

/**
 * Crea un generador determinista de IDs para tests repetibles.
 */
function createSeqIdGenerator(prefix = 'id') {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

/**
 * Crea un objeto mock tipo Firestore Timestamp (duck-typed).
 */
function createFakeTimestamp(iso = '2026-12-19T10:00:00.000Z') {
  const date = new Date(iso);
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => new Date(date.getTime()),
    toMillis: () => date.getTime(),
  };
}

/**
 * Clone de prueba que preserva Date y objetos mock tipo Timestamp (con métodos).
 */
function testClone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (typeof value.toDate === 'function' && typeof value.seconds === 'number') return value;
  if (Array.isArray(value)) return value.map(testClone);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = testClone(v);
  }
  return out;
}

/**
 * Crea adapters en memoria con registro detallado de llamadas y hooks de fallo.
 */
function createMockAdapters(seed = {}, hooks = {}) {
  const products = new Map();
  for (const [id, prod] of Object.entries(seed.products || {})) {
    products.set(id, testClone(prod));
  }
  const expenses = new Map();
  for (const [id, exp] of Object.entries(seed.expenses || {})) {
    expenses.set(id, testClone(exp));
  }

  const transactions = new Map();
  const stockLogs = new Map();
  const calls = {
    createTransaction: [],
    createStockLog: [],
    createProductItem: [],
    updateProduct: [],
    createExpenseWithLog: [],
    addLogToExpense: [],
    updateExpenseMetadata: [],
    getProductById: [],
    getExpenseById: [],
    findExpenseByDescription: [],
    updateSupplierMetadata: [],
    trackTransactionCreated: [],
    onExpenseStoreReset: 0,
    traceOps: [],
    chainSteps: [],
    chainFinished: [],
  };

  const adapters = {
    async createTransaction(cleanTx) {
      calls.createTransaction.push(cleanTx);
      if (hooks.onCreateTransaction) {
        await hooks.onCreateTransaction(cleanTx, calls.createTransaction.length);
      }
      transactions.set(cleanTx.uuid, cleanTx);
    },
    async createStockLog(item, typeStockLog = 'sell') {
      const logId = item.stockLogUuid || `log-${calls.createStockLog.length + 1}`;
      calls.createStockLog.push({ item, typeStockLog, logId });
      if (hooks.onCreateStockLog) {
        await hooks.onCreateStockLog(item, typeStockLog, calls.createStockLog.length);
      }
      stockLogs.set(logId, { ...item, typeStockLog, logId });
      return logId;
    },
    async getProductById(productId) {
      calls.getProductById.push(productId);
      const found = products.get(productId);
      return found ? testClone(found) : null;
    },
    async createProductItem(newProduct, materialType) {
      calls.createProductItem.push({ newProduct, materialType });
      products.set(newProduct.uuid, { ...testClone(newProduct), type: materialType });
    },
    async updateProduct(productId, updatedData) {
      calls.updateProduct.push({ productId, updatedData });
      const current = products.get(productId) || { uuid: productId };
      products.set(productId, { ...current, ...testClone(updatedData) });
    },
    async createExpenseWithLog(expenseData, logData) {
      calls.createExpenseWithLog.push({ expenseData, logData });
      if (hooks.onCreateExpenseWithLog) {
        await hooks.onCreateExpenseWithLog(expenseData, logData, calls.createExpenseWithLog.length);
      }
      const id = expenseData.uuid || `exp-${calls.createExpenseWithLog.length}`;
      expenses.set(id, {
        ...testClone(expenseData),
        uuid: id,
        logs: [testClone(logData)],
      });
      return id;
    },
    async addLogToExpense(expenseId, logData) {
      calls.addLogToExpense.push({ expenseId, logData });
      const exp = expenses.get(expenseId) || { uuid: expenseId, logs: [] };
      exp.logs = [...(exp.logs || []), testClone(logData)];
      expenses.set(expenseId, exp);
      return logData.logId;
    },
    async updateExpenseMetadata(expenseId) {
      calls.updateExpenseMetadata.push(expenseId);
    },
    async getExpenseById(expenseId) {
      calls.getExpenseById.push(expenseId);
      const exp = expenses.get(expenseId);
      return exp ? testClone(exp) : null;
    },
    async findExpenseByDescription(description) {
      calls.findExpenseByDescription.push(description);
      for (const [id, exp] of expenses.entries()) {
        if (exp.description === description) {
          return { id, ...testClone(exp) };
        }
      }
      return null;
    },
    createTimestamp: () => createFakeTimestamp(),
    startOperationChain: () => ({
      addStep: async (...args) => {
        calls.chainSteps.push(args);
      },
      finish: async (...args) => {
        calls.chainFinished.push(args);
      },
    }),
    logTransactionOperation: async (...args) => {
      calls.traceOps.push(args);
      return `trace-${calls.traceOps.length}`;
    },
    updateSupplierMetadata: async (supplierId) => {
      calls.updateSupplierMetadata.push(supplierId);
    },
    trackTransactionCreated: (event) => {
      calls.trackTransactionCreated.push(event);
    },
    onExpenseStoreReset: () => {
      calls.onExpenseStoreReset += 1;
    },
  };

  return { adapters, state: { products, expenses, transactions, stockLogs, calls } };
}

describe('transactionRunner - 1. Inmutabilidad', () => {
  it('no muta rawPayload, dailyBalances ni productsById y preserva Date/Timestamp', async () => {
    const fakeTs = createFakeTimestamp('2026-12-19T12:30:00.000Z');
    const createdAtDate = new Date('2026-12-19T12:00:00.000Z');

    const rawPayload = {
      type: 'income',
      account: 'cash',
      salesChannel: 'LOCAL',
      createdAt: createdAtDate,
      externalRef: fakeTs,
      items: [
        {
          selectedProductUuid: 'prod-1',
          description: 'Café Americano',
          quantity: 2,
          price: 10,
          oldOrNewProduct: 'old',
        },
      ],
    };
    const rawSnapshot = JSON.stringify({
      type: rawPayload.type,
      account: rawPayload.account,
      salesChannel: rawPayload.salesChannel,
      createdAt: rawPayload.createdAt.toISOString(),
      items: rawPayload.items,
    });

    const dailyBalances = { cash: 100, bank: 200, expectedFinalCash: 100, expectedFinalBank: 200 };
    const balancesSnapshot = JSON.stringify(dailyBalances);

    const productsById = {
      'prod-1': {
        uuid: 'prod-1',
        description: 'Café Americano',
        type: 'MERCH',
        unit: 'uni',
        price: 10,
        cost: 4,
        stock: 15,
        trackStock: true,
      },
    };
    const productsSnapshot = JSON.stringify(productsById);

    const hydrated = hydrateTransactionPayload(rawPayload, {
      userId: 'u-1',
      businessId: 'biz-1',
      dailyBalances,
      productsById,
      idGenerator: createSeqIdGenerator('imm'),
    });

    assert.equal(hydrated.validation.valid, true);
    assert.equal(hydrated.payload.externalRef, fakeTs);
    assert.equal(typeof hydrated.payload.externalRef.toDate, 'function');
    assert.equal(hydrated.payload.createdAt instanceof Date, true);
    assert.notEqual(hydrated.payload.createdAt, createdAtDate);

    // Verificar que nada de la entrada mutó
    assert.equal(
      JSON.stringify({
        type: rawPayload.type,
        account: rawPayload.account,
        salesChannel: rawPayload.salesChannel,
        createdAt: rawPayload.createdAt.toISOString(),
        items: rawPayload.items,
      }),
      rawSnapshot
    );
    assert.equal(rawPayload.uuid, undefined);
    assert.equal(JSON.stringify(dailyBalances), balancesSnapshot);
    assert.equal(JSON.stringify(productsById), productsSnapshot);
  });
});

describe('transactionRunner - 2. Paridad Firestore por tipo', () => {
  it('income local: presentación, 3 decimales baseQuantity vs 2 en Kardex, costStructure, itemsAndStockLogs y ANONYMOUS_CLIENT_ID', async () => {
    const product = {
      uuid: 'prod-arroz',
      description: 'Arroz Extra',
      type: 'MERCH',
      unit: 'kg',
      price: 5,
      cost: 3,
      costStructure: { materials: 2.5, mod: 0.3, cif: 0.2 },
      stock: 10,
      trackStock: true,
      presentations: [
        {
          id: 'pres-octavo',
          name: 'Octavo (125g)',
          factor: 0.125,
          price: 1,
          usage: ['sell'],
          isBase: false,
          isActive: true,
        },
      ],
    };

    const { adapters, state } = createMockAdapters({ products: { 'prod-arroz': product } });
    const res = await executeTransactionPayload(
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'LOCAL',
        items: [
          {
            selectedProductUuid: 'prod-arroz',
            presentationId: 'pres-octavo',
            quantity: 1,
            price: 1,
            oldOrNewProduct: 'old',
          },
        ],
      },
      {
        businessId: 'biz-1',
        userId: 'u-1',
        productsById: { 'prod-arroz': product },
        adapters,
      },
      { idGenerator: createSeqIdGenerator('inc-loc') }
    );

    assert.equal(res.success, true);
    const tx = res.transaction;
    assert.equal(tx.uuid, res.transactionId);
    assert.equal(tx.id, res.transactionId);
    assert.equal(tx.processingStatus, 'pending');
    assert.equal(tx.statementLine, 'sales_revenue');
    assert.equal(tx.clientId, ANONYMOUS_CLIENT_ID);
    assert.equal(tx.clientName, 'Cliente Anónimo');
    assert.equal(tx.items[0].baseQuantity, 0.125); // 3 decimales en transacción
    assert.deepEqual(tx.items[0].costStructure, {
      materials: 0.31,
      mod: 0.04,
      cif: 0.03,
    });
    assert.equal(tx.itemsAndStockLogs.length, 1);
    assert.equal(state.calls.createStockLog.length, 1);
    assert.equal(state.calls.createStockLog[0].typeStockLog, 'sell');
    assert.equal(state.calls.createStockLog[0].item.quantity, 0.13); // roundStock (2 decimales) en Kardex
    assert.equal(tx.payments.length, 1);
    assert.equal(tx.payments[0].isInitial, true);
    assert.equal(tx.paymentStatus, 'completed');
    assert.equal(tx.totalPaid, 1);
    assert.equal(tx.balance, 0);
  });

  it('income con composición: trackStock=true solo descuenta déficit; trackStock=false descuenta 100% con yieldFactor', async () => {
    const products = {
      harina: {
        uuid: 'harina',
        description: 'Harina',
        type: 'RAW_MATERIAL',
        unit: 'kg',
        cost: 4,
        price: 0,
        stock: 50,
        trackStock: true,
      },
      'torta-stock': {
        uuid: 'torta-stock',
        description: 'Torta Vitrina',
        type: 'PRODUCT',
        unit: 'uni',
        cost: 10,
        price: 30,
        stock: 2,
        trackStock: true,
        composition: [{ productId: 'harina', description: 'Harina', quantity: 1, yieldFactor: 80 }],
      },
      'menu-al-momento': {
        uuid: 'menu-al-momento',
        description: 'Menú del Día',
        type: 'PRODUCT',
        unit: 'uni',
        cost: 8,
        price: 20,
        stock: 0,
        trackStock: false,
        composition: [{ productId: 'harina', description: 'Harina', quantity: 0.5, yieldFactor: 50 }],
      },
    };

    const { adapters, state } = createMockAdapters({ products });
    const res = await executeTransactionPayload(
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'LOCAL',
        items: [
          {
            selectedProductUuid: 'torta-stock',
            quantity: 5, // stock=2 -> déficit=3 -> 3 * (1/0.8) = 3.75 kg
            price: 30,
            oldOrNewProduct: 'old',
            proceedAnyway: true,
          },
          {
            selectedProductUuid: 'menu-al-momento',
            quantity: 4, // trackStock=false -> 100%=4 -> 4 * (0.5/0.5) = 4 kg
            price: 20,
            oldOrNewProduct: 'old',
          },
        ],
      },
      { businessId: 'biz-1', userId: 'u-1', productsById: products, adapters },
      { idGenerator: createSeqIdGenerator('comp') }
    );

    assert.equal(res.success, true);
    const prodOutLogs = state.calls.createStockLog.filter((c) => c.typeStockLog === 'production_out');
    assert.equal(prodOutLogs.length, 2);
    const tortaMatLog = res.transaction.itemsAndStockLogs[0].materialStockLogs[0];
    const menuMatLog = res.transaction.itemsAndStockLogs[1].materialStockLogs[0];
    assert.equal(tortaMatLog.quantityUsed, 3.75);
    assert.equal(menuMatLog.quantityUsed, 4);
  });

  it('income DELIVERY Rappi: empaques, comisión solo sobre itemsTotal y gasto enlazado isDeliveryCommission', async () => {
    const products = {
      envase: {
        uuid: 'envase',
        description: 'Taper Kraft',
        type: 'RAW_MATERIAL',
        unit: 'uni',
        cost: 1.5,
        price: 0,
        stock: 100,
        trackStock: true,
      },
      burger: {
        uuid: 'burger',
        description: 'Hamburguesa',
        type: 'PRODUCT',
        unit: 'uni',
        cost: 10,
        price: 50,
        stock: 10,
        trackStock: true,
        deliveryConfig: {
          packaging: [
            { productId: 'envase', description: 'Taper Kraft', quantity: 1, unit: 'uni', costPerUnit: 2 },
          ],
        },
      },
    };

    const { adapters, state } = createMockAdapters({ products });
    const res = await executeTransactionPayload(
      {
        type: 'income',
        account: 'bank',
        salesChannel: 'DELIVERY',
        deliveryPlatform: 'rappi',
        clientId: 'cli-1',
        clientName: 'Ana Pérez',
        deliveryAddress: 'Av. Larco 123',
        items: [{ selectedProductUuid: 'burger', quantity: 2, price: 50, oldOrNewProduct: 'old' }],
      },
      { businessId: 'biz-1', userId: 'u-1', productsById: products, adapters },
      { idGenerator: createSeqIdGenerator('rappi') }
    );

    assert.equal(res.success, true);
    // itemsTotal = 100, packagingCost = 4, total = 104, comisión 30% SOLO sobre 100 = 30
    assert.equal(res.transaction.packagingCost, 4);
    assert.equal(res.transaction.amount, 104);
    assert.equal(res.transaction.platformCommissionPct, 30);
    assert.equal(res.transaction.platformCommissionAmount, 30);
    assert.equal(res.transaction.packagingStockLogs.length, 1);
    assert.equal(res.transaction.packagingStockLogs[0].quantityUsed, 2);

    assert.equal(res.linkedTransactions.length, 1);
    const commTx = res.linkedTransactions[0];
    assert.equal(commTx.isDeliveryCommission, true);
    assert.equal(commTx.amount, 30);
    assert.equal(commTx.relatedTransactionId, res.transactionId);
    assert.equal(commTx.statementLine, 'opex_sales');
    assert.equal(commTx.description, 'Comisión Rappi');
    assert.equal(state.calls.createTransaction.length, 2);
    assert.equal(state.calls.createExpenseWithLog.length, 1);
  });

  it('income DELIVERY WhatsApp: isDeliveryFree=false suma al total; isDeliveryFree=true NO suma pero igual crea isDeliveryCostExpense', async () => {
    const product = {
      uuid: 'pizza',
      description: 'Pizza Familiar',
      type: 'PRODUCT',
      unit: 'uni',
      cost: 18,
      price: 40,
      stock: 10,
      trackStock: true,
    };

    // Caso 1: isDeliveryFree = false
    const mock1 = createMockAdapters({ products: { pizza: product } });
    const resPaid = await executeTransactionPayload(
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'DELIVERY',
        deliveryPlatform: 'whatsapp',
        deliveryCost: 8,
        isDeliveryFree: false,
        clientId: 'cli-1',
        clientName: 'Luis',
        deliveryAddress: 'Jr. Sol 45',
        items: [{ selectedProductUuid: 'pizza', quantity: 1, price: 40, oldOrNewProduct: 'old' }],
      },
      { businessId: 'biz-1', userId: 'u-1', productsById: { pizza: product }, adapters: mock1.adapters },
      { idGenerator: createSeqIdGenerator('wa-paid') }
    );

    assert.equal(resPaid.transaction.amount, 48);
    assert.equal(resPaid.transaction.platformCommissionAmount, 0);
    assert.equal(resPaid.linkedTransactions.length, 1);
    assert.equal(resPaid.linkedTransactions[0].isDeliveryCostExpense, true);
    assert.equal(resPaid.linkedTransactions[0].overheadUsage, 'LOGISTICS');
    assert.equal(resPaid.linkedTransactions[0].amount, 8);

    // Caso 2: isDeliveryFree = true (se reusa expense si existiera en mismo repo)
    const mock2 = createMockAdapters({
      products: { pizza: product },
      expenses: {
        'exp-deliv-existing': {
          uuid: 'exp-deliv-existing',
          description: 'Pago de Delivery (Logística)',
          category: 'overhead',
          subcategory: 'delivery_cost',
          bucket: 'OVERHEAD',
          overheadUsage: 'LOGISTICS',
        },
      },
    });
    const resFree = await executeTransactionPayload(
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'DELIVERY',
        deliveryPlatform: 'whatsapp',
        deliveryCost: 10,
        isDeliveryFree: true,
        clientId: 'cli-1',
        clientName: 'Luis',
        deliveryAddress: 'Jr. Sol 45',
        items: [{ selectedProductUuid: 'pizza', quantity: 1, price: 40, oldOrNewProduct: 'old' }],
      },
      { businessId: 'biz-1', userId: 'u-1', productsById: { pizza: product }, adapters: mock2.adapters },
      { idGenerator: createSeqIdGenerator('wa-free') }
    );

    assert.equal(resFree.transaction.amount, 40); // No se cobra al cliente
    assert.equal(resFree.linkedTransactions.length, 1);
    assert.equal(resFree.linkedTransactions[0].isDeliveryCostExpense, true);
    assert.equal(resFree.linkedTransactions[0].amount, 10);
    assert.equal(resFree.linkedTransactions[0].expenseId, 'exp-deliv-existing');
    assert.equal(mock2.state.calls.addLogToExpense.length, 1);
    assert.equal(mock2.state.calls.createExpenseWithLog.length, 0);
  });

  it('income SPOT cooperativa_agricola (> 700)', async () => {
    const { adapters } = createMockAdapters();
    const res = await executeTransactionPayload(
      {
        type: 'income',
        account: 'bank',
        salesChannel: 'LOCAL',
        items: [
          {
            description: 'Café Pergamino',
            quantity: 100,
            price: 10,
            cost: 7,
            oldOrNewProduct: 'new',
            type: 'MERCH',
            unit: 'kg',
          },
        ],
      },
      {
        businessId: 'coop-1',
        userId: 'u-1',
        industry: 'cooperativa_agricola',
        adapters,
      },
      { idGenerator: createSeqIdGenerator('spot') }
    );

    assert.equal(res.transaction.amount, 1000);
    assert.equal(res.transaction.isSubjectToDetraction, true);
    assert.equal(res.transaction.detractionRate, 1.5);
    assert.equal(res.transaction.detractionAmount, 15);
    assert.equal(res.transaction.netAmount, 985);
    assert.equal(res.transaction.detractionAccount, 'detraction');
  });

  it('expense/materials: auto old->new, presentación al vuelo, stockLog buy base y materialItemsAndStockLogs', async () => {
    const existingAzucar = {
      uuid: 'azucar-1',
      description: 'Azúcar Rubia',
      type: 'RAW_MATERIAL',
      unit: 'kg',
      cost: 3,
      stock: 5,
      trackStock: true,
      presentations: [],
    };
    const { adapters, state } = createMockAdapters({
      products: { 'azucar-1': existingAzucar },
    });

    const res = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'materials',
        account: 'cash',
        supplierId: 'sup-1',
        supplierName: 'Distribuidora Sur',
        materialItems: [
          {
            // Marcado como old pero no existe -> auto-convierte a new
            selectedProductUuid: 'missing-old-mat',
            description: 'Cacao en Polvo',
            oldOrNewProduct: 'old',
            productType: 'RAW_MATERIAL',
            unit: 'kg',
            quantity: 2,
            cost: 20,
          },
          {
            // Presentación al vuelo sobre producto existente
            selectedProductUuid: 'azucar-1',
            description: 'Azúcar Rubia',
            oldOrNewProduct: 'old',
            productType: 'RAW_MATERIAL',
            unit: 'kg',
            quantity: 1,
            cost: 175,
            isCustomPackage: true,
            presentationName: 'Saco 50kg',
            conversionFactor: 50,
          },
        ],
      },
      {
        businessId: 'biz-1',
        userId: 'u-1',
        businessType: 'RESTAURANT',
        productsById: { 'azucar-1': existingAzucar },
        adapters,
      },
      { idGenerator: createSeqIdGenerator('mat') }
    );

    assert.equal(res.success, true);
    assert.equal(res.transaction.amount, 215); // 2*20 + 1*175
    assert.equal(res.transaction.bucket, 'DIRECT_MATERIAL');
    assert.equal(res.transaction.oldOrNewExpense, 'new');
    assert.equal(res.transaction.statementLine, 'cogs_materials');
    assert.equal(res.transaction.materialItemsAndStockLogs.length, 2);

    // Verifica auto-conversión a new y creación del producto con stock inicial 0
    assert.equal(state.calls.createProductItem.length, 1);
    assert.equal(state.calls.createProductItem[0].newProduct.uuid, 'missing-old-mat');
    assert.equal(state.calls.createProductItem[0].newProduct.stock, 0);

    // Verifica presentación al vuelo guardada en azucar-1
    assert.equal(state.calls.updateProduct.length, 1);
    assert.equal(state.calls.updateProduct[0].productId, 'azucar-1');
    assert.equal(state.calls.updateProduct[0].updatedData.hasPresentations, true);
    assert.equal(
      state.calls.updateProduct[0].updatedData.presentations.some((p) => p.name === 'Saco 50kg'),
      true
    );

    // StockLogs 'buy' en unidad base
    const buyLogs = state.calls.createStockLog.filter((c) => c.typeStockLog === 'buy');
    assert.equal(buyLogs.length, 2);
    const azucarBuy = buyLogs.find((c) => c.item.productId === 'azucar-1');
    assert.equal(azucarBuy.item.quantity, 50);
    assert.equal(azucarBuy.item.cost, 3.5);
  });

  it('expense/labor: new, old heredando clasificación, y owner_salary', async () => {
    const { adapters, state } = createMockAdapters({
      expenses: {
        'exp-labor-old': {
          uuid: 'exp-labor-old',
          description: 'Pago Panadero',
          category: 'labor',
          paylabor: 'PRODUCTION_SUPPORT',
          bucket: 'DIRECT_LABOR',
          statementLine: 'cogs_labor',
          subcategory: null,
        },
      },
    });

    // 1. Labor new
    const resNew = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'labor',
        description: 'Cajero turno mañana',
        amount: 1200,
        paylabor: 'ADMIN_SUPPORT',
        account: 'bank',
        supplierId: 'sup-emp-1',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'RETAIL', adapters },
      { idGenerator: createSeqIdGenerator('lab-n') }
    );
    assert.equal(resNew.transaction.bucket, 'OVERHEAD');
    assert.equal(resNew.transaction.statementLine, 'opex_fixed');

    // 2. Labor old heredando clasificación
    const resOld = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'labor',
        oldOrNewExpense: 'old',
        expenseId: 'exp-labor-old',
        description: 'Pago Panadero',
        amount: 1500,
        account: 'cash',
        supplierId: 'sup-emp-2',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'BAKERY', adapters },
      { idGenerator: createSeqIdGenerator('lab-o') }
    );
    assert.equal(resOld.transaction.paylabor, 'PRODUCTION_SUPPORT');
    assert.equal(resOld.transaction.bucket, 'DIRECT_LABOR');
    assert.equal(resOld.transaction.statementLine, 'cogs_labor');
    assert.equal(state.calls.addLogToExpense.length, 1);
    assert.equal(state.calls.updateExpenseMetadata.length, 1);

    // 3. owner_salary (sin supplierId obligatorio)
    const resOwner = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'labor',
        recipient: 'owner_salary',
        amount: 2500,
        paylabor: 'ADMIN_SUPPORT',
        account: 'bank',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'RETAIL', adapters },
      { idGenerator: createSeqIdGenerator('lab-own') }
    );
    assert.equal(resOwner.transaction.subcategory, 'owner_salary');
    assert.equal(resOwner.transaction.expensePreset, 'owner_salary');
    assert.equal(resOwner.transaction.description, 'Salario del dueño');
    assert.equal(resOwner.transaction.statementLine, 'opex_fixed');
  });

  it('expense/overhead: PRODUCE, ADMIN, MIXED splits y clasificación regex "Luz del Sur"', async () => {
    const { adapters } = createMockAdapters();

    const resProduce = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'overhead',
        description: 'Gas para horno',
        amount: 100,
        overheadUsage: 'PRODUCE',
        account: 'cash',
        supplierId: 'sup-1',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'BAKERY', adapters },
      { idGenerator: createSeqIdGenerator('ov-p') }
    );
    assert.equal(resProduce.transaction.bucket, 'MANUFACTURING_OH');
    assert.equal(resProduce.transaction.statementLine, 'cogs_cif');

    const resAdmin = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'overhead',
        description: 'Luz del Sur',
        amount: 200,
        overheadUsage: 'ADMIN',
        account: 'bank',
        supplierId: 'sup-2',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'BAKERY', adapters },
      { idGenerator: createSeqIdGenerator('ov-a') }
    );
    assert.equal(resAdmin.transaction.bucket, 'OVERHEAD');
    assert.equal(resAdmin.transaction.statementLine, 'opex_fixed');
    assert.equal(resAdmin.transaction.subcategory, 'Servicios Básicos');

    const resMixed = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'overhead',
        description: 'Luz del Sur',
        amount: 300,
        overheadUsage: 'MIXED',
        produceAmount: 180,
        account: 'bank',
        supplierId: 'sup-2',
      },
      { businessId: 'biz-1', userId: 'u-1', businessType: 'BAKERY', adapters },
      { idGenerator: createSeqIdGenerator('ov-m') }
    );
    assert.equal(resMixed.transaction.bucket, null);
    assert.equal(resMixed.transaction.statementLine, 'mixed');
    assert.equal(resMixed.transaction.subcategory, 'Servicios Básicos');
    assert.equal(resMixed.transaction.splits.length, 2);
    assert.equal(resMixed.transaction.splits[0].amount, 180);
    assert.equal(resMixed.transaction.splits[1].amount, 120);
  });

  it('expense/owner_draw y transfer', async () => {
    const { adapters, state } = createMockAdapters();

    const resDraw = await executeTransactionPayload(
      {
        type: 'expense',
        category: 'owner_draw',
        withdrawalReason: 'Gastos personales',
        amount: 150,
        account: 'cash',
      },
      { businessId: 'biz-1', userId: 'u-1', adapters },
      { idGenerator: createSeqIdGenerator('draw') }
    );
    assert.equal(resDraw.transaction.subcategory, 'personal_withdrawal');
    assert.equal(resDraw.transaction.statementLine, 'owner_draw');
    assert.equal(resDraw.transaction.description, 'Retiro personal: Gastos personales');

    const resTransfer = await executeTransactionPayload(
      {
        type: 'transfer',
        fromAccount: 'cash',
        toAccount: 'bank',
        amount: 400,
        notes: 'Depósito en banco',
      },
      {
        businessId: 'biz-1',
        userId: 'u-1',
        dailyBalances: { cash: 500, bank: 100 },
        adapters,
      },
      { idGenerator: createSeqIdGenerator('trf') }
    );
    assert.equal(resTransfer.transaction.account, null);
    assert.equal(resTransfer.transaction.statementLine, 'other');
    assert.equal(resTransfer.transaction.payments, undefined);
    assert.equal(state.calls.createTransaction.length, 2);
    assert.equal(state.calls.createExpenseWithLog.length, 1); // Solo owner_draw
  });
});

describe('transactionRunner - 3. Validación estricta (0 escrituras)', () => {
  it('rechaza delivery sin cliente real/dirección', async () => {
    const { adapters, state } = createMockAdapters();
    await assert.rejects(
      () =>
        executeTransactionPayload(
          {
            type: 'income',
            account: 'cash',
            salesChannel: 'DELIVERY',
            deliveryPlatform: 'rappi',
            items: [{ description: 'Pollo', quantity: 1, price: 25, oldOrNewProduct: 'new' }],
          },
          { businessId: 'biz-1', userId: 'u-1', adapters }
        ),
      (err) => err instanceof TransactionValidationError && err.code === 'VALIDATION_ERROR'
    );
    assert.equal(state.calls.createTransaction.length, 0);
    assert.equal(state.calls.createStockLog.length, 0);
  });

  it('rechaza gasto sin proveedor requerido y egreso con saldo insuficiente', async () => {
    const { adapters, state } = createMockAdapters();
    await assert.rejects(
      () =>
        executeTransactionPayload(
          {
            type: 'expense',
            category: 'overhead',
            description: 'Alquiler',
            amount: 500,
            overheadUsage: 'ADMIN',
            account: 'cash',
          },
          { businessId: 'biz-1', userId: 'u-1', adapters }
        ),
      (err) =>
        err instanceof TransactionValidationError &&
        err.missingFields.includes('supplierId')
    );

    await assert.rejects(
      () =>
        executeTransactionPayload(
          {
            type: 'expense',
            category: 'overhead',
            description: 'Alquiler',
            amount: 500,
            overheadUsage: 'ADMIN',
            account: 'cash',
            supplierId: 'sup-1',
          },
          {
            businessId: 'biz-1',
            userId: 'u-1',
            dailyBalances: { cash: 100, bank: 0 },
            adapters,
          }
        ),
      (err) =>
        err instanceof TransactionValidationError &&
        err.code === 'VALIDATION_ERROR'
    );

    assert.equal(state.calls.createTransaction.length, 0);
    assert.equal(state.calls.createExpenseWithLog.length, 0);
  });

  it('rechaza transferencia sobre saldo o misma cuenta', async () => {
    const { adapters, state } = createMockAdapters();
    await assert.rejects(
      () =>
        executeTransactionPayload(
          { type: 'transfer', fromAccount: 'cash', toAccount: 'cash', amount: 50 },
          { businessId: 'biz-1', userId: 'u-1', dailyBalances: { cash: 100, bank: 100 }, adapters }
        ),
      (err) => err instanceof TransactionValidationError
    );

    await assert.rejects(
      () =>
        executeTransactionPayload(
          { type: 'transfer', fromAccount: 'cash', toAccount: 'bank', amount: 250 },
          { businessId: 'biz-1', userId: 'u-1', dailyBalances: { cash: 100, bank: 100 }, adapters }
        ),
      (err) => err instanceof TransactionValidationError
    );
    assert.equal(state.calls.createTransaction.length, 0);
  });

  it('rechaza venta con margen bloqueado por política', async () => {
    const product = {
      uuid: 'prod-m',
      description: 'Zapatillas',
      type: 'MERCH',
      unit: 'uni',
      cost: 100,
      price: 150,
      stock: 5,
      trackStock: true,
    };
    const { adapters, state } = createMockAdapters({ products: { 'prod-m': product } });
    await assert.rejects(
      () =>
        executeTransactionPayload(
          {
            type: 'income',
            account: 'cash',
            salesChannel: 'LOCAL',
            items: [{ selectedProductUuid: 'prod-m', quantity: 1, price: 80, oldOrNewProduct: 'old' }],
          },
          {
            businessId: 'biz-1',
            userId: 'u-1',
            productsById: { 'prod-m': product },
            pricingPolicy: { minMarginPct: 20, belowFloorAction: 'block', allowBelowCost: false },
            adapters,
          }
        ),
      (err) => err instanceof TransactionValidationError
    );
    assert.equal(state.calls.createTransaction.length, 0);
    assert.equal(state.calls.createStockLog.length, 0);
  });
});

describe('transactionRunner - 4. Idempotencia con fallos intermedios (reintentos x3)', () => {
  it('fallo antes de createTransaction principal y fallo en gasto enlazado post-createTransaction no duplican registros', async () => {
    const products = {
      p1: {
        uuid: 'p1',
        description: 'Combo Pollo',
        type: 'PRODUCT',
        unit: 'uni',
        cost: 12,
        price: 50,
        stock: 10,
        trackStock: true,
      },
    };

    const payload = {
      type: 'income',
      account: 'bank',
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'rappi',
      clientId: 'cli-1',
      clientName: 'María',
      deliveryAddress: 'Calle Lima 99',
      items: [{ selectedProductUuid: 'p1', quantity: 2, price: 50, oldOrNewProduct: 'old' }],
    };

    const { adapters: adapters2, state: state2 } = createMockAdapters(
      { products },
      {
        async onCreateTransaction(cleanTx) {
          if (!cleanTx.isDeliveryCommission) {
            if (state2.calls.createTransaction.length === 1) {
              throw new Error('Fallo antes de tx principal');
            }
          } else {
            const commTries = state2.calls.createTransaction.filter(
              (t) => t.isDeliveryCommission
            ).length;
            if (commTries === 1) {
              throw new Error('Fallo en tx enlazada');
            }
          }
        },
      }
    );

    const hydrated = hydrateTransactionPayload(payload, {
      businessId: 'biz-1',
      userId: 'u-1',
      productsById: products,
      idGenerator: createSeqIdGenerator('idem-shared'),
    });
    const { createTransactionExecutionState } = await import('../../domain/transactions/index.js');
    const checkpoint = createTransactionExecutionState(hydrated.payload, {
      idGenerator: createSeqIdGenerator('chk'),
    });

    const ctx2 = { businessId: 'biz-1', userId: 'u-1', productsById: products, adapters: adapters2 };

    // Intento 1: falla en main tx
    await assert.rejects(
      () => executeTransactionPayload(hydrated.payload, ctx2, { checkpoint, skipHydration: true }),
      /Fallo antes de tx principal/
    );
    assert.equal(state2.calls.createStockLog.length, 1);

    // Intento 2: main tx OK, falla en tx enlazada de comisión
    await assert.rejects(
      () => executeTransactionPayload(hydrated.payload, ctx2, { checkpoint, skipHydration: true }),
      /Fallo en tx enlazada/
    );
    assert.equal(state2.calls.createStockLog.length, 1); // NO se duplicó stockLog
    assert.equal(state2.calls.createExpenseWithLog.length, 1); // Expense de comisión creado 1 vez

    // Intento 3: éxito total sin duplicar nada
    const finalRes = await executeTransactionPayload(hydrated.payload, ctx2, {
      checkpoint,
      skipHydration: true,
    });
    assert.equal(finalRes.success, true);
    assert.equal(state2.calls.createStockLog.length, 1);
    assert.equal(state2.calls.createExpenseWithLog.length, 1);
    assert.equal(state2.transactions.size, 2); // 1 principal + 1 comisión enlazada
    assert.equal(finalRes.linkedTransactions.length, 1);
  });
});

describe('transactionRunner - 5. executeTransactionBatch secuencial', () => {
  it('propaga efectivo (income -> expense -> transfer) y stock/CPP secuencialmente sin mutar inputs', async () => {
    const initialBalances = { cash: 0, bank: 0, expectedFinalCash: 0, expectedFinalBank: 0 };
    const initialProducts = new Map([
      [
        'prod-pollo',
        {
          uuid: 'prod-pollo',
          description: 'Pollo a la Brasa',
          type: 'MERCH',
          unit: 'uni',
          price: 60,
          cost: 20,
          stock: 5,
          trackStock: true,
        },
      ],
      [
        'mat-papa',
        {
          uuid: 'mat-papa',
          description: 'Papa Amarilla',
          type: 'RAW_MATERIAL',
          unit: 'kg',
          price: 0,
          cost: 2,
          stock: 10,
          trackStock: true,
        },
      ],
    ]);

    const { adapters } = createMockAdapters({
      products: Object.fromEntries(initialProducts.entries()),
    });

    const batch = await executeTransactionBatch(
      [
        // #1 Venta en efectivo: +120 cash, -2 stock prod-pollo (queda 3)
        {
          type: 'income',
          account: 'cash',
          salesChannel: 'LOCAL',
          items: [{ selectedProductUuid: 'prod-pollo', quantity: 2, price: 60, oldOrNewProduct: 'old' }],
        },
        // #2 Compra de papa con el efectivo generado por #1: -40 cash, +10 kg mat-papa a S/4 (CPP = (10*2+10*4)/20 = 3)
        {
          type: 'expense',
          category: 'materials',
          account: 'cash',
          supplierId: 'sup-1',
          supplierName: 'Mercado Central',
          materialItems: [
            {
              selectedProductUuid: 'mat-papa',
              description: 'Papa Amarilla',
              oldOrNewProduct: 'old',
              productType: 'RAW_MATERIAL',
              unit: 'kg',
              quantity: 10,
              cost: 4,
            },
          ],
        },
        // #3 Transferencia cash -> bank usando saldo restante (80 cash)
        {
          type: 'transfer',
          fromAccount: 'cash',
          toAccount: 'bank',
          amount: 50,
        },
      ],
      {
        businessId: 'biz-1',
        userId: 'u-1',
        dailyBalances: initialBalances,
        productsById: initialProducts,
        adapters,
      },
      { idGenerator: createSeqIdGenerator('batch') }
    );

    assert.equal(batch.success, true);
    assert.equal(batch.succeededCount, 3);
    assert.equal(batch.failedCount, 0);
    assert.equal(batch.finalBalances.cash, 30);
    assert.equal(batch.finalBalances.expectedFinalCash, 30);
    assert.equal(batch.finalBalances.bank, 50);
    assert.equal(batch.finalBalances.expectedFinalBank, 50);

    // Stock y CPP actualizados en finalProductsById
    assert.equal(batch.finalProductsById.get('prod-pollo').stock, 3);
    assert.equal(batch.finalProductsById.get('mat-papa').stock, 20);
    assert.equal(batch.finalProductsById.get('mat-papa').cost, 3);

    // Inputs originales intactos
    assert.equal(initialBalances.cash, 0);
    assert.equal(initialBalances.bank, 0);
    assert.equal(initialProducts.get('prod-pollo').stock, 5);
    assert.equal(initialProducts.get('mat-papa').stock, 10);
    assert.equal(initialProducts.get('mat-papa').cost, 2);
  });

  it('respeta stopOnError: false vs stopOnError: true', async () => {
    const { adapters } = createMockAdapters();
    const payloads = [
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'LOCAL',
        items: [{ description: 'Item A', quantity: 1, price: 20, oldOrNewProduct: 'new' }],
      },
      {
        // Inválida: delivery sin cliente ni dirección
        type: 'income',
        account: 'cash',
        salesChannel: 'DELIVERY',
        deliveryPlatform: 'rappi',
        items: [{ description: 'Item B', quantity: 1, price: 20, oldOrNewProduct: 'new' }],
      },
      {
        type: 'income',
        account: 'cash',
        salesChannel: 'LOCAL',
        items: [{ description: 'Item C', quantity: 1, price: 30, oldOrNewProduct: 'new' }],
      },
    ];

    const resContinue = await executeTransactionBatch(
      payloads,
      { businessId: 'biz-1', userId: 'u-1', dailyBalances: { cash: 0, bank: 0 }, adapters },
      { stopOnError: false, idGenerator: createSeqIdGenerator('cont') }
    );
    assert.equal(resContinue.success, false);
    assert.equal(resContinue.total, 3);
    assert.equal(resContinue.succeededCount, 2);
    assert.equal(resContinue.failedCount, 1);
    assert.equal(resContinue.finalBalances.cash, 50);

    const { adapters: adaptersStop } = createMockAdapters();
    const resStop = await executeTransactionBatch(
      payloads,
      { businessId: 'biz-1', userId: 'u-1', dailyBalances: { cash: 0, bank: 0 }, adapters: adaptersStop },
      { stopOnError: true, idGenerator: createSeqIdGenerator('stop') }
    );
    assert.equal(resStop.success, false);
    assert.equal(resStop.results.length, 2);
    assert.equal(resStop.succeededCount, 1);
    assert.equal(resStop.failedCount, 1);
    assert.equal(resStop.finalBalances.cash, 20);
  });
});
