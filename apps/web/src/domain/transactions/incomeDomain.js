/**
 * @file incomeDomain.js
 * @description Lógica de dominio 100% pura para flujos de ventas / ingresos (`income`, `order`, `quote`).
 * Sin dependencias de Vue, Pinia, vue-router, DOM ni Firebase SDK.
 * Todos los imports internos usan rutas relativas con extensión `.js` para compatibilidad Node ESM / Vite.
 */

import { round2, addMoney, multiplyMoney, roundStock } from '../../utils/mathUtils.js';
import {
  normalizePresentationFactor,
  isFractionalUnit,
  toBaseQuantity,
  quantityFromAmount,
  applyDiscount,
  evaluateMargin,
  resolveMinMargin,
} from '../../utils/presentationMath.js';
import { DEFAULT_PRICING_POLICY } from '../../constants/presentations.js';
import { calculatePaymentStatus } from '../../utils/paymentCalculator.js';

export const DEFAULT_DELIVERY_PLATFORMS = [
  { id: 'rappi', name: 'Rappi', defaultCommission: 30, enabled: true },
  { id: 'pedidosya', name: 'PedidosYa', defaultCommission: 25, enabled: true },
  { id: 'ubereats', name: 'Uber Eats', defaultCommission: 30, enabled: true },
  { id: 'glovo', name: 'Glovo', defaultCommission: 28, enabled: true },
  { id: 'whatsapp', name: 'WhatsApp Directo', defaultCommission: 0, enabled: true },
];

const defaultIdGenerator = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const lookupById = (collection, id) => {
  if (!collection || !id) return null;
  if (typeof collection.get === 'function') {
    return collection.get(id) || null;
  }
  if (Array.isArray(collection)) {
    return collection.find((entry) => (entry?.uuid || entry?.id) === id) || null;
  }
  return collection[id] || null;
};

/**
 * Calcula los totales autoritativos de una venta/ingreso.
 * Considera items + packagingCost + deliveryCost (WhatsApp directo si no es gratis).
 * La comisión de plataforma es informativa y no reduce el `total` bruto cobrado.
 * @param {Object} tx
 * @returns {{
 *   itemsTotal: number,
 *   packagingCost: number,
 *   deliveryCostRaw: number,
 *   deliveryCostAdded: number,
 *   commissionAmount: number,
 *   total: number,
 *   netIncome: number
 * }}
 */
export function computeIncomeTotals(tx = {}) {
  const items = Array.isArray(tx?.items) ? tx.items : [];
  const packagingCost = round2(Number(tx?.packagingCost) || 0);
  const isDelivery = tx?.salesChannel === 'DELIVERY';
  const isWhatsapp = isDelivery && tx?.deliveryPlatform === 'whatsapp';
  const isFree = tx?.isDeliveryFree === true;
  const deliveryCostRaw = isWhatsapp ? round2(Number(tx?.deliveryCost) || 0) : 0;
  const deliveryCostAdded = isWhatsapp && !isFree ? deliveryCostRaw : 0;

  if (items.length === 0) {
    const fallbackAmount = round2(Number(tx?.amount) || 0);
    return {
      itemsTotal: 0,
      packagingCost,
      deliveryCostRaw,
      deliveryCostAdded,
      commissionAmount: 0,
      total: fallbackAmount,
      netIncome: fallbackAmount,
    };
  }

  const itemsTotal = round2(
    items.reduce((sum, item) => {
      const price = Number(item?.price) || 0;
      const quantity = Number(item?.quantity) || 0;
      return addMoney(sum, multiplyMoney(price, quantity));
    }, 0)
  );

  const commissionPct = isWhatsapp ? 0 : Number(tx?.platformCommissionPct) || 0;
  const commissionAmount =
    isDelivery && !isWhatsapp && commissionPct > 0
      ? round2((itemsTotal * commissionPct) / 100)
      : 0;

  const total = round2(addMoney(addMoney(itemsTotal, packagingCost), deliveryCostAdded));
  const netIncome = round2(itemsTotal - commissionAmount + packagingCost + deliveryCostAdded);

  return {
    itemsTotal,
    packagingCost,
    deliveryCostRaw,
    deliveryCostAdded,
    commissionAmount,
    total,
    netIncome,
  };
}

