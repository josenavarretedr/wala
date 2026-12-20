import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyExpenseTypePreset,
  buildMaterialPurchaseItem,
  computeMaterialsTotal,
  configureMaterialsExpense,
  configureLaborExpense,
  configureOverheadExpense,
  configureOwnerDrawExpense,
  applyExpenseTemplate,
  resolveExpensePayment,
} from './expenseDomain.js';

const createSeqIds = (prefix = 'exp') => {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
};

test('applyExpenseTypePreset y configureOwnerDrawExpense aplican presets sin mutar el borrador', () => {
  const initial = { type: 'expense', category: null, subcategory: null, expensePreset: null, statementLine: null };

  const ownerDraw = applyExpenseTypePreset(initial, { preset: 'owner_draw' });
  assert.equal(initial.category, null);
  assert.equal(ownerDraw.category, 'owner_draw');
  assert.equal(ownerDraw.subcategory, 'personal_withdrawal');
  assert.equal(ownerDraw.expensePreset, 'owner_draw');
  assert.equal(ownerDraw.statementLine, 'owner_draw');

  const configuredDraw = configureOwnerDrawExpense(ownerDraw, { withdrawalReason: 'Colegio', amount: 250 });
  assert.equal(configuredDraw.description, 'Retiro personal: Colegio');
  assert.equal(configuredDraw.amount, 250);
  assert.equal(configuredDraw.oldOrNewExpense, 'new');

  const ownerSalary = applyExpenseTypePreset(ownerDraw, { preset: 'owner_salary' });
  assert.equal(ownerSalary.category, 'labor');
  assert.equal(ownerSalary.subcategory, 'owner_salary');
  assert.equal(ownerSalary.statementLine, null);

  const resetToOverhead = applyExpenseTypePreset(ownerSalary, { category: 'overhead' });
  assert.equal(resetToOverhead.category, 'overhead');
  assert.equal(resetToOverhead.subcategory, null);
  assert.equal(resetToOverhead.expensePreset, null);
});

test('buildMaterialPurchaseItem calcula conversiones, alerta >=5% y valida empaque personalizado', () => {
  const product = {
    uuid: 'raw-harina',
    description: 'Harina',
    type: 'RAW_MATERIAL',
    unit: 'kg',
    cost: 4,
    trackStock: true,
  };

  // 2 bolsas de 5kg a S/ 22 c/u -> baseQty=10kg, baseUnitCost=4.40 (+10% vs 4.00)
  const built = buildMaterialPurchaseItem(
    {
      quantity: 2,
      cost: 22,
      isCustomPackage: true,
      presentationName: 'Bolsa 5kg',
      conversionFactor: 5,
    },
    product,
    { businessType: 'FOOD_PRODUCTION', idGenerator: createSeqIds('mat') }
  );
  assert.equal(built.valid, true);
  assert.equal(built.item.baseQuantity, 10);
  assert.equal(built.item.baseUnitCost, 4.4);
  assert.equal(built.item.totalCost, 44);
  assert.equal(built.item.isNewPresentationOnTheFly, true);
  assert.deepEqual(built.item.presentationUsage, ['buy']);
  assert.deepEqual(built.costIncreaseAlert, {
    productId: 'raw-harina',
    previousCost: 4,
    newUnitCost: 4.4,
    pct: 10,
  });

  // Empaque personalizado con factor 1 inválido
  const invalidPkg = buildMaterialPurchaseItem(
    {
      description: 'Azúcar',
      unit: 'kg',
      quantity: 1,
      cost: 5,
      isCustomPackage: true,
      presentationName: 'Bolsa',
      conversionFactor: 1,
    },
    null
  );
  assert.equal(invalidPkg.valid, false);

  assert.equal(
    computeMaterialsTotal([
      { cost: 10.1, quantity: 3 },
      { cost: 5.55, quantity: 2 },
    ]),
    41.4
  );

  assert.equal(configureMaterialsExpense({}, 'RETAIL').bucket, 'COGS_RESALE');
  assert.equal(configureMaterialsExpense({}, 'FOOD_PRODUCTION').bucket, 'DIRECT_MATERIAL');
});

