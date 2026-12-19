import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DELIVERY_PLATFORMS,
  computeIncomeTotals,
  resolveSellPresentations,
  resolveDefaultSellPresentation,
  evaluateSaleItemMargin,
  validateProductAndCompositionStockPure,
  buildSaleLineItem,
  calculatePackagingForItems,
  resolveSalesChannelAndPackaging,
  resolveIncomePaymentAndDetraction,
} from './incomeDomain.js';

const createSeqIds = (prefix = 'id') => {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
};

test('computeIncomeTotals suma items + envases + delivery WhatsApp no gratis y mantiene comisión informativa', () => {
  const txRappi = {
    items: [
      { price: 25.5, quantity: 2 },
      { price: 10.1, quantity: 1 },
    ],
    packagingCost: 3.5,
    salesChannel: 'DELIVERY',
    deliveryPlatform: 'rappi',
    platformCommissionPct: 30,
    deliveryCost: 8,
    isDeliveryFree: false,
  };
  const rappiTotals = computeIncomeTotals(txRappi);
  assert.equal(rappiTotals.itemsTotal, 61.1);
  assert.equal(rappiTotals.packagingCost, 3.5);
  assert.equal(rappiTotals.deliveryCostAdded, 0);
  assert.equal(rappiTotals.commissionAmount, 18.33);
  assert.equal(rappiTotals.total, 64.6);
  assert.equal(rappiTotals.netIncome, 46.27);

  const txWhatsappPaid = {
    items: [{ price: 40, quantity: 1 }],
    packagingCost: 2,
    salesChannel: 'DELIVERY',
    deliveryPlatform: 'whatsapp',
    deliveryCost: 7,
    isDeliveryFree: false,
  };
  assert.equal(computeIncomeTotals(txWhatsappPaid).total, 49);

  const txWhatsappFree = { ...txWhatsappPaid, isDeliveryFree: true };
  assert.equal(computeIncomeTotals(txWhatsappFree).total, 42);
  assert.equal(computeIncomeTotals(txWhatsappFree).deliveryCostRaw, 7);
  assert.equal(computeIncomeTotals(txWhatsappFree).deliveryCostAdded, 0);

  // Fallback a amount cuando items está vacío
  assert.equal(computeIncomeTotals({ items: [], amount: 125.456 }).total, 125.46);
});

test('resolveSellPresentations y resolveDefaultSellPresentation filtran uso sell y priorizan base', () => {
  const product = {
    unit: 'kg',
    price: 5,
    presentations: [
      { id: 'buy_only', name: 'Saco compra', factor: 50, usage: ['buy'], isActive: true },
      { id: 'inactive', name: 'Old', factor: 10, usage: ['sell'], isActive: false },
      { id: 'pack', name: 'Bolsa 5kg', factor: 5, price: 24, usage: ['sell'], isActive: true },
      { id: 'base', name: 'Kilo', factor: 1, price: 5, isBase: true, usage: ['buy', 'sell'], isActive: true },
    ],
  };

  const sellPres = resolveSellPresentations(product);
  assert.deepEqual(
    sellPres.map((p) => p.id),
    ['pack', 'base']
  );
  assert.equal(resolveDefaultSellPresentation(product).id, 'base');

  const virtualPres = resolveDefaultSellPresentation({ unit: 'lt', price: 8 });
  assert.equal(virtualPres.id, 'pres_base');
  assert.equal(virtualPres.name, 'LT');
  assert.equal(virtualPres.allowSellByAmount, true);
});

test('evaluateSaleItemMargin aplica políticas warn, require_manager, block y below_cost', () => {
  // Base cost 10, factor 1, minMargin 20% -> floor = 12.50
  const warnResult = evaluateSaleItemMargin({
    netPrice: 11,
    baseUnitCost: 10,
    conversionFactor: 1,
    pricingPolicy: { minMarginPct: 20, belowFloorAction: 'warn', allowBelowCost: false },
    userPermissions: { isManager: false },
  });
  assert.equal(warnResult.status, 'below_floor');
  assert.equal(warnResult.isBlockedByPolicy, false);

  const requireMgrBlocked = evaluateSaleItemMargin({
    netPrice: 11,
    baseUnitCost: 10,
    pricingPolicy: { minMarginPct: 20, belowFloorAction: 'require_manager', allowBelowCost: false },
    userPermissions: { isManager: false },
  });
  assert.equal(requireMgrBlocked.isBlockedByPolicy, true);

  const requireMgrAllowed = evaluateSaleItemMargin({
    netPrice: 11,
    baseUnitCost: 10,
    pricingPolicy: { minMarginPct: 20, belowFloorAction: 'require_manager', allowBelowCost: false },
    userPermissions: { isManager: true, userId: 'mgr-1' },
  });
  assert.equal(requireMgrAllowed.isBlockedByPolicy, false);
  assert.equal(requireMgrAllowed.marginCheck.authorizedBy, 'mgr-1');

  const blockAlways = evaluateSaleItemMargin({
    netPrice: 11,
    baseUnitCost: 10,
    pricingPolicy: { minMarginPct: 20, belowFloorAction: 'block', allowBelowCost: false },
    userPermissions: { isManager: true },
  });
  assert.equal(blockAlways.isBlockedByPolicy, true);

  const belowCost = evaluateSaleItemMargin({
    netPrice: 9,
    baseUnitCost: 10,
    pricingPolicy: { minMarginPct: 20, belowFloorAction: 'warn', allowBelowCost: false },
    userPermissions: { isManager: false },
  });
  assert.equal(belowCost.status, 'below_cost');
  assert.equal(belowCost.isBlockedByPolicy, true);
});