/**
 * Filtra las presentaciones activas habilitadas para venta (`usage` vacío o incluye `'sell'`).
 * @param {Object} product
 * @returns {Array<Object>}
 */
export function resolveSellPresentations(product) {
  if (!product || !Array.isArray(product.presentations)) {
    return [];
  }
  return product.presentations.filter(
    (p) => p && p.isActive !== false && (!p.usage || p.usage.includes('sell'))
  );
}

/**
 * Resuelve la presentación de venta por defecto para un producto.
 * Prioridad: presentación sell con `isBase` > primera presentación sell > primera activa > virtual `pres_base`.
 * @param {Object} product
 * @returns {Object}
 */
export function resolveDefaultSellPresentation(product = {}) {
  const activePresentations = Array.isArray(product?.presentations)
    ? product.presentations.filter((p) => p && p.isActive !== false)
    : [];
  const sellPresentations = resolveSellPresentations(product);
  const chosen =
    sellPresentations.find((p) => p.isBase) ||
    sellPresentations[0] ||
    activePresentations[0] ||
    null;

  if (chosen) {
    return chosen;
  }

  const unit = product?.unit || null;
  return {
    id: 'pres_base',
    name: (unit || 'UNIDAD').toUpperCase(),
    factor: 1,
    price: Number(product?.price || 0),
    isBase: true,
    isActive: true,
    usage: ['buy', 'sell'],
    minMarginPct: null,
    allowSellByAmount: isFractionalUnit(unit),
  };
}

/**
 * Evalúa margen y bloqueo por política de precios (MarginGuard) para un ítem de venta.
 * @param {Object} params
 * @param {number} params.netPrice
 * @param {number} params.baseUnitCost
 * @param {number} [params.conversionFactor=1]
 * @param {Object|null} [params.presentation=null]
 * @param {Object|null} [params.pricingPolicy=null]
 * @param {Object|null} [params.userPermissions=null]
 * @returns {Object|null}
 */
export function evaluateSaleItemMargin({
  netPrice,
  baseUnitCost,
  conversionFactor = 1,
  presentation = null,
  pricingPolicy = null,
  userPermissions = null,
} = {}) {
  if (!(Number(netPrice) > 0) || !(Number(baseUnitCost) > 0)) {
    return null;
  }

  const policy = {
    minMarginPct: pricingPolicy?.minMarginPct ?? DEFAULT_PRICING_POLICY.minMarginPct,
    belowFloorAction: pricingPolicy?.belowFloorAction ?? DEFAULT_PRICING_POLICY.belowFloorAction,
    allowBelowCost: pricingPolicy?.allowBelowCost ?? DEFAULT_PRICING_POLICY.allowBelowCost,
  };

  const canBypassMargin = Boolean(
    userPermissions?.canBypassMargin ||
      userPermissions?.isCurrentUserManager ||
      userPermissions?.isManager ||
      (Array.isArray(userPermissions?.permissions) &&
        userPermissions.permissions.includes('manage_pricing'))
  );

  const minMarginPct = resolveMinMargin(presentation, policy);
  const evaluation = evaluateMargin({
    netPrice,
    baseCost: baseUnitCost,
    factor: conversionFactor || 1,
    minMarginPct,
    allowBelowCost: Boolean(policy.allowBelowCost || canBypassMargin),
  });

  let isBlockedByPolicy = false;
  if (evaluation.isBlocked) {
    isBlockedByPolicy = true;
  } else if (
    evaluation.status === 'below_floor' &&
    policy.belowFloorAction === 'require_manager' &&
    !canBypassMargin
  ) {
    isBlockedByPolicy = true;
  } else if (
    evaluation.status === 'below_floor' &&
    policy.belowFloorAction === 'block'
  ) {
    isBlockedByPolicy = true;
  }

  return {
    ...evaluation,
    minMarginPct,
    pricingPolicy: policy,
    canBypassMargin,
    isBlockedByPolicy,
    marginCheck: {
      floorPrice: evaluation.floorPrice,
      minMarginPct,
      status: evaluation.status,
      authorizedBy: canBypassMargin
        ? userPermissions?.userId || userPermissions?.uid || 'gerente'
        : null,
    },
  };
}

/**
 * Resuelve el stock disponible de un producto considerando variantes activas si corresponde.
 * @param {Object} product
 * @returns {number}
 */
