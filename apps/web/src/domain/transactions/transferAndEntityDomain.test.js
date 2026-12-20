import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeSearchText,
  buildSearchTokens,
  resolveTransferAccounts,
  validateTransferDraft,
  isClientRequiredForIncome,
  resolveIncomeClient,
  isSupplierRequiredForExpense,
  buildProductSearchIndex,
  searchProductsByTokens,
  buildExpenseSearchIndex,
  searchExpensesByTokens,
  searchEntitiesByTokens,
} from './transferAndEntityDomain.js';
import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';

test('validateTransferDraft y resolveTransferAccounts controlan cuentas distintas y saldo disponible', () => {
  assert.deepEqual(resolveTransferAccounts('cash', 'cash'), {
    fromAccount: 'cash',
    toAccount: 'bank',
  });

  const valid = validateTransferDraft(
    { fromAccount: 'cash', toAccount: 'bank', amount: 80 },
    { hasDailySummary: true, expectedFinalCash: 100, expectedFinalBank: 20 }
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.maxAmount, 100);
  assert.equal(valid.clampedAmount, 80);

  const overBalance = validateTransferDraft(
    { fromAccount: 'bank', toAccount: 'cash', amount: 50 },
    { hasDailySummary: true, expectedFinalCash: 100, expectedFinalBank: 20 }
  );
  assert.equal(overBalance.valid, false);
  assert.equal(overBalance.clampedAmount, 20);
  assert.match(overBalance.errorMessage, /Saldo insuficiente/);

  const sameAccount = validateTransferDraft({ fromAccount: 'cash', toAccount: 'cash', amount: 10 });
  assert.equal(sameAccount.valid, false);
});

test('isClientRequiredForIncome, resolveIncomeClient e isSupplierRequiredForExpense aplican reglas exactas', () => {
  assert.deepEqual(isClientRequiredForIncome({ salesChannel: 'DELIVERY', paymentStatus: 'completed' }), {
    required: true,
    requiresRealClient: true,
    requiresAddress: true,
    reason: 'delivery',
  });

  assert.deepEqual(isClientRequiredForIncome({ salesChannel: 'LOCAL', paymentStatus: 'partial' }), {
    required: true,
    requiresRealClient: false,
    requiresAddress: false,
    reason: 'credit_or_partial',
  });

  assert.equal(
    resolveIncomeClient({ salesChannel: 'LOCAL', paymentStatus: 'completed' }, null).clientId,
    ANONYMOUS_CLIENT_ID
  );

  // Delivery rechaza cliente anónimo
  assert.equal(
    resolveIncomeClient(
      { salesChannel: 'DELIVERY', paymentStatus: 'completed' },
      { uuid: ANONYMOUS_CLIENT_ID, name: 'Cliente Anónimo' }
    ).clientId,
    null
  );

  // Delivery precarga dirección del cliente
  const resolved = resolveIncomeClient(
    { salesChannel: 'DELIVERY', paymentStatus: 'completed' },
    { uuid: 'c-1', name: 'María', rucOrDni: '12345678', address: 'Av. Sol 123' }
  );
  assert.equal(resolved.clientId, 'c-1');
  assert.equal(resolved.deliveryAddress, 'Av. Sol 123');

  // Proveedores
  assert.equal(isSupplierRequiredForExpense({ category: 'owner_draw' }), false);
  assert.equal(isSupplierRequiredForExpense({ category: 'labor', subcategory: 'owner_salary' }), false);
  assert.equal(isSupplierRequiredForExpense({ category: 'labor', subcategory: 'family_salary' }), false);
  assert.equal(isSupplierRequiredForExpense({ category: 'labor', subcategory: null }), true);
  assert.equal(isSupplierRequiredForExpense({ category: 'materials' }), true);
  assert.equal(isSupplierRequiredForExpense({ category: 'owner_draw' }, { isAddStockFlow: true }), true);
});

test('normalizeSearchText y búsqueda tokenizada de productos, gastos y entidades', () => {
  assert.equal(normalizeSearchText('  Café   Orgánico  '), 'cafe organico');
  assert.deepEqual(buildSearchTokens('  Café  500g '), ['cafe', '500g']);

  const products = [
    {
      uuid: 'p-1',
      description: 'Polo Algodón',
      type: 'MERCH',
      trackStock: true,
      hasVariants: true,
      price: 40,
      cost: 20,
      variantCombos: [
        { id: 'v-1', label: 'Rojo M', sku: 'POL-RM', stock: 5, isActive: true },
        { id: 'v-2', label: 'Azul L', sku: 'POL-AL', stock: 0, isActive: false },
      ],
    },
    {
      uuid: 'p-raw',
      description: 'Harina Trigo',
      type: 'RAW_MATERIAL',
      trackStock: true,
      price: 0,
      cost: 4,
    },
  ];

  // transaction excluye RAW_MATERIAL y expande variantes activas
  const txIdx = buildProductSearchIndex(products, { mode: 'transaction' });
  assert.equal(txIdx.length, 1);
  assert.equal(txIdx[0].variantId, 'v-1');

  const txFound = searchProductsByTokens(txIdx, 'rojo polo', { mode: 'transaction' });
  assert.equal(txFound.length, 1);
  assert.equal(txFound[0].productId, 'p-1');

  const txNew = searchProductsByTokens(txIdx, 'Inexistente', { mode: 'transaction' });
  assert.equal(txNew[0].isNewProduct, true);
  assert.match(txNew[0].productDescription, /Registrar nuevo producto: Inexistente/);

  // expense_materials incluye RAW_MATERIAL y expande variantes activas
  const expMatIdx = buildProductSearchIndex(products, { mode: 'expense_materials' });
  assert.equal(expMatIdx.length, 2);

  // Gastos
  const expIdx = buildExpenseSearchIndex(
    [
      { uuid: 'e-1', description: 'Salario del dueño', category: 'labor', subcategory: 'owner_salary' },
      { uuid: 'e-2', description: 'Pago cocina María', category: 'labor', subcategory: null },
      { uuid: 'e-3', description: 'Luz eléctrica', category: 'overhead', subcategory: 'Servicios Básicos' },
    ],
    { category: 'labor', excludeSubcategories: ['owner_salary'] }
  );
  assert.equal(expIdx.length, 1);
  assert.equal(searchExpensesByTokens(expIdx, 'maria cocina')[0].expenseId, 'e-2');
  assert.equal(searchExpensesByTokens(expIdx, 'alquiler')[0].isNewExpense, true);

  // Entidades (clientes/proveedores)
  const entities = [
    { uuid: 'c-1', name: 'José Ramírez', phone: '999888777', rucOrDni: '45678901' },
    { uuid: 'c-2', name: 'Bodega El Sol', phone: '988111222', rucOrDni: '20601234567' },
  ];
  assert.equal(searchEntitiesByTokens(entities, 'ramirez jose').length, 1);
  assert.equal(searchEntitiesByTokens(entities, '20601234567')[0].uuid, 'c-2');
});