test('configureLaborExpense auto-asigna ADMIN_SUPPORT en RETAIL y prellena salario del dueño', () => {
  const retailOwner = configureLaborExpense(
    { category: 'labor' },
    { recipient: 'owner_salary', ownerSalaryAmount: 1800 },
    'RETAIL'
  );
  assert.equal(retailOwner.subcategory, 'owner_salary');
  assert.equal(retailOwner.description, 'Salario del dueño');
  assert.equal(retailOwner.amount, 1800);
  assert.equal(retailOwner.paylabor, 'ADMIN_SUPPORT');
  assert.equal(retailOwner.bucket, 'OVERHEAD');

  const family = configureLaborExpense(
    retailOwner,
    { recipient: 'family_salary', previousRecipient: 'owner_salary', familyMemberName: 'Ana', paylabor: 'PRODUCTION_SUPPORT' },
    'FOOD_PRODUCTION'
  );
  assert.equal(family.description, 'Salario familiar: Ana');
  assert.equal(family.bucket, 'MANUFACTURING_OH');

  const other = configureLaborExpense(
    family,
    { recipient: 'other', previousRecipient: 'family_salary' },
    'FOOD_PRODUCTION'
  );
  assert.equal(other.subcategory, null);
  assert.equal(other.expensePreset, null);
  assert.equal(other.description, '');
  assert.equal(other.oldOrNewExpense, null);
});

test('configureOverheadExpense soporta PRODUCE, ADMIN y splits MIXED con cuadre exacto', () => {
  const prod = configureOverheadExpense({ description: 'Gas horno', amount: 100 }, { overheadUsage: 'PRODUCE' }, 'FOOD_PRODUCTION');
  assert.equal(prod.bucket, 'MANUFACTURING_OH');
  assert.equal(prod.splits, null);

  const admin = configureOverheadExpense({ description: 'Contador', amount: 300 }, { overheadUsage: 'ADMIN' }, 'FOOD_PRODUCTION');
  assert.equal(admin.bucket, 'OVERHEAD');
  assert.equal(admin.splits, null);

  const mixedSuggested = configureOverheadExpense(
    { description: 'Luz del local', amount: 100 },
    { overheadUsage: 'MIXED' },
    'FOOD_PRODUCTION'
  );
  assert.equal(mixedSuggested.bucket, null);
  assert.equal(mixedSuggested.splits.length, 2);
  assert.equal(mixedSuggested.splits[0].amount, 70);
  assert.equal(mixedSuggested.splits[1].amount, 30);

  const mixedManual = configureOverheadExpense(
    { description: 'Alquiler', amount: 1000 },
    { overheadUsage: 'MIXED', produceAmount: 650 },
    'FOOD_PRODUCTION'
  );
  assert.equal(mixedManual.splits[0].amount, 650);
  assert.equal(mixedManual.splits[1].amount, 350);
});

test('applyExpenseTemplate hereda clasificación de gasto existente', () => {
  const tpl = applyExpenseTemplate(
    { category: 'overhead' },
    {
      description: 'Recibo Luz',
      oldOrNewExpense: 'old',
      selectedExpenseId: 'exp-luz-1',
      category: 'overhead',
      subcategory: 'Servicios Básicos',
      subsubcategory: 'Servicios Públicos',
      overheadUsage: 'PRODUCE',
      bucket: 'MANUFACTURING_OH',
      statementLine: 'cogs_cif',
    }
  );
  assert.equal(tpl.expenseId, 'exp-luz-1');
  assert.equal(tpl.oldOrNewExpense, 'old');
  assert.equal(tpl.subcategory, 'Servicios Básicos');
  assert.equal(tpl.bucket, 'MANUFACTURING_OH');
  assert.equal(tpl.statementLine, 'cogs_cif');
});

test('resolveExpensePayment valida saldos y permite crédito con saldo 0', () => {
  const balances = { cash: 50, bank: 200 };

  const okCash = resolveExpensePayment(40, { method: 'cash', paymentType: 'complete' }, balances);
  assert.equal(okCash.valid, true);
  assert.equal(okCash.paymentPatch.paymentStatus, 'completed');

  const insufficient = resolveExpensePayment(100, { method: 'cash', paymentType: 'complete' }, balances);
  assert.equal(insufficient.valid, false);
  assert.match(insufficient.error, /Saldo insuficiente/);

  const adjusted = resolveExpensePayment(
    100,
    { method: 'cash', paymentType: 'complete', autoAdjust: true, paymentUuid: 'ep-1' },
    balances
  );
  assert.equal(adjusted.valid, true);
  assert.equal(adjusted.autoAdjustedToPartial, true);
  assert.equal(adjusted.paymentType, 'partial');
  assert.equal(adjusted.paid, 50);
  assert.equal(adjusted.balance, 50);
  assert.equal(adjusted.paymentPatch.account, 'cash');

  const creditZeroBalance = resolveExpensePayment(
    300,
    { method: 'cash', paymentType: 'credit', paymentUuid: 'ep-2' },
    { cash: 0, bank: 0 }
  );
  assert.equal(creditZeroBalance.valid, true);
  assert.equal(creditZeroBalance.paymentPatch.paymentStatus, 'pending');
  assert.equal(creditZeroBalance.paymentPatch.totalPaid, 0);
  assert.equal(creditZeroBalance.paymentPatch.balance, 300);
});