function resolveAvailableProductStock(product) {
  if (!product) return 0;
  if (product.variantId) {
    if (product.variantStock !== undefined && product.variantStock !== null) {
      return parseFloat(product.variantStock) || 0;
    }
    if (Array.isArray(product.variantCombos)) {
      const matched = product.variantCombos.find((v) => v?.id === product.variantId);
      if (matched) return parseFloat(matched.stock) || 0;
    }
  }
  return parseFloat(product.stock) || 0;
}

/**
 * Validación pura de stock directo y de materiales en composición (sin Firestore ni caché).
 * Replica la lógica exacta de `useCompositionStockValidation.js`.
 * @param {Object} product
 * @param {number} baseQuantity
 * @param {Map<string, Object>|Record<string, Object>|Array<Object>} [productsById=null]
 * @returns {Object}
 */
export function validateProductAndCompositionStockPure(
  product,
  baseQuantity,
  productsById = null
) {
  const requested = Number(baseQuantity) || 0;
  if (!product || requested <= 0) {
    return {
      hasProductStockIssue: false,
      hasCompositionStockIssue: false,
      hasStockWarning: false,
      quantityToProduce: 0,
      compositionValidation: null,
      canProceed: true,
      warningType: null,
    };
  }

  // Nivel 1: stock directo del producto final (si tiene trackStock)
  let hasProductStockIssue = false;
  let quantityToProduce = requested;

  if (product.trackStock) {
    const productStock = resolveAvailableProductStock(product);
    hasProductStockIssue = requested > productStock;
    quantityToProduce = hasProductStockIssue ? requested - productStock : 0;
  }

  // Nivel 2: stock de materiales en composición cuando hay déficit o !trackStock
  const hasComposition = Array.isArray(product.composition) && product.composition.length > 0;
  let compositionValidation;
  let hasCompositionStockIssue = false;

  if (quantityToProduce > 0 && hasComposition) {
    const insufficientMaterials = [];
    const warnings = [];

    for (const material of product.composition) {
      const materialProductId = material?.productId;
      const quantityPerUnit = parseFloat(material?.quantity) || 0;
      const yieldRatio = material?.yieldFactor ? Number(material.yieldFactor) / 100 : 1;
      const grossQuantityPerUnit = quantityPerUnit / yieldRatio;
      const neededQuantity = grossQuantityPerUnit * quantityToProduce;

      const materialProduct = lookupById(productsById, materialProductId);
      if (!materialProduct) {
        warnings.push(`Material ${material?.description || materialProductId} no encontrado`);
        continue;
      }

      if (!materialProduct.trackStock) {
        continue;
      }

      const availableStock = Number(materialProduct.stock ?? 0);
      const neededRounded = roundStock(neededQuantity);
      const availableRounded = roundStock(availableStock);

      if (availableRounded < neededRounded) {
        const missingQuantity = roundStock(neededRounded - availableRounded);
        insufficientMaterials.push({
          productId: materialProductId,
          description: materialProduct.description || material?.description || 'Material sin nombre',
          needed: neededRounded,
          available: availableRounded,
          missing: missingQuantity,
          unit: materialProduct.unit || material?.unit || 'uni',
          quantityPerUnit,
        });
      }
    }

    const valid = insufficientMaterials.length === 0;
    compositionValidation = {
      valid,
      hasComposition: true,
      insufficientMaterials,
      warnings,
      productType: product.type,
      compositionItemsCount: product.composition.length,
    };
    hasCompositionStockIssue = !valid;
  } else {
    compositionValidation = {
      valid: true,
      hasComposition,
      insufficientMaterials: [],
      warnings: [],
    };
  }

  const hasStockWarning = hasProductStockIssue || hasCompositionStockIssue;
  const warningType =
    hasProductStockIssue && hasCompositionStockIssue
      ? 'both'
      : hasProductStockIssue
        ? 'product'
        : hasCompositionStockIssue
          ? 'materials'
          : null;

  return {
    hasProductStockIssue,
    hasCompositionStockIssue,
    hasStockWarning,
    quantityToProduce,
    compositionValidation,
    canProceed: !hasStockWarning,
    warningType,
  };
}