test('validateProductAndCompositionStockPure valida déficit de producto y rendimiento de composición', () => {
  const productsById = new Map([
    ['mat-harina', { uuid: 'mat-harina', description: 'Harina', stock: 1.5, trackStock: true, unit: 'kg' }],
    ['mat-sal', { uuid: 'mat-sal', description: 'Sal', stock: 0, trackStock: false, unit: 'kg' }],
  ]);

  const torta = {
    uuid: 'prod-torta',
    type: 'PRODUCT',
    trackStock: true,
    stock: 1,
    composition: [
      { productId: 'mat-harina', description: 'Harina', quantity: 0.8, yieldFactor: 80, unit: 'kg' }, // 1.0 kg bruto/unidad
      { productId: 'mat-sal', description: 'Sal', quantity: 0.05, unit: 'kg' },
    ],
  };

  // Vender 1 cuando hay 1 en stock -> no produce, sin warning
  const ok = validateProductAndCompositionStockPure(torta, 1, productsById);
  assert.equal(ok.hasStockWarning, false);
  assert.equal(ok.quantityToProduce, 0);

  // Vender 3 cuando hay 1 en stock -> déficit 2 -> necesita 2.0 kg harina, hay 1.5 kg -> both
  const issue = validateProductAndCompositionStockPure(torta, 3, productsById);
  assert.equal(issue.hasProductStockIssue, true);
  assert.equal(issue.hasCompositionStockIssue, true);
  assert.equal(issue.warningType, 'both');
  assert.equal(issue.quantityToProduce, 2);
  assert.equal(issue.compositionValidation.insufficientMaterials.length, 1);
  assert.equal(issue.compositionValidation.insufficientMaterials[0].missing, 0.5);
});

test('buildSaleLineItem construye línea con precisión 3 decimales en baseQuantity, costo congelado y capping', () => {
  const product = {
    uuid: 'prod-aceite',
    description: 'Aceite vegetal',
    type: 'MERCH',
    unit: 'lt',
    price: 10,
    cost: 6,
    costStructure: { materials: 5, mod: 0.7, cif: 0.3 },
    stock: 2,
    trackStock: true,
    presentations: [
      { id: 'pres_lt', name: 'Litro', factor: 1, price: 10, isBase: true, isActive: true, usage: ['sell'], allowSellByAmount: true },
      { id: 'pres_gal', name: 'Galón', factor: 3.785, price: 36, isBase: false, isActive: true, usage: ['sell'] },
    ],
  };

  // Bloquea por stock insuficiente sin proceedAnyway
  const blocked = buildSaleLineItem(
    { presentationId: 'pres_gal', quantity: 1 },
    product,
    { minMarginPct: 20, belowFloorAction: 'warn' },
    { isManager: false }
  );
  assert.equal(blocked.valid, false);
  assert.equal(blocked.item.baseQuantity, 3.785);
  assert.equal(blocked.item.cost, 22.71);
  assert.deepEqual(blocked.item.costStructure, {
    materials: 18.93,
    mod: 2.65,
    cif: 1.14,
  });

  // Permite con proceedAnyway y aplica capping
  const allowed = buildSaleLineItem(
    {
      presentationId: 'pres_gal',
      quantity: 1,
      proceedAnyway: true,
      discount: { type: 'amount', value: 2 },
    },
    product,
    { minMarginPct: 20, belowFloorAction: 'warn' },
    { isManager: false }
  );
  assert.equal(allowed.valid, true);
  assert.equal(allowed.item.price, 34);
  assert.equal(allowed.item.discount.total, 2);
  assert.equal(allowed.item.quantityForStock, 2);
  assert.equal(allowed.item.requestedQuantity, 1);
  assert.equal(allowed.item.actualQuantity, 0.53);

  // Producto nuevo tipo SERVICE
  const service = buildSaleLineItem(
    { description: 'Instalación', type: 'SERVICE', quantity: 1, price: 80, idGenerator: createSeqIds('svc') },
    null
  );
  assert.equal(service.valid, true);
  assert.equal(service.item.unit, 'service');
  assert.equal(service.item.trackStock, false);
  assert.equal(service.item.uuid, 'svc-1');
});

