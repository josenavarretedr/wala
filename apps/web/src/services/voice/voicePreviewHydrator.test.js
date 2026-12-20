import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapVoiceOperationToRawPayload,
  previewVoiceTransactions,
  evaluateVoiceDraftItem,
  validateVoiceBatchBalances,
  applyInlinePatchAndRehydrate,
} from './voicePreviewHydrator.js';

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
  [
    'cli-rosa',
    {
      id: 'cli-rosa',
      name: 'ROSA',
      address: 'Av. Balta 123',
    },
  ],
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

test('previewVoiceTransactions hydrates income + overhead expense + transfer using Phase 0 rules', () => {
  const voiceResult = {
    schemaVersion: '1.0',
    status: 'ok',
    transcript: 'Vendí 2 ceviches mero a Rosa por Yape, pagué 45 de agua con Yape y deposité 100',
    overallConfidence: 0.98,
    operations: [
      {
        operationIndex: 0,
        type: 'income',
        sourceFragment: 'Vendí 2 ceviches mero a Rosa por Yape',
        confidence: 1,
        notes: null,
        ambiguities: [],
        income: {
          items: [
            {
              rawName: 'ceviches mero',
              matchedProductId: 'prod-ceviche',
              matchedProductName: 'CEVICHE MERO',
              matchConfidence: 1,
              isNewProduct: false,
              productType: 'PRODUCT',
              quantity: 2,
              unit: null,
              presentationId: null,
              presentationName: null,
              variantId: null,
              variantLabel: null,
              unitPrice: null,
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
            method: 'yape',
            paymentType: 'complete',
            partialAmount: null,
            promisedPaymentDate: null,
          },
          client: {
            rawName: 'Rosa',
            matchedClientId: 'cli-rosa',
            matchedClientName: 'ROSA',
            matchConfidence: 1,
          },
        },
        expense: null,
        transfer: null,
      },
      {
        operationIndex: 1,
        type: 'expense',
        sourceFragment: 'pagué 45 de agua con Yape',
        confidence: 1,
        notes: 'Pagado con Yape',
        ambiguities: [],
        income: null,
        expense: {
          category: 'overhead',
          description: 'recibo de agua',
          amount: 45,
          matchedExpenseId: 'exp-agua',
          matchedExpenseName: 'AGUA',
          matchConfidence: 1,
          laborDetails: null,
          overheadDetails: { overheadUsage: 'ADMIN' },
          ownerDrawDetails: null,
          payment: { method: 'bank', paymentType: 'complete', partialAmount: null },
          supplier: null,
        },
        transfer: null,
      },
      {
        operationIndex: 2,
        type: 'transfer',
        sourceFragment: 'deposité 100',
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
      },
    ],
    unsupportedOperations: [
      {
        operationIndex: 0,
        reason: 'materials_purchase_manual_only',
        sourceFragment: 'compré harina',
        summary: 'Compra de harina',
        prefillHint: {
          category: 'materials',
          description: 'Harina',
          estimatedAmount: 30,
          account: 'cash',
          supplierRawName: null,
          matchedSupplierId: null,
          itemsMentioned: ['harina'],
        },
      },
    ],
    globalAmbiguities: [],
  };

  const preview = previewVoiceTransactions(voiceResult, {
    businessId: 'biz-peru',
    businessType: 'PRODUCTION',
    productsById: sampleProducts,
    clientsById: sampleClients,
    expensesById: sampleExpenses,
    user: { uid: 'u-1', email: 'test@wala.lat' },
  });

  assert.equal(preview.summary.totalOperations, 3);
  assert.equal(preview.summary.unsupportedCount, 1);

  const [incOp, expOp, trOp] = preview.hydratedOperations;

  // Income calculated by Phase 0: 2 * 23 = 46
  assert.equal(incOp.hydratedPayload.amount, 46);
  assert.equal(incOp.hydratedPayload.account, 'yape');
  assert.equal(incOp.hydratedPayload.clientId, 'cli-rosa');
  assert.equal(incOp.hydratedPayload.statementLine, 'sales_revenue');
  assert.equal(incOp.hydratedPayload.paymentStatus, 'completed');
  assert.equal(incOp.hydratedPayload.items[0].baseQuantity, 2);

  // Expense mapped to bank with notes preserved
  assert.equal(expOp.hydratedPayload.amount, 45);
  assert.equal(expOp.hydratedPayload.account, 'bank');
  assert.equal(expOp.hydratedPayload.notes, 'Pagado con Yape');
  assert.equal(expOp.hydratedPayload.oldOrNewExpense, 'old');
  assert.equal(expOp.hydratedPayload.expenseId, 'exp-agua');

  // Transfer
  assert.equal(trOp.hydratedPayload.fromAccount, 'cash');
  assert.equal(trOp.hydratedPayload.toAccount, 'bank');
  assert.equal(trOp.hydratedPayload.amount, 100);
  assert.equal(trOp.hydratedPayload.account, null);
  assert.equal(trOp.hydratedPayload.statementLine, 'other');
});

test('mapVoiceOperationToRawPayload returns null for invalid input', () => {
  assert.equal(mapVoiceOperationToRawPayload(null), null);
  assert.equal(mapVoiceOperationToRawPayload({ type: 'unknown' }), null);
});

test('Deterministic Rule 1 resolves fractional/bulk presentation when soldByAmount > 0 and presentationId is null', () => {
  const bulkProducts = new Map([
    [
      'prod-arroz',
      {
        uuid: 'prod-arroz',
        id: 'prod-arroz',
        description: 'ARROZ EXTRA',
        type: 'MERCH',
        unit: 'kg',
        price: 5,
        cost: 3.5,
        stock: 20,
        trackStock: true,
        presentations: [
          {
            id: 'pres_saco',
            name: 'SACO 50KG',
            factor: 50,
            price: 220,
            isBase: false,
            isActive: true,
            usage: ['buy', 'sell'],
            allowSellByAmount: false,
          },
          {
            id: 'pres_kg',
            name: 'KILO',
            factor: 1,
            price: 5,
            isBase: true,
            isActive: true,
            usage: ['buy', 'sell'],
            allowSellByAmount: true,
          },
        ],
      },
    ],
  ]);

  const op = {
    operationIndex: 0,
    type: 'income',
    sourceFragment: 'Vendí 10 soles de arroz en efectivo',
    confidence: 0.96,
    ambiguities: [],
    income: {
      items: [
        {
          rawName: 'arroz',
          matchedProductId: 'prod-arroz',
          matchedProductName: 'ARROZ EXTRA',
          matchConfidence: 0.96,
          isNewProduct: false,
          quantity: null,
          presentationId: null,
          soldByAmount: 10,
        },
      ],
      salesChannel: 'LOCAL',
      payment: { method: 'cash', paymentType: 'complete' },
      client: null,
    },
  };

  const raw = mapVoiceOperationToRawPayload(op, { productsById: bulkProducts });
  assert.equal(raw.items[0].presentationId, 'pres_kg');
  assert.equal(raw.items[0].presentationName, 'KILO');
  assert.equal(raw.items[0].allowSellByAmount, true);

  const evaluated = evaluateVoiceDraftItem(raw, { voiceOperation: op }, {
    businessId: 'biz-1',
    productsById: bulkProducts,
  });
  assert.equal(evaluated.readiness, 'ready');
  assert.equal(evaluated.hydratedPayload.items[0].presentationId, 'pres_kg');
  assert.equal(evaluated.hydratedPayload.items[0].quantity, 2);
  assert.equal(evaluated.hydratedPayload.amount, 10);
});

test('Deterministic Rule 2 assumes isDeliveryFree = false for WhatsApp delivery with explicit deliveryCost > 0', () => {
  const op = {
    operationIndex: 0,
    type: 'income',
    sourceFragment: 'Delivery whatsapp a Rosa 2 ceviches mero con 6 soles de envío',
    confidence: 0.97,
    ambiguities: [],
    income: {
      items: [
        {
          rawName: 'ceviches mero',
          matchedProductId: 'prod-ceviche',
          matchedProductName: 'CEVICHE MERO',
          matchConfidence: 0.99,
          isNewProduct: false,
          quantity: 2,
        },
      ],
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'whatsapp',
      deliveryCost: 6,
      isDeliveryFree: null,
      deliveryAddress: 'Av. Balta 123',
      payment: { method: 'yape', paymentType: 'complete' },
      client: { matchedClientId: 'cli-rosa', matchedClientName: 'ROSA', matchConfidence: 1 },
    },
  };

  const raw = mapVoiceOperationToRawPayload(op, {
    productsById: sampleProducts,
    clientsById: sampleClients,
  });
  assert.equal(raw.isDeliveryFree, false);

  const evaluated = evaluateVoiceDraftItem(raw, { voiceOperation: op }, {
    businessId: 'biz-peru',
    productsById: sampleProducts,
    clientsById: sampleClients,
  });
  assert.equal(evaluated.readiness, 'ready');
  assert.equal(evaluated.hydratedPayload.isDeliveryFree, false);
  assert.equal(evaluated.hydratedPayload.deliveryCost, 6);
  // 2 * 23 + 6 = 52
  assert.equal(evaluated.hydratedPayload.amount, 52);
});

test('Stock warning puts income in needs_input despite validation.valid === true, then proceedAnyway resolves to ready', () => {
  const trackedProducts = new Map([
    [
      'prod-torta',
      {
        uuid: 'prod-torta',
        id: 'prod-torta',
        description: 'TORTA CHOCOLATE',
        type: 'MERCH',
        unit: 'uni',
        price: 50,
        cost: 25,
        stock: 2,
        trackStock: true,
      },
    ],
  ]);

  const raw = {
    type: 'income',
    items: [
      {
        oldOrNewProduct: 'old',
        selectedProductUuid: 'prod-torta',
        description: 'TORTA CHOCOLATE',
        quantity: 5,
      },
    ],
    salesChannel: 'LOCAL',
    paymentInput: { method: 'cash', paymentType: 'complete' },
  };

  const context = {
    businessId: 'biz-1',
    productsById: trackedProducts,
  };

  const initial = evaluateVoiceDraftItem(raw, { operationIndex: 0 }, context);
  assert.equal(initial.validation.valid, true);
  assert.equal(initial.readiness, 'needs_input');
  assert.equal(initial.stockIssues.length, 1);
  assert.equal(initial.stockIssues[0].requiresConfirmation, true);
  assert.equal(initial.stockIssues[0].availableStock, 2);
  assert.ok(initial.inlineFixes.some((f) => f.type === 'stock_confirm'));

  const resolved = applyInlinePatchAndRehydrate(
    initial,
    { stockConfirm: { itemIndex: 0, proceedAnyway: true } },
    context
  );
  assert.equal(resolved.readiness, 'ready');
  assert.equal(resolved.hydratedPayload.items[0].proceedAnyway, true);
  assert.equal(resolved.hydratedPayload.items[0].quantityForStock, 2);
  assert.equal(resolved.inlineFixes.some((f) => f.type === 'stock_confirm'), false);
});

test('Readiness classifies MarginGuard, transfer balance, and expense balance as blocked, and expense resolves inline', () => {
  // 1. MarginGuard block (below cost without bypass)
  const marginProducts = new Map([
    [
      'prod-pollo',
      {
        uuid: 'prod-pollo',
        id: 'prod-pollo',
        description: 'POLLO BRASA',
        type: 'MERCH',
        unit: 'uni',
        price: 60,
        cost: 40,
        stock: 10,
        trackStock: true,
      },
    ],
  ]);

  const marginDraft = evaluateVoiceDraftItem(
    {
      type: 'income',
      items: [
        {
          oldOrNewProduct: 'old',
          selectedProductUuid: 'prod-pollo',
          description: 'POLLO BRASA',
          quantity: 1,
          price: 30,
        },
      ],
      salesChannel: 'LOCAL',
      paymentInput: { method: 'cash', paymentType: 'complete' },
    },
    { operationIndex: 0 },
    {
      businessId: 'biz-1',
      productsById: marginProducts,
      pricingPolicy: { minMarginPct: 20, belowFloorAction: 'block', allowBelowCost: false },
      userPermissions: { canBypassMargin: false },
    }
  );
  assert.equal(marginDraft.readiness, 'blocked');
  assert.ok(marginDraft.blockReasons.some((b) => b.code === 'MARGIN_BLOCKED_BY_POLICY'));
  assert.ok(marginDraft.inlineFixes.some((f) => f.type === 'margin_adjust'));

  const raised = applyInlinePatchAndRehydrate(
    marginDraft,
    { itemPrice: { itemIndex: 0, price: 60 } },
    {
      businessId: 'biz-1',
      productsById: marginProducts,
      pricingPolicy: { minMarginPct: 20, belowFloorAction: 'block', allowBelowCost: false },
      userPermissions: { canBypassMargin: false },
    }
  );
  assert.equal(raised.readiness, 'ready');
  assert.equal(raised.hydratedPayload.amount, 60);

  // 2. Transfer balance block
  const transferBlocked = evaluateVoiceDraftItem(
    {
      type: 'transfer',
      fromAccount: 'cash',
      toAccount: 'bank',
      amount: 500,
    },
    { operationIndex: 1 },
    {
      dailyBalances: { cash: 100, bank: 800 },
    }
  );
  assert.equal(transferBlocked.readiness, 'blocked');
  assert.ok(transferBlocked.blockReasons.some((b) => b.code === 'INSUFFICIENT_BALANCE'));

  // 3. Expense balance block -> switch to bank or credit resolves it
  const expenseCtx = {
    businessType: 'PRODUCTION',
    dailyBalances: { cash: 50, bank: 300 },
  };
  const expenseBlocked = evaluateVoiceDraftItem(
    {
      type: 'expense',
      category: 'overhead',
      description: 'Luz local',
      amount: 120,
      overheadUsage: 'ADMIN',
      supplierId: 'sup-1',
      paymentInput: { method: 'cash', paymentType: 'complete' },
    },
    { operationIndex: 2 },
    expenseCtx
  );
  assert.equal(expenseBlocked.readiness, 'blocked');
  assert.ok(expenseBlocked.blockReasons.some((b) => b.code === 'INSUFFICIENT_BALANCE'));

  const switchedToBank = applyInlinePatchAndRehydrate(
    expenseBlocked,
    { paymentMethod: 'bank' },
    expenseCtx
  );
  assert.equal(switchedToBank.readiness, 'ready');
  assert.equal(switchedToBank.hydratedPayload.account, 'bank');

  const switchedToCredit = applyInlinePatchAndRehydrate(
    expenseBlocked,
    { paymentMethod: 'credit' },
    expenseCtx
  );
  assert.equal(switchedToCredit.readiness, 'ready');
  assert.equal(switchedToCredit.hydratedPayload.paymentStatus, 'pending');
});

test('Top-3 candidates populate for ambiguous product, client (excluding anonymous), supplier, variant, and missing catalog entities', () => {
  const richProducts = new Map([
    [
      'p-1',
      {
        uuid: 'p-1',
        description: 'INCA KOLA 500ML',
        type: 'MERCH',
        price: 4,
        cost: 2,
        stock: 10,
        trackStock: true,
        hasVariants: true,
        variantCombos: [
          { id: 'v-hel', label: 'Helada', sku: 'IK-H', stock: 5, isActive: true },
          { id: 'v-sin', label: 'Sin Helar', sku: 'IK-S', stock: 5, isActive: true },
          { id: 'v-old', label: 'Descontinuada', sku: 'IK-X', stock: 0, isActive: false },
        ],
      },
    ],
    ['p-2', { uuid: 'p-2', description: 'INCA KOLA 1L', type: 'MERCH', price: 7, cost: 4 }],
    ['p-3', { uuid: 'p-3', description: 'INCA KOLA 1.5L', type: 'MERCH', price: 10, cost: 6 }],
    ['p-4', { uuid: 'p-4', description: 'INCA KOLA 3L', type: 'MERCH', price: 14, cost: 9 }],
  ]);

  const richClients = new Map([
    ['anonymous-client', { id: 'anonymous-client', name: 'Cliente Anónimo' }],
    ['c-1', { id: 'c-1', name: 'Rosa Perez', address: 'Jr. Union 100' }],
    ['c-2', { id: 'c-2', name: 'Rosa Diaz', address: 'Av. Grau 200' }],
    ['c-3', { id: 'c-3', name: 'Rosa Vega', address: 'Av. Arequipa 300' }],
    ['c-4', { id: 'c-4', name: 'Rosa Luna', address: 'Calle Sol 400' }],
  ]);

  const richSuppliers = new Map([
    ['s-1', { id: 's-1', name: 'Distribuidora Norte' }],
    ['s-2', { id: 's-2', name: 'Distribuidora Sur' }],
    ['s-3', { id: 's-3', name: 'Distribuidora Lima' }],
    ['s-4', { id: 's-4', name: 'Distribuidora Callao' }],
  ]);

  const incDraft = evaluateVoiceDraftItem(
    {
      type: 'income',
      items: [
        {
          oldOrNewProduct: 'old',
          selectedProductUuid: 'p-1',
          description: 'Inca Kola',
          quantity: 1,
        },
      ],
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'whatsapp',
      deliveryCost: 5,
      isDeliveryFree: false,
      clientName: 'Rosa',
      paymentInput: { method: 'yape', paymentType: 'complete' },
    },
    {
      operationIndex: 0,
      ambiguities: [
        { field: 'items[0]', code: 'AMBIGUOUS_PRODUCT_MATCH', message: '¿Cuál Inca Kola?' },
        { field: 'items[0].variantId', code: 'AMBIGUOUS_VARIANT', message: '¿Helada o sin helar?' },
        { field: 'client', code: 'AMBIGUOUS_CLIENT_MATCH', message: '¿Qué Rosa?' },
        { field: 'transcript', code: 'LOW_CONFIDENCE_TRANSCRIPT', message: 'Revisar audio' },
      ],
    },
    {
      productsById: richProducts,
      clientsById: richClients,
    }
  );

  assert.equal(incDraft.readiness, 'needs_input');

  const prodFix = incDraft.inlineFixes.find((f) => f.type === 'product_match');
  assert.equal(prodFix.candidates.length, 3);
  assert.equal(prodFix.canOpenManualForNewEntity, false);

  const varFix = incDraft.inlineFixes.find((f) => f.type === 'variant');
  assert.equal(varFix.variants.length, 2); // excludes inactive

  const cliFix = incDraft.inlineFixes.find((f) => f.type === 'client');
  assert.equal(cliFix.candidates.length, 3);
  assert.equal(cliFix.candidates.some((c) => c.id === 'anonymous-client'), false);
  assert.equal(cliFix.canOpenManualForNewEntity, false);

  // When catalog has zero matches, flag canOpenManualForNewEntity: true
  const noMatchDraft = evaluateVoiceDraftItem(
    {
      type: 'income',
      items: [{ oldOrNewProduct: 'new', description: 'XYZ Inexistente', quantity: 1, price: 10 }],
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'whatsapp',
      clientName: 'ZzzDesconocido',
      paymentInput: { method: 'cash', paymentType: 'complete' },
    },
    {
      ambiguities: [
        { field: 'items[0]', code: 'AMBIGUOUS_PRODUCT_MATCH', message: 'No encontrado' },
        { field: 'client', code: 'AMBIGUOUS_CLIENT_MATCH', message: 'No encontrado' },
      ],
    },
    { productsById: richProducts, clientsById: richClients }
  );
  assert.equal(noMatchDraft.inlineFixes.find((f) => f.type === 'product_match').canOpenManualForNewEntity, true);
  assert.equal(noMatchDraft.inlineFixes.find((f) => f.type === 'client').canOpenManualForNewEntity, true);

  // Supplier top-3
  const expDraft = evaluateVoiceDraftItem(
    {
      type: 'expense',
      category: 'overhead',
      description: 'Gas',
      amount: 45,
      overheadUsage: 'PRODUCE',
      supplierName: 'Distribuidora',
      paymentInput: { method: 'cash', paymentType: 'complete' },
    },
    {
      ambiguities: [{ field: 'supplier', code: 'AMBIGUOUS_SUPPLIER_MATCH', message: '¿Cuál distribuidora?' }],
    },
    { businessType: 'PRODUCTION', suppliersById: richSuppliers }
  );
  const supFix = expDraft.inlineFixes.find((f) => f.type === 'supplier');
  assert.equal(supFix.candidates.length, 3);
  assert.equal(supFix.canOpenManualForNewEntity, false);

  // Resolve client -> auto-fills deliveryAddress, resolve confidence & variant & product -> ready
  const patched = applyInlinePatchAndRehydrate(
    incDraft,
    {
      productMatch: { itemIndex: 0, productId: 'p-1', variantId: 'v-hel', variantLabel: 'Helada' },
      clientId: 'c-2',
      confidenceReviewed: true,
    },
    { productsById: richProducts, clientsById: richClients }
  );
  assert.equal(patched.hydratedPayload.deliveryAddress, 'Av. Grau 200');
  assert.equal(patched.hydratedPayload.items[0].variantId, 'v-hel');
  assert.equal(patched.readiness, 'ready');
  assert.equal(patched.unresolvedAmbiguities.length, 0);
});

test('applyInlinePatchAndRehydrate recalculates packaging, commission, SPOT detraction, labor bucket, overhead splits, and transfer direction', () => {
  // Income with packaging + delivery commission + SPOT (> 700 in cooperativa_agricola)
  const coopProducts = new Map([
    [
      'prod-cafe',
      {
        uuid: 'prod-cafe',
        description: 'CAFE TOSTADO KG',
        type: 'PRODUCT',
        unit: 'kg',
        price: 100,
        cost: 50,
        stock: 50,
        trackStock: false,
        deliveryConfig: {
          packaging: [
            { productId: 'pkg-bolsa', description: 'Bolsa kraft', quantity: 1, unit: 'uni', costPerUnit: 2 },
          ],
        },
      },
    ],
  ]);
  const coopCtx = {
    businessId: 'biz-coop',
    industry: 'cooperativa_agricola',
    productsById: coopProducts,
    clientsById: sampleClients,
  };
  const incDraft = evaluateVoiceDraftItem(
    {
      type: 'income',
      items: [{ oldOrNewProduct: 'old', selectedProductUuid: 'prod-cafe', quantity: 8 }],
      salesChannel: 'LOCAL',
      paymentInput: { method: 'bank', paymentType: 'complete' },
    },
    { operationIndex: 0 },
    coopCtx
  );
  assert.equal(incDraft.hydratedPayload.amount, 800);
  assert.equal(incDraft.hydratedPayload.isSubjectToDetraction, true);
  assert.equal(incDraft.hydratedPayload.detractionAmount, 12);

  const rappiPatched = applyInlinePatchAndRehydrate(
    incDraft,
    {
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'rappi',
      clientId: 'cli-rosa',
    },
    coopCtx
  );
  assert.equal(rappiPatched.readiness, 'ready');
  assert.equal(rappiPatched.hydratedPayload.packagingCost, 16); // 8 * 2
  assert.equal(rappiPatched.hydratedPayload.platformCommissionAmount, 240); // 30% of 800
  assert.equal(rappiPatched.hydratedPayload.amount, 816); // 800 + 16
  assert.equal(rappiPatched.hydratedPayload.isSubjectToDetraction, true);
  assert.equal(rappiPatched.hydratedPayload.detractionAmount, 12.24); // 1.5% of 816

  // Labor paylabor patch recalculates bucket
  const laborCtx = { businessType: 'PRODUCTION' };
  const laborDraft = evaluateVoiceDraftItem(
    {
      type: 'expense',
      category: 'labor',
      description: 'Pago mesero',
      amount: 100,
      supplierId: 'sup-1',
      paymentInput: { method: 'cash', paymentType: 'complete' },
    },
    { ambiguities: [{ field: 'paylabor', code: 'MISSING_LABOR_ROLE', message: 'Rol' }] },
    laborCtx
  );
  assert.equal(laborDraft.readiness, 'needs_input');
  const laborPatched = applyInlinePatchAndRehydrate(
    laborDraft,
    { paylabor: 'PRODUCTION_SUPPORT' },
    laborCtx
  );
  assert.equal(laborPatched.readiness, 'ready');
  assert.ok(laborPatched.hydratedPayload.bucket);

  // Overhead MIXED split patch
  const ovDraft = evaluateVoiceDraftItem(
    {
      type: 'expense',
      category: 'overhead',
      description: 'Internet y luz',
      amount: 200,
      supplierId: 'sup-1',
      paymentInput: { method: 'bank', paymentType: 'complete' },
    },
    { ambiguities: [{ field: 'overheadUsage', code: 'MISSING_OVERHEAD_USAGE', message: 'Uso' }] },
    laborCtx
  );
  assert.equal(ovDraft.readiness, 'needs_input');
  const ovPatched = applyInlinePatchAndRehydrate(
    ovDraft,
    { overheadUsage: 'MIXED', producePercentage: 0.7 },
    laborCtx
  );
  assert.equal(ovPatched.readiness, 'ready');
  assert.equal(ovPatched.hydratedPayload.splits.length, 2);
  assert.equal(ovPatched.hydratedPayload.splits[0].amount, 140);
  assert.equal(ovPatched.hydratedPayload.splits[1].amount, 60);

  // Transfer direction patch clears AMBIGUOUS_TRANSFER_DIRECTION
  const trDraft = evaluateVoiceDraftItem(
    { type: 'transfer', fromAccount: null, toAccount: null, amount: 80 },
    { ambiguities: [{ field: 'transfer', code: 'AMBIGUOUS_TRANSFER_DIRECTION', message: '¿Dirección?' }] },
    { dailyBalances: { cash: 100, bank: 100 } }
  );
  assert.equal(trDraft.readiness, 'needs_input');
  const trPatched = applyInlinePatchAndRehydrate(
    trDraft,
    { transferDirection: { fromAccount: 'cash', toAccount: 'bank' } },
    { dailyBalances: { cash: 100, bank: 100 } }
  );
  assert.equal(trPatched.readiness, 'ready');
  assert.equal(trPatched.hydratedPayload.fromAccount, 'cash');
  assert.equal(trPatched.hydratedPayload.toAccount, 'bank');
});

test('validateVoiceBatchBalances tracks sequential income/expense/transfer, deficits, credit, and unselected items', () => {
  // Starting cash: 100, bank: 50
  // Op 0: income +80 cash -> cash 180
  // Op 1: expense -120 cash -> cash 60 (valid because income came first!)
  // Op 2: expense -90 cash -> deficit of 30 on cash!
  // Op 3: expense -500 credit (pending) -> no cash impact
  // Op 4: unselected expense -999 cash -> skipped
  const draftItems = [
    {
      selected: true,
      operationIndex: 0,
      hydratedPayload: { type: 'income', account: 'cash', amount: 80, paymentStatus: 'completed' },
    },
    {
      selected: true,
      operationIndex: 1,
      hydratedPayload: { type: 'expense', account: 'cash', amount: 120, paymentStatus: 'completed' },
    },
    {
      selected: true,
      operationIndex: 2,
      hydratedPayload: { type: 'expense', account: 'cash', amount: 90, paymentStatus: 'completed' },
    },
    {
      selected: true,
      operationIndex: 3,
      hydratedPayload: { type: 'expense', account: 'cash', amount: 500, paymentStatus: 'pending' },
    },
    {
      selected: false,
      operationIndex: 4,
      hydratedPayload: { type: 'expense', account: 'cash', amount: 999, paymentStatus: 'completed' },
    },
  ];

  const report = validateVoiceBatchBalances(draftItems, { cash: 100, bank: 50 });
  assert.equal(report.valid, false);
  assert.equal(report.skipped, false);
  assert.equal(report.deficits.length, 1);
  assert.equal(report.deficits[0].account, 'cash');
  assert.equal(report.deficits[0].available, 60);
  assert.equal(report.deficits[0].required, 90);
  assert.equal(report.deficits[0].deficit, 30);
  assert.deepEqual(report.affectedIndices, [2]);

  // If Op 2 is unselected, batch becomes valid
  const validItems = draftItems.map((item, idx) => (idx === 2 ? { ...item, selected: false } : item));
  const okReport = validateVoiceBatchBalances(validItems, { cash: 100, bank: 50 });
  assert.equal(okReport.valid, true);
  assert.equal(okReport.projectedBalances.cash, 60);
  assert.equal(okReport.projectedBalances.bank, 50);

  // Without dailyBalances -> skipped
  const skippedReport = validateVoiceBatchBalances(draftItems, null);
  assert.equal(skippedReport.valid, true);
  assert.equal(skippedReport.skipped, true);
});