/**
 * Construye y valida una línea de venta (`transaction.items[]`) de forma pura.
 * Integra selección de presentación, granel por monto, descuentos, congelado de costo/costStructure,
 * validación de margen (MarginGuard) y validación de stock/composición.
 * @param {Object} input
 * @param {Object|null} [product=null]
 * @param {Object|null} [pricingPolicy=null]
 * @param {Object|null} [userPermissions=null]
 * @param {Map<string, Object>|Record<string, Object>|Array<Object>|null} [productsById=null]
 * @returns {{ valid: boolean, errors: string[], item: Object, marginEvaluation: Object|null, stockValidation: Object|null }}
 */
export function buildSaleLineItem(
  input = {},
  product = null,
  pricingPolicy = null,
  userPermissions = null,
  productsById = null
) {
  const errors = [];
  const generateId =
    typeof input.idGenerator === 'function' ? input.idGenerator : defaultIdGenerator;

  const oldOrNewProduct =
    input.oldOrNewProduct || (product ? 'old' : 'new');
  const isNew = oldOrNewProduct === 'new';

  const type = product?.type || input.type || 'MERCH';
  const unit =
    type === 'SERVICE'
      ? 'service'
      : input.unit || product?.unit || 'uni';
  const trackStock =
    type === 'SERVICE'
      ? false
      : isNew
        ? input.trackStock !== undefined
          ? Boolean(input.trackStock)
          : type === 'MERCH'
        : Boolean(input.trackStock ?? product?.trackStock ?? false);

  const selectedProductUuid = isNew
    ? input.selectedProductUuid || input.uuid || generateId()
    : product?.uuid || input.selectedProductUuid || input.uuid;
  const itemUuid = selectedProductUuid;

  // Presentación
  const sellPresentations = product ? resolveSellPresentations(product) : [];
  let chosenPresentation = null;
  if (input.presentationId && sellPresentations.length > 0) {
    chosenPresentation = sellPresentations.find((p) => p.id === input.presentationId) || null;
  }
  if (!chosenPresentation) {
    chosenPresentation = resolveDefaultSellPresentation(
      product || {
        unit,
        price: input.listPrice ?? input.price ?? 0,
        presentations: input.presentations || [],
      }
    );
  }

  const presentationId = input.presentationId || chosenPresentation.id || 'pres_base';
  const presentationName = input.presentationName || chosenPresentation.name || (unit || 'UNIDAD').toUpperCase();
  const conversionFactor = normalizePresentationFactor(
    input.conversionFactor ?? chosenPresentation.factor ?? 1
  );

  // Precio de lista
  const defaultPresPrice =
    chosenPresentation.price !== undefined && chosenPresentation.price !== null
      ? Number(chosenPresentation.price)
      : Number(product?.price ?? input.price ?? 0);
  const listPrice = round2(
    Number(
      input.listPrice !== undefined && input.listPrice !== null
        ? input.listPrice
        : input.price !== undefined && input.price !== null && isNew
          ? input.price
          : defaultPresPrice
    )
  );

  // Cantidad y venta a granel por monto objetivo
  let presQty = Number(input.quantity || 0);
  let price =
    input.price !== undefined && input.price !== null ? round2(Number(input.price)) : listPrice;
  let soldByAmount = input.soldByAmount ?? null;

  if (
    input.soldByAmount !== undefined &&
    input.soldByAmount !== null &&
    Number(input.soldByAmount) > 0 &&
    Boolean(chosenPresentation.allowSellByAmount ?? input.allowSellByAmount)
  ) {
    const granelResult = quantityFromAmount({
      amount: input.soldByAmount,
      unitPrice: listPrice > 0 ? listPrice : price > 0 ? price : 1,
    });
    presQty = granelResult.quantity;
    price = granelResult.adjustedPrice;
    soldByAmount = granelResult.targetAmount;
  }

  // Descuentos o precio final negociado
  let discount = null;
  if (input.negotiatedPrice !== undefined && input.negotiatedPrice !== null) {
    const targetP = Math.max(0, Number(input.negotiatedPrice) || 0);
    const diff = Math.max(0, listPrice - targetP);
    const res = applyDiscount({ listPrice, type: 'amount', value: diff });
    price = res.netPrice;
    discount = {
      type: 'amount',
      value: diff,
      amountPerUnit: res.amountPerUnit,
      discountPct: res.discountPct,
      total: round2(res.amountPerUnit * presQty),
    };
  } else if (input.discount && input.discount.type && Number(input.discount.value) > 0) {
    const res = applyDiscount({
      listPrice,
      type: input.discount.type,
      value: input.discount.value,
    });
    price = res.netPrice;
    discount = {
      type: input.discount.type,
      value: input.discount.value,
      amountPerUnit: res.amountPerUnit,
      discountPct: res.discountPct,
      total: round2(res.amountPerUnit * presQty),
    };
  }

  const description = (input.description ?? product?.description ?? '').trim();
  if (!description) {
    errors.push('La descripción del producto es requerida');
  }
  if (!(presQty > 0)) {
    errors.push('La cantidad debe ser mayor a 0');
  }

  // Costo base y congelado por presentación
  const baseUnitCost = Number(input.baseUnitCost ?? product?.cost ?? input.cost ?? 0);
  if (!price && !baseUnitCost) {
    errors.push('El producto debe tener un precio o costo válido');
  }

  const baseQuantity = toBaseQuantity(presQty, conversionFactor);
  const frozenCost = round2(baseUnitCost * conversionFactor);
  const rawCostStructure = input.costStructure || product?.costStructure || null;
  const costStructure = rawCostStructure
    ? {
        materials: round2(Number(rawCostStructure.materials ?? baseUnitCost) * conversionFactor),
        mod: round2(Number(rawCostStructure.mod ?? 0) * conversionFactor),
        cif: round2(Number(rawCostStructure.cif ?? 0) * conversionFactor),
      }
    : {
        materials: frozenCost,
        mod: 0,
        cif: 0,
      };

  // Variantes
  const hasVariants = Boolean(input.hasVariants ?? product?.hasVariants);
  const variantId = input.variantId ?? null;
  const matchedVariant =
    variantId && Array.isArray(product?.variantCombos)
      ? product.variantCombos.find((v) => v?.id === variantId) || null
      : null;
  const variantLabel = input.variantLabel ?? matchedVariant?.label ?? null;
  const variantSku = input.variantSku ?? matchedVariant?.sku ?? null;
  const variantStock =
    input.variantStock !== undefined && input.variantStock !== null
      ? Number(input.variantStock)
      : matchedVariant
        ? Number(matchedVariant.stock || 0)
        : null;
  const stock = product ? Number(product.stock ?? 0) : input.stock ?? null;
  const composition = input.composition ?? product?.composition ?? null;

  // Evaluación de margen
  const marginEvaluation = description
    ? evaluateSaleItemMargin({
        netPrice: price,
        baseUnitCost,
        conversionFactor,
        presentation: chosenPresentation,
        pricingPolicy,
        userPermissions,
      })
    : null;

  if (marginEvaluation?.isBlockedByPolicy) {
    errors.push('Venta bloqueada por política de margen');
  }

  // Validación de stock y composición
  const proceedAnyway = Boolean(input.proceedAnyway);
  const stockValidation = !isNew
    ? validateProductAndCompositionStockPure(
        {
          uuid: selectedProductUuid,
          type,
          trackStock,
          stock,
          variantId,
          variantStock,
          variantCombos: product?.variantCombos,
          composition,
        },
        baseQuantity,
        productsById
      )
    : null;

  if (stockValidation?.hasStockWarning && !proceedAnyway) {
    errors.push('Stock insuficiente (requiere confirmación para proceder igual)');
  }

  // Capping de cantidad para descuento de stock (paridad con transactionStore.addItemToTransaction)
  const item = {
    uuid: itemUuid,
    selectedProductUuid,
    description,
    quantity: presQty,
    price,
    listPrice,
    cost: frozenCost,
    baseUnitCost,
    costStructure,
    oldOrNewProduct,
    type,
    unit,
    stock,
    trackStock,
    proceedAnyway,
    composition,
    compositionStockValidation: stockValidation?.compositionValidation || null,
    hasVariants,
    variantId,
    variantLabel,
    variantSku,
    variantStock,
    hasPresentations: Boolean(
      input.hasPresentations ?? product?.hasPresentations ?? (Array.isArray(product?.presentations) && product.presentations.length > 0)
    ),
    presentations: product?.presentations || input.presentations || [],
    presentationId,
    presentationName,
    conversionFactor,
    baseQuantity,
    discount,
    soldByAmount,
    marginCheck: marginEvaluation?.marginCheck || null,
  };

  if (trackStock && proceedAnyway) {
    const availableStock = variantId ? parseFloat(variantStock) || 0 : parseFloat(stock) || 0;
    const actualBaseQuantity = Math.min(baseQuantity, availableStock);
    item.requestedQuantity = presQty;
    item.actualQuantity =
      conversionFactor > 0 ? round2(actualBaseQuantity / conversionFactor) : actualBaseQuantity;
    item.quantityForStock = actualBaseQuantity;
  } else if (trackStock) {
    item.quantityForStock = baseQuantity;
  }

  return {
    valid: errors.length === 0,
    errors,
    item,
    marginEvaluation,
    stockValidation,
  };
}