test('calculatePackagingForItems y resolveSalesChannelAndPackaging agrupan envases y resuelven canales', () => {
  const productsById = {
    'prod-1': {
      uuid: 'prod-1',
      deliveryConfig: {
        packaging: [{ productId: 'pkg-box', description: 'Caja', quantity: 1, unit: 'uni', costPerUnit: 1.5 }],
      },
    },
    'prod-2': {
      uuid: 'prod-2',
      deliveryConfig: {
        packaging: [
          { productId: 'pkg-box', description: 'Caja', quantity: 1, unit: 'uni', costPerUnit: 1.5 },
          { productId: 'pkg-bag', description: 'Bolsa', quantity: 0.5, unit: 'uni', costPerUnit: 0.4 },
        ],
      },
    },
  };

  const items = [
    { uuid: 'prod-1', oldOrNewProduct: 'old', quantity: 2, price: 20 },
    { uuid: 'prod-2', oldOrNewProduct: 'old', quantity: 2, price: 15 },
    { uuid: 'prod-new', oldOrNewProduct: 'new', quantity: 1, price: 10 },
  ];

  const pkg = calculatePackagingForItems(items, productsById);
  assert.equal(pkg.packagingItems.length, 2);
  assert.equal(pkg.packagingItems[0].quantity, 4);
  assert.equal(pkg.packagingItems[0].subtotal, 6);
  assert.equal(pkg.packagingItems[1].quantity, 1);
  assert.equal(pkg.packagingCost, 6.4);

  const delivery = resolveSalesChannelAndPackaging(
    { salesChannel: 'DELIVERY', deliveryPlatform: 'rappi', items },
    productsById,
    DEFAULT_DELIVERY_PLATFORMS
  );
  assert.equal(delivery.deliveryPlatformName, 'Rappi');
  assert.equal(delivery.platformCommissionPct, 30);
  assert.equal(delivery.platformCommissionAmount, 24); // 30% de 80 (solo items)
  assert.equal(delivery.packagingCost, 6.4);

  const local = resolveSalesChannelAndPackaging(
    { salesChannel: 'LOCAL', deliveryPlatform: 'rappi', items },
    productsById
  );
  assert.equal(local.deliveryPlatform, null);
  assert.equal(local.packagingCost, 0);
  assert.equal(local.platformCommissionAmount, 0);
});

test('resolveIncomePaymentAndDetraction calcula SPOT (>700), crédito, parcial y sincroniza account', () => {
  const tx = {
    items: [{ price: 1000, quantity: 1 }],
    salesChannel: 'LOCAL',
    userId: 'u-1',
  };

  const spotComplete = resolveIncomePaymentAndDetraction(
    tx,
    { method: 'bank', paymentType: 'complete', detractionRate: 1.5, paymentUuid: 'p-1' },
    { industry: 'cooperativa_agricola', isPremium: true }
  );
  assert.equal(spotComplete.valid, true);
  assert.equal(spotComplete.isSubjectToDetraction, true);
  assert.equal(spotComplete.detractionAmount, 15);
  assert.equal(spotComplete.netAmount, 985);
  assert.equal(spotComplete.paymentPatch.account, 'bank');

  const partial = resolveIncomePaymentAndDetraction(
    tx,
    {
      method: 'cash',
      paymentType: 'partial',
      partialAmount: 300,
      promisedPaymentDate: '2026-12-30',
      paymentUuid: 'p-2',
    },
    { industry: 'retail', isPremium: true }
  );
  assert.equal(partial.valid, true);
  assert.equal(partial.paymentPatch.account, 'cash');
  assert.equal(partial.paymentPatch.paymentStatus, 'partial');
  assert.equal(partial.paymentPatch.totalPaid, 300);
  assert.equal(partial.paymentPatch.balance, 700);
  assert.ok(partial.paymentPatch.promisedPaymentDate instanceof Date);

  const credit = resolveIncomePaymentAndDetraction(
    tx,
    { method: 'yape', paymentType: 'credit', paymentUuid: 'p-3' },
    { isPremium: true }
  );
  assert.equal(credit.valid, true);
  assert.equal(credit.paymentPatch.account, 'yape');
  assert.equal(credit.paymentPatch.paymentStatus, 'pending');
  assert.equal(credit.paymentPatch.totalPaid, 0);
  assert.equal(credit.paymentPatch.balance, 1000);

  const autoComplete = resolveIncomePaymentAndDetraction(
    tx,
    { method: 'cash', paymentType: 'partial', partialAmount: 1000 },
    { isPremium: true }
  );
  assert.equal(autoComplete.autoSwitchedToComplete, true);
  assert.equal(autoComplete.paymentType, 'complete');
  assert.equal(autoComplete.paymentPatch.paymentStatus, 'completed');

  const nonPremium = resolveIncomePaymentAndDetraction(
    tx,
    { method: 'cash', paymentType: 'credit' },
    { isPremium: false }
  );
  assert.equal(nonPremium.blockedByPremium, true);
  assert.equal(nonPremium.paymentType, 'complete');
});
