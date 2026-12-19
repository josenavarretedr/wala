import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapVoiceOperationToRawPayload,
  previewVoiceTransactions,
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