/**
 * Calcula los envases y empaques necesarios para una lista de ítems en TAKEAWAY o DELIVERY.
 * Ignora productos nuevos (`oldOrNewProduct === 'new'`) y agrupa envases por `productId`.
 * @param {Array<Object>} items
 * @param {Map<string, Object>|Record<string, Object>|Array<Object>} productsById
 * @returns {{ packagingItems: Array<Object>, packagingCost: number }}
 */
export function calculatePackagingForItems(items = [], productsById = null) {
  if (!Array.isArray(items) || items.length === 0 || !productsById) {
    return { packagingItems: [], packagingCost: 0 };
  }

  const allPackaging = [];

  for (const item of items) {
    if (!item || item.oldOrNewProduct === 'new') continue;

    const productId = item.uuid || item.selectedProductUuid;
    if (!productId) continue;

    const product = lookupById(productsById, productId);
    const packagingList = product?.deliveryConfig?.packaging;
    if (!Array.isArray(packagingList) || packagingList.length === 0) continue;

    const itemQty = Number(item.quantity) || 0;
    for (const pkg of packagingList) {
      if (!pkg?.productId) continue;
      const totalQty = round2((Number(pkg.quantity) || 0) * itemQty);
      const costPerUnit = Number(pkg.costPerUnit || 0);

      const existing = allPackaging.find((p) => p.productId === pkg.productId);
      if (existing) {
        existing.quantity = round2(existing.quantity + totalQty);
        existing.subtotal = round2(existing.quantity * existing.costPerUnit);
      } else {
        allPackaging.push({
          productId: pkg.productId,
          description: pkg.description,
          quantity: totalQty,
          unit: pkg.unit || 'uni',
          costPerUnit,
          subtotal: round2(totalQty * costPerUnit),
        });
      }
    }
  }

  const packagingCost = round2(
    allPackaging.reduce((sum, pkg) => sum + (Number(pkg.subtotal) || 0), 0)
  );

  return { packagingItems: allPackaging, packagingCost };
}

