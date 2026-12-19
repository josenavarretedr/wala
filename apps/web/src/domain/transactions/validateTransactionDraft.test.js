import test from 'node:test';
import assert from 'node:assert/strict';

import { validateStep, validateTransactionDraft } from './validateTransactionDraft.js';
import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';

test('validateTransactionDraft valida una venta delivery completa e incompleta', () => {
  const incompleteDelivery = {
    type: 'income',
    items: [{ price: 20, quantity: 2 }],
    salesChannel: 'DELIVERY',
    deliveryPlatform: 'rappi',
    platformCommissionPct: 30,
    packagingCost: 5,
    paymentStatus: 'partial',
    payments: [{ amount: 20 }],
    totalPaid: 20,
    clientId: ANONYMOUS_CLIENT_ID,
    deliveryAddress: '',
  };

  const resFail = validateTransactionDraft(incompleteDelivery);
  assert.equal(resFail.valid, false);
  assert.equal(resFail.nextRequiredStep, 'Adjuntar cliente');
  assert.ok(resFail.errorsByStep['Adjuntar cliente']);
  assert.ok(resFail.missingFields.includes('clientId'));
  assert.ok(resFail.missingFields.includes('deliveryAddress'));

  const completeDelivery = {
    ...incompleteDelivery,
    clientId: 'cli-123',
    deliveryAddress: 'Jr. Lima 456',
  };
  const resOk = validateTransactionDraft(completeDelivery);
  assert.equal(resOk.valid, true);
  assert.equal(resOk.nextRequiredStep, null);
  assert.deepEqual(resOk.missingFields, []);
});

test('validateStep Método de pago considera packagingCost y deliveryCost (corrige bug blueprint)', () => {
  const tx = {
    type: 'income',
    items: [{ price: 50, quantity: 1 }],
    packagingCost: 10,
    salesChannel: 'DELIVERY',
    deliveryPlatform: 'whatsapp',
    deliveryCost: 5,
    isDeliveryFree: false,
    paymentStatus: 'partial',
    payments: [{ amount: 55 }],
    totalPaid: 55, // < 65 (50 + 10 + 5), aunque > 50 (items solos)
  };
  const res = validateStep('Método de pago', tx);
  assert.equal(res.valid, true);
});

test('validateTransactionDraft respeta cooperativa_agricola omitiendo Canal de venta', () => {
  const draft = {
    type: 'income',
    items: [{ price: 100, quantity: 10 }],
    salesChannel: 'LOCAL',
    paymentStatus: 'completed',
    account: 'bank',
    clientId: ANONYMOUS_CLIENT_ID,
  };
  const res = validateTransactionDraft(draft, { industry: 'cooperativa_agricola' });
  assert.equal(res.valid, true);
});

test('validateTransactionDraft valida egresos labor, overhead MIXED, owner_draw y transferencias', () => {
  // Labor nuevo sin paylabor falla
  const laborMissingRole = validateTransactionDraft({
    type: 'expense',
    category: 'labor',
    oldOrNewExpense: 'new',
    description: 'Sueldo cocinero',
    amount: 1200,
    paymentStatus: 'completed',
    account: 'cash',
    supplierId: 'sup-1',
  });
  assert.equal(laborMissingRole.valid, false);
  assert.equal(laborMissingRole.nextRequiredStep, 'Detalles egreso');
  assert.deepEqual(laborMissingRole.missingFields, ['paylabor']);

  // Overhead MIXED con splits desbalanceados falla
  const overheadBadSplits = validateTransactionDraft({
    type: 'expense',
    category: 'overhead',
    oldOrNewExpense: 'new',
    overheadUsage: 'MIXED',
    description: 'Luz',
    amount: 100,
    splits: [
      { bucket: 'MANUFACTURING_OH', amount: 50 },
      { bucket: 'OVERHEAD', amount: 20 },
    ],
    paymentStatus: 'completed',
    account: 'bank',
    supplierId: 'sup-1',
  });
  assert.equal(overheadBadSplits.valid, false);
  assert.deepEqual(overheadBadSplits.missingFields, ['splits']);

  // Owner draw sin proveedor es válido
  const ownerDraw = validateTransactionDraft({
    type: 'expense',
    category: 'owner_draw',
    subcategory: 'personal_withdrawal',
    oldOrNewExpense: 'new',
    description: 'Retiro personal del dueño',
    amount: 150,
    paymentStatus: 'completed',
    account: 'cash',
  });
  assert.equal(ownerDraw.valid, true);

  // Transferencia contra saldo disponible
  const badTransfer = validateTransactionDraft(
    { type: 'transfer', fromAccount: 'cash', toAccount: 'bank', amount: 200 },
    { dailyBalances: { hasDailySummary: true, expectedFinalCash: 100, expectedFinalBank: 50 } }
  );
  assert.equal(badTransfer.valid, false);
  assert.equal(badTransfer.nextRequiredStep, 'Detalles transferencia');
});