/**
 * Resuelve canal de venta, plataforma, comisión, costo de envío y empaques de una venta.
 * @param {Object} tx
 * @param {Map<string, Object>|Record<string, Object>|Array<Object>|null} [productsById=null]
 * @param {Array<Object>} [deliveryPlatforms=DEFAULT_DELIVERY_PLATFORMS]
 * @returns {Object}
 */
export function resolveSalesChannelAndPackaging(
  tx = {},
  productsById = null,
  deliveryPlatforms = DEFAULT_DELIVERY_PLATFORMS
) {
  const platforms =
    Array.isArray(deliveryPlatforms) && deliveryPlatforms.length > 0
      ? deliveryPlatforms
      : DEFAULT_DELIVERY_PLATFORMS;

  const salesChannel = tx?.salesChannel || 'LOCAL';
  const items = Array.isArray(tx?.items) ? tx.items : [];
  const itemsTotal = round2(
    items.reduce((sum, item) => addMoney(sum, multiplyMoney(Number(item?.price) || 0, Number(item?.quantity) || 0)), 0)
  );

  if (salesChannel === 'LOCAL') {
    return {
      salesChannel: 'LOCAL',
      deliveryPlatform: null,
      deliveryPlatformName: '',
      platformCommissionPct: null,
      platformCommissionAmount: 0,
      deliveryCost: 0,
      isDeliveryFree: false,
      packagingItems: [],
      packagingCost: 0,
      netIncome: itemsTotal,
      hasFinancialImpact: false,
    };
  }

  const { packagingItems, packagingCost } = productsById
    ? calculatePackagingForItems(items, productsById)
    : {
        packagingItems: Array.isArray(tx?.packagingItems) ? [...tx.packagingItems] : [],
        packagingCost: round2(
          (Array.isArray(tx?.packagingItems) ? tx.packagingItems : []).reduce(
            (sum, p) => sum + (Number(p?.subtotal) || 0),
            0
          )
        ),
      };

  if (salesChannel === 'TAKEAWAY') {
    return {
      salesChannel: 'TAKEAWAY',
      deliveryPlatform: null,
      deliveryPlatformName: '',
      platformCommissionPct: null,
      platformCommissionAmount: 0,
      deliveryCost: 0,
      isDeliveryFree: false,
      packagingItems,
      packagingCost,
      netIncome: round2(itemsTotal + packagingCost),
      hasFinancialImpact: packagingCost > 0,
    };
  }

  // DELIVERY
  const deliveryPlatform = tx?.deliveryPlatform || null;
  const matchedPlatform = platforms.find((p) => p.id === deliveryPlatform) || null;
  const deliveryPlatformName =
    deliveryPlatform === 'custom'
      ? tx?.deliveryPlatformName || 'Plataforma'
      : matchedPlatform?.name || tx?.deliveryPlatformName || '';

  let platformCommissionPct;
  let platformCommissionAmount;
  let deliveryCost;
  let isDeliveryFree;

  if (deliveryPlatform === 'whatsapp') {
    platformCommissionPct = 0;
    platformCommissionAmount = 0;
    deliveryCost = round2(Math.max(0, Number(tx?.deliveryCost) || 0));
    isDeliveryFree = tx?.isDeliveryFree === true;
  } else {
    platformCommissionPct =
      tx?.platformCommissionPct !== undefined && tx?.platformCommissionPct !== null
        ? Number(tx.platformCommissionPct)
        : matchedPlatform
          ? Number(matchedPlatform.defaultCommission || 0)
          : null;
    platformCommissionAmount =
      platformCommissionPct && platformCommissionPct > 0
        ? round2((itemsTotal * platformCommissionPct) / 100)
        : 0;
    deliveryCost = 0;
    isDeliveryFree = false;
  }

  const deliveryAdded = deliveryPlatform === 'whatsapp' && !isDeliveryFree ? deliveryCost : 0;
  const netIncome = round2(itemsTotal - platformCommissionAmount + packagingCost + deliveryAdded);
  const hasFinancialImpact =
    platformCommissionAmount > 0 ||
    packagingCost > 0 ||
    (deliveryPlatform === 'whatsapp' && deliveryCost > 0);

  return {
    salesChannel: 'DELIVERY',
    deliveryPlatform,
    deliveryPlatformName,
    platformCommissionPct,
    platformCommissionAmount,
    deliveryCost,
    isDeliveryFree,
    packagingItems,
    packagingCost,
    netIncome,
    hasFinancialImpact,
  };
}

/**
 * Formatea una fecha `Date` como `YYYY-MM-DD` para inputs de fecha.
 * @param {Date} date
 * @returns {string}
 */
export function formatDateInputValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Resuelve el pago, abono parcial/crédito, fecha prometida y detracción SPOT para una venta.
 * @param {Object} tx
 * @param {Object} paymentInput
 * @param {string} paymentInput.method - 'cash' | 'bank' | 'yape' | 'plin'
 * @param {'complete'|'partial'|'credit'} [paymentInput.paymentType='complete']
 * @param {number|null} [paymentInput.partialAmount=0]
 * @param {number} [paymentInput.detractionRate=1.5]
 * @param {string|Date|null} [paymentInput.promisedPaymentDate=null]
 * @param {string} [paymentInput.userId='unknown']
 * @param {string|null} [paymentInput.paymentUuid=null]
 * @param {Object|null} [paymentInput.paymentDate=null]
 * @param {Object} [businessContext={}]
 * @param {string|null} [businessContext.industry=null]
 * @param {boolean} [businessContext.isPremium=true]
 * @returns {Object}
 */
export function resolveIncomePaymentAndDetraction(tx = {}, paymentInput = {}, businessContext = {}) {
  const totals = computeIncomeTotals(tx);
  const totalAmount = totals.total;
  const method = paymentInput?.method || null;
  let paymentType = paymentInput?.paymentType || 'complete';
  const isPremium = businessContext?.isPremium ?? true;

  // Detracción SPOT (cooperativa agrícola y total > S/ 700)
  const isCooperativaAgricola = businessContext?.industry === 'cooperativa_agricola';
  const isSubjectToDetraction = isCooperativaAgricola && totalAmount > 700;
  const detractionRate = Number(paymentInput?.detractionRate ?? 1.5) || 0;
  const detractionAmount = isSubjectToDetraction
    ? round2(totalAmount * (detractionRate / 100))
    : 0;
  const netAmount = isSubjectToDetraction
    ? round2(Math.max(0, totalAmount - detractionAmount))
    : totalAmount;

  const detractionData = isSubjectToDetraction
    ? {
        isSubjectToDetraction: true,
        detractionRate,
        detractionAmount,
        netAmount,
        detractionAccount: 'detraction',
      }
    : {
        isSubjectToDetraction: false,
        detractionRate: null,
        detractionAmount: 0,
        netAmount: 0,
        detractionAccount: 'detraction',
      };

  let error = null;
  let autoSwitchedToComplete = false;
  let blockedByPremium = false;
  let partialAmount = round2(Number(paymentInput?.partialAmount) || 0);

  if ((paymentType === 'partial' || paymentType === 'credit') && !isPremium) {
    blockedByPremium = true;
    paymentType = 'complete';
    partialAmount = 0;
  } else if (paymentType === 'partial') {
    if (partialAmount <= 0) {
      error = 'El monto del abono debe ser mayor a 0';
    } else if (partialAmount >= totalAmount) {
      paymentType = 'complete';
      partialAmount = 0;
      autoSwitchedToComplete = true;
    }
  } else if (paymentType === 'credit') {
    partialAmount = 0;
  }

  const balance =
    paymentType === 'credit'
      ? totalAmount
      : paymentType === 'partial' && partialAmount > 0
        ? round2(Math.max(totalAmount - partialAmount, 0))
        : 0;

  const isPartial = paymentType === 'partial' || paymentType === 'credit';
  const paidAmount = paymentType === 'partial' ? partialAmount : paymentType === 'credit' ? 0 : null;

  let promisedPaymentDate = null;
  if (isPartial && paymentInput?.promisedPaymentDate) {
    if (paymentInput.promisedPaymentDate instanceof Date) {
      promisedPaymentDate = paymentInput.promisedPaymentDate;
    } else if (typeof paymentInput.promisedPaymentDate === 'string') {
      const parsed = paymentInput.promisedPaymentDate.includes('T')
        ? new Date(paymentInput.promisedPaymentDate)
        : new Date(`${paymentInput.promisedPaymentDate}T23:59:59`);
      if (!Number.isNaN(parsed.getTime())) {
        promisedPaymentDate = parsed;
      }
    }
  }

  const paymentUuid = paymentInput?.paymentUuid || defaultIdGenerator();
  const paymentDate = paymentInput?.paymentDate || new Date();

  let paymentPatch = null;
  if (method && !error) {
    if (isPartial) {
      const payments = [
        {
          uuid: paymentUuid,
          amount: paidAmount,
          isInitial: true,
          date: paymentDate,
          account: method,
          notes: paidAmount === 0 ? 'Crédito total (sin abono)' : 'Pago inicial',
          registeredBy: paymentInput?.userId || tx?.userId || 'unknown',
        },
      ];
      const statusFields = calculatePaymentStatus({
        ...tx,
        total: totalAmount,
        payments,
      });
      paymentPatch = {
        account: method,
        payments,
        paymentStatus: statusFields.paymentStatus,
        totalPaid: statusFields.totalPaid,
        balance: statusFields.balance,
        promisedPaymentDate,
        ...detractionData,
      };
    } else {
      paymentPatch = {
        account: method,
        payments: [],
        paymentStatus: 'completed',
        totalPaid: totalAmount,
        balance: 0,
        promisedPaymentDate: null,
        ...detractionData,
      };
    }
  }

  return {
    valid: Boolean(method) && !error,
    error,
    method,
    paymentType,
    isPartial,
    paidAmount,
    balance,
    totalAmount,
    isCooperativaAgricola,
    isSubjectToDetraction,
    detractionRate,
    detractionAmount,
    netAmount,
    detractionData,
    promisedPaymentDate,
    autoSwitchedToComplete,
    blockedByPremium,
    paymentPatch,
  };
}
