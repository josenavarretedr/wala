/**
 * @file voicePreviewHydrator.js
 * @description Motor puro e inmutable de mapeo, hidratación, evaluación de semáforo
 * (`ready | needs_input | blocked`), sugerencias top-3, validación acumulada de saldos
 * y re-hidratación local instantánea desde la respuesta estructurada v1.0 de
 * `processVoiceTransaction` hacia `hydrateTransactionPayload` de la Fase 0.
 *
 * REGLA CRÍTICA NODE ESM:
 * CERO imports de Vue, Pinia, vue-router, DOM, Firebase SDK ni alias `@/`.
 * Todos los imports locales usan rutas relativas con extensión `.js`.
 */

import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';
import { round2, addMoney, subtractMoney } from '../../utils/mathUtils.js';
import {
  resolveSellPresentations,
  resolveDefaultSellPresentation,
  validateProductAndCompositionStockPure,
  getTransferMaxAmount,
  resolveTransferAccounts,
  buildProductSearchIndex,
  searchProductsByTokens,
  searchEntitiesByTokens,
  buildSearchTokens,
  DEFAULT_DELIVERY_PLATFORMS,
} from '../../domain/transactions/index.js';
import { hydrateTransactionPayload } from '../transactions/transactionRunner.js';

const lookupEntity = (collection, id) => {
  if (!collection || !id) return null;
  if (typeof collection.get === 'function') {
    return collection.get(id) || null;
  }
  if (Array.isArray(collection)) {
    return collection.find((entry) => (entry?.uuid || entry?.id) === id) || null;
  }
  return collection[id] || null;
};

const toMap = (collection) => {
  if (!collection) return new Map();
  if (collection instanceof Map) return collection;
  const map = new Map();
  if (Array.isArray(collection)) {
    for (const item of collection) {
      const id = item?.uuid || item?.id;
      if (id) map.set(id, item);
    }
    return map;
  }
  if (typeof collection === 'object') {
    for (const [key, value] of Object.entries(collection)) {
      map.set(key, value);
    }
  }
  return map;
};

const toProductArray = (collection) => {
  const map = toMap(collection);
  const list = [];
  for (const [key, value] of map.entries()) {
    if (!value || typeof value !== 'object') continue;
    const uuid = value.uuid || value.id || key;
    list.push({
      ...value,
      uuid,
      id: value.id || uuid,
    });
  }
  return list;
};

const toEntityArray = (collection) => {
  const map = toMap(collection);
  const list = [];
  for (const [key, value] of map.entries()) {
    if (!value || typeof value !== 'object') continue;
    const id = value.id || value.uuid || key;
    list.push({
      ...value,
      id,
      uuid: value.uuid || id,
    });
  }
  return list;
};

const isTimestampLike = (value) =>
  value !== null &&
  typeof value === 'object' &&
  typeof value.toDate === 'function' &&
  typeof value.seconds === 'number';

const cloneValue = (value, seen = new WeakMap()) => {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (isTimestampLike(value)) {
    return value;
  }
  if (seen.has(value)) {
    return seen.get(value);
  }
  if (Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for (let i = 0; i < value.length; i += 1) {
      out[i] = cloneValue(value[i], seen);
    }
    return out;
  }
  if (value instanceof Map) {
    const out = new Map();
    seen.set(value, out);
    for (const [k, v] of value.entries()) {
      out.set(k, cloneValue(v, seen));
    }
    return out;
  }
  if (value instanceof Set) {
    const out = new Set();
    seen.set(value, out);
    for (const v of value.values()) {
      out.add(cloneValue(v, seen));
    }
    return out;
  }
  const out = {};
  seen.set(value, out);
  for (const [k, v] of Object.entries(value)) {
    out[k] = cloneValue(v, seen);
  }
  return out;
};

const normalizeNotes = (...parts) => {
  const clean = parts
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return clean.length > 0 ? clean.join(' | ') : null;
};

/**
 * Regla determinista 1 (Benchmark v2):
 * Si un ítem de venta tiene `soldByAmount > 0`, no trae `presentationId` y existe
 * producto en catálogo, resuelve automáticamente la presentación fraccionaria/granel:
 * `allowSellByAmount === true` → `isBase === true` → `resolveDefaultSellPresentation(product)`.
 *
 * @param {Object|null} product
 * @returns {{ presentationId: string, presentationName: string, allowSellByAmount: boolean } | null}
 */
function resolveBulkSellPresentation(product) {
  if (!product || typeof product !== 'object') return null;
  const sellPresentations = resolveSellPresentations(product);
  const chosen =
    sellPresentations.find((p) => p.allowSellByAmount === true) ||
    sellPresentations.find((p) => p.isBase === true) ||
    resolveDefaultSellPresentation(product);

  if (!chosen) return null;
  return {
    presentationId: chosen.id || 'pres_base',
    presentationName: chosen.name || (product.unit || 'UNIDAD').toUpperCase(),
    allowSellByAmount: chosen.allowSellByAmount !== false,
  };
}

/**
 * Regla determinista 2 (Benchmark v2):
 * En `income`, si `salesChannel === 'DELIVERY'`, `deliveryPlatform === 'whatsapp'`,
 * `deliveryCost > 0` y `isDeliveryFree == null`, asume explícitamente `isDeliveryFree = false`.
 */
function resolveWhatsappDeliveryFreeFlag({
  salesChannel,
  deliveryPlatform,
  deliveryCost,
  isDeliveryFree,
}) {
  if (isDeliveryFree !== null && isDeliveryFree !== undefined) {
    return Boolean(isDeliveryFree);
  }
  if (
    salesChannel === 'DELIVERY' &&
    deliveryPlatform === 'whatsapp' &&
    Number(deliveryCost) > 0
  ) {
    return false;
  }
  return null;
}

function resolveBalanceBucket(account) {
  if (account === 'cash') return 'cash';
  if (account === 'bank' || account === 'yape' || account === 'plin') return 'bank';
  return null;
}

function getInitialPaidAmount(tx = {}) {
  if (!tx || typeof tx !== 'object') return 0;
  if (tx.paymentStatus === 'pending') return 0;
  if (tx.acopioId && (!Array.isArray(tx.payments) || tx.payments.length === 0)) {
    return 0;
  }
  if (Array.isArray(tx.payments) && tx.payments.length > 0) {
    const initialPayments = tx.payments.filter((p) => p?.isInitial === true);
    if (initialPayments.length > 0) {
      return round2(
        initialPayments.reduce((sum, p) => addMoney(sum, Number(p?.amount) || 0), 0)
      );
    }
    return round2(Number(tx.payments[0]?.amount) || 0);
  }
  return round2(Number(tx.amount) || 0);
}

function getAvailableBalanceForBucket(dailyBalances, bucket) {
  if (!dailyBalances || typeof dailyBalances !== 'object') return 0;
  if (bucket === 'cash') {
    return round2(Number(dailyBalances.cash ?? dailyBalances.expectedFinalCash ?? 0));
  }
  if (bucket === 'bank') {
    return round2(Number(dailyBalances.bank ?? dailyBalances.expectedFinalBank ?? 0));
  }
  return 0;
}

function parseItemIndexFromField(field) {
  if (typeof field !== 'string') return null;
  const match = field.match(/items\[(\d+)\]/);
  if (!match) return null;
  const idx = Number.parseInt(match[1], 10);
  return Number.isInteger(idx) && idx >= 0 ? idx : null;
}

function findTopProductCandidates(productsList, queries = [], limit = 3) {
  if (!Array.isArray(productsList) || productsList.length === 0) {
    return [];
  }
  const index = buildProductSearchIndex(productsList, { mode: 'transaction' });
  const results = [];
  const seen = new Set();

  const pushUnique = (entry) => {
    if (!entry || entry.isNewProduct) return;
    const key = `${entry.productId}::${entry.variantId || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      productId: entry.productId,
      description: entry.productDescription,
      price: entry.productPrice ?? 0,
      unit: entry.productUnit || 'uni',
      type: entry.type || 'MERCH',
      stock: entry.productStock ?? 0,
      trackStock: Boolean(entry.trackStock),
      hasVariants: Boolean(entry.hasVariants),
      variantId: entry.variantId || null,
      variantLabel: entry.variantLabel || null,
      variantSku: entry.variantSku || null,
      variantStock: entry.variantStock ?? null,
    });
  };

  const cleanQueries = queries
    .map((q) => (typeof q === 'string' ? q.trim() : ''))
    .filter(Boolean);

  for (const query of cleanQueries) {
    const matches = searchProductsByTokens(index, query, {
      limit,
      includeNewFallback: false,
    });
    for (const match of matches) {
      pushUnique(match);
      if (results.length >= limit) return results;
    }
  }

  // Fallback suave por tokens individuales (>= 3 chars) si ninguna búsqueda exacta dio resultados
  if (results.length === 0 && cleanQueries.length > 0) {
    const allTokens = [
      ...new Set(
        cleanQueries.flatMap((q) => buildSearchTokens(q)).filter((t) => t.length >= 3)
      ),
    ];
    if (allTokens.length > 0) {
      const scored = index
        .map((entry) => {
          const text = entry.searchText_lc || entry.productDescription_lc || '';
          let score = 0;
          for (const token of allTokens) {
            if (text.includes(token)) {
              score += 1;
            } else if (token.endsWith('s') && token.length > 3 && text.includes(token.slice(0, -1))) {
              score += 0.8;
            }
          }
          return { entry, score };
        })
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score);

      for (const row of scored) {
        pushUnique(row.entry);
        if (results.length >= limit) return results;
      }
    }
  }

  return results;
}

function findTopClientCandidates(clientsList, queries = [], { excludeAnonymous = false, limit = 3 } = {}) {
  if (!Array.isArray(clientsList) || clientsList.length === 0) {
    return [];
  }
  const pool = excludeAnonymous
    ? clientsList.filter((c) => (c.id || c.uuid) !== ANONYMOUS_CLIENT_ID)
    : clientsList;
  if (pool.length === 0) return [];

  const results = [];
  const seen = new Set();
  const pushUnique = (client) => {
    const id = client.id || client.uuid;
    if (!id || seen.has(id)) return;
    seen.add(id);
    results.push({
      id,
      name: client.name || '',
      phone: client.phone || null,
      rucOrDni: client.rucOrDni || null,
      address: client.address || null,
    });
  };

  const cleanQueries = queries
    .map((q) => (typeof q === 'string' ? q.trim() : ''))
    .filter(Boolean);

  for (const query of cleanQueries) {
    const matches = searchEntitiesByTokens(pool, query, ['name', 'phone', 'rucOrDni']);
    for (const match of matches) {
      pushUnique(match);
      if (results.length >= limit) return results;
    }
  }

  if (results.length === 0 && cleanQueries.length === 0) {
    for (const client of pool.slice(0, limit)) {
      pushUnique(client);
    }
  }

  return results;
}

function findTopSupplierCandidates(suppliersList, queries = [], limit = 3) {
  if (!Array.isArray(suppliersList) || suppliersList.length === 0) {
    return [];
  }

  const results = [];
  const seen = new Set();
  const pushUnique = (supplier) => {
    const id = supplier.id || supplier.uuid;
    if (!id || seen.has(id)) return;
    seen.add(id);
    results.push({
      id,
      name: supplier.name || '',
      phone: supplier.phone || null,
      rucOrDni: supplier.rucOrDni || null,
    });
  };

  const cleanQueries = queries
    .map((q) => (typeof q === 'string' ? q.trim() : ''))
    .filter(Boolean);

  for (const query of cleanQueries) {
    const matches = searchEntitiesByTokens(suppliersList, query, ['name', 'phone', 'rucOrDni']);
    for (const match of matches) {
      pushUnique(match);
      if (results.length >= limit) return results;
    }
  }

  if (results.length === 0 && cleanQueries.length === 0) {
    for (const supplier of suppliersList.slice(0, limit)) {
      pushUnique(supplier);
    }
  }

  return results;
}

function buildNormalizedHydratorContext(context = {}, productsById) {
  return {
    businessId: context.businessId || null,
    businessType: context.businessType || null,
    industry: context.industry || null,
    isPremium: context.isPremium ?? true,
    user: context.user || null,
    userId: context.userId ?? context.user?.uid ?? null,
    registeredBy: context.registeredBy ?? context.user?.email ?? null,
    productsById,
    deliveryPlatforms: context.deliveryPlatforms || undefined,
    pricingPolicy: context.pricingPolicy || null,
    userPermissions: context.userPermissions || null,
    dailyBalances: context.dailyBalances || null,
    idGenerator: context.idGenerator,
    adapters: context.adapters,
  };
}

/**
 * Mapea una operación extraída por Gemini v1.0 (`operations[i]`) al `rawPayload`
 * que espera `hydrateTransactionPayload` de Fase 0, aplicando las 2 reglas
 * deterministas de casos borde (Benchmark v2).
 *
 * @param {Object} operation
 * @param {Object} [catalog={}]
 * @returns {Object|null}
 */
export function mapVoiceOperationToRawPayload(operation, catalog = {}) {
  if (!operation || typeof operation !== 'object') {
    return null;
  }

  const productsById = catalog.productsById || null;
  const clientsById = catalog.clientsById || null;
  const suppliersById = catalog.suppliersById || null;
  const expensesById = catalog.expensesById || null;
  const ownerSalaryAmount = catalog.ownerSalaryAmount ?? null;

  if (operation.type === 'income' && operation.income) {
    const inc = operation.income;
    const rawItems = Array.isArray(inc.items) ? inc.items : [];

    const items = rawItems.map((item) => {
      const matchedProduct = item?.matchedProductId
        ? lookupEntity(productsById, item.matchedProductId)
        : null;
      const isExisting = Boolean(matchedProduct && item?.isNewProduct !== true);

      const discount =
        item?.discountType && Number(item?.discountValue) > 0
          ? {
              type: item.discountType,
              value: Number(item.discountValue),
            }
          : null;

      const soldByAmount =
        item?.soldByAmount !== null && item?.soldByAmount !== undefined
          ? Number(item.soldByAmount)
          : null;

      const resolvedQty =
        item?.quantity !== null && item?.quantity !== undefined
          ? Number(item.quantity)
          : soldByAmount
            ? 0
            : 1;

      const baseItem = {
        oldOrNewProduct: isExisting ? 'old' : 'new',
        selectedProductUuid: isExisting
          ? matchedProduct.uuid || matchedProduct.id
          : undefined,
        description:
          item?.matchedProductName ||
          matchedProduct?.description ||
          matchedProduct?.name ||
          item?.rawName ||
          '',
        type: item?.productType || matchedProduct?.type || 'MERCH',
        unit: item?.unit || matchedProduct?.unit || undefined,
        quantity: resolvedQty,
        presentationId: item?.presentationId || undefined,
        presentationName: item?.presentationName || undefined,
        variantId: item?.variantId || undefined,
        variantLabel: item?.variantLabel || undefined,
        soldByAmount,
        discount,
        negotiatedPrice:
          item?.negotiatedUnitPrice !== null && item?.negotiatedUnitPrice !== undefined
            ? Number(item.negotiatedUnitPrice)
            : undefined,
      };

      // Regla determinista 1: granel por monto sin presentación explícita
      if (soldByAmount > 0 && !baseItem.presentationId && matchedProduct) {
        const bulkPresentation = resolveBulkSellPresentation(matchedProduct);
        if (bulkPresentation) {
          baseItem.presentationId = bulkPresentation.presentationId;
          baseItem.presentationName = bulkPresentation.presentationName;
          if (bulkPresentation.allowSellByAmount) {
            baseItem.allowSellByAmount = true;
          }
        }
      }

      if (item?.unitPrice !== null && item?.unitPrice !== undefined) {
        baseItem.price = Number(item.unitPrice);
        if (!isExisting) {
          baseItem.listPrice = Number(item.unitPrice);
        }
      }

      return baseItem;
    });

    const matchedClient = inc.client?.matchedClientId
      ? lookupEntity(clientsById, inc.client.matchedClientId)
      : null;

    const paymentInput = inc.payment
      ? {
          method: inc.payment.method || null,
          paymentType: inc.payment.paymentType || 'complete',
          partialAmount:
            inc.payment.partialAmount !== null && inc.payment.partialAmount !== undefined
              ? Number(inc.payment.partialAmount)
              : null,
          promisedPaymentDate: inc.payment.promisedPaymentDate || null,
        }
      : null;

    const salesChannel = inc.salesChannel || 'LOCAL';
    const deliveryPlatform = inc.deliveryPlatform || null;
    const deliveryCost =
      inc.deliveryCost !== null && inc.deliveryCost !== undefined
        ? Number(inc.deliveryCost)
        : null;

    // Regla determinista 2: delivery WhatsApp con costo explícito > 0 e isDeliveryFree null
    const isDeliveryFree = resolveWhatsappDeliveryFreeFlag({
      salesChannel,
      deliveryPlatform,
      deliveryCost,
      isDeliveryFree: inc.isDeliveryFree,
    });

    return {
      type: 'income',
      items,
      salesChannel,
      deliveryPlatform,
      deliveryCost,
      isDeliveryFree,
      deliveryAddress:
        inc.deliveryAddress || matchedClient?.address || null,
      clientId: inc.client?.matchedClientId || null,
      clientName:
        inc.client?.matchedClientName ||
        matchedClient?.name ||
        inc.client?.rawName ||
        null,
      notes: normalizeNotes(operation.notes),
      paymentInput,
    };
  }

  if (operation.type === 'expense' && operation.expense) {
    const exp = operation.expense;
    const matchedExpense = exp.matchedExpenseId
      ? lookupEntity(expensesById, exp.matchedExpenseId)
      : null;
    const matchedSupplier = exp.supplier?.matchedSupplierId
      ? lookupEntity(suppliersById, exp.supplier.matchedSupplierId)
      : null;

    const paymentInput = exp.payment
      ? {
          method: exp.payment.method || null,
          paymentType: exp.payment.paymentType || 'complete',
          partialAmount:
            exp.payment.partialAmount !== null && exp.payment.partialAmount !== undefined
              ? Number(exp.payment.partialAmount)
              : null,
        }
      : null;

    const baseExpense = {
      type: 'expense',
      category: exp.category,
      description:
        exp.description ||
        exp.matchedExpenseName ||
        matchedExpense?.description ||
        '',
      amount:
        exp.amount !== null && exp.amount !== undefined
          ? Number(exp.amount)
          : 0,
      notes: normalizeNotes(operation.notes),
      paymentInput,
    };

    if (exp.category === 'owner_draw') {
      return {
        ...baseExpense,
        withdrawalReason: exp.ownerDrawDetails?.withdrawalReason || null,
        preset: 'owner_draw',
      };
    }

    const resolvedExpenseId =
      exp.matchedExpenseId || matchedExpense?.uuid || matchedExpense?.id || null;
    const isExistingExpense = Boolean(resolvedExpenseId);

    const withEntity = {
      ...baseExpense,
      oldOrNewExpense: isExistingExpense ? 'old' : 'new',
      expenseId: resolvedExpenseId,
      existingExpense: isExistingExpense
        ? {
            ...(matchedExpense || {}),
            selectedExpenseId: resolvedExpenseId,
            uuid: matchedExpense?.uuid || resolvedExpenseId,
            oldOrNewExpense: 'old',
            description:
              matchedExpense?.description ||
              exp.matchedExpenseName ||
              baseExpense.description,
          }
        : null,
      supplierId: exp.supplier?.matchedSupplierId || null,
      supplierName:
        exp.supplier?.matchedSupplierName ||
        matchedSupplier?.name ||
        exp.supplier?.rawName ||
        null,
    };

    if (exp.category === 'labor') {
      return {
        ...withEntity,
        recipient: exp.laborDetails?.recipient || null,
        familyMemberName: exp.laborDetails?.familyMemberName || null,
        paylabor: exp.laborDetails?.paylabor || matchedExpense?.paylabor || null,
        ownerSalaryAmount,
      };
    }

    if (exp.category === 'overhead') {
      return {
        ...withEntity,
        overheadUsage:
          exp.overheadDetails?.overheadUsage ||
          matchedExpense?.overheadUsage ||
          null,
      };
    }

    return withEntity;
  }

  if (operation.type === 'transfer' && operation.transfer) {
    const tr = operation.transfer;
    return {
      type: 'transfer',
      fromAccount: tr.fromAccount || null,
      toAccount: tr.toAccount || null,
      amount:
        tr.amount !== null && tr.amount !== undefined
          ? Number(tr.amount)
          : 0,
      notes: normalizeNotes(operation.notes),
    };
  }

  return null;
}

/**
 * Detecta alertas de stock insuficiente en los ítems de una venta hidratada
 * (incluyendo casos donde `validation.valid === true` porque `transactionRunner`
 * mueve el aviso de stock a `warnings[]`).
 */
function detectIncomeStockIssues(hydratedPayload, productsById) {
  if (!hydratedPayload || hydratedPayload.type !== 'income') {
    return [];
  }
  const items = Array.isArray(hydratedPayload.items) ? hydratedPayload.items : [];
  const issues = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || item.oldOrNewProduct === 'new') continue;

    const productId = item.selectedProductUuid || item.uuid;
    const product = lookupEntity(productsById, productId);
    const hasVariant = Boolean(item.variantId);
    const matchedVariant =
      hasVariant && Array.isArray(product?.variantCombos)
        ? product.variantCombos.find((v) => v?.id === item.variantId) || null
        : null;

    const availableStock = hasVariant
      ? Number(item.variantStock ?? matchedVariant?.stock ?? 0)
      : Number(product?.stock ?? item.stock ?? 0);

    const stockValidation = validateProductAndCompositionStockPure(
      {
        uuid: productId,
        type: item.type || product?.type,
        trackStock: item.trackStock ?? product?.trackStock,
        stock: product?.stock ?? item.stock ?? 0,
        variantId: item.variantId || null,
        variantStock: hasVariant ? availableStock : null,
        variantCombos: product?.variantCombos,
        composition: item.composition ?? product?.composition ?? null,
      },
      item.baseQuantity ?? item.quantity ?? 0,
      productsById
    );

    if (stockValidation.hasStockWarning) {
      const proceedAnyway = Boolean(item.proceedAnyway);
      issues.push({
        itemIndex: i,
        itemUuid: item.uuid || productId,
        description: item.description || product?.description || 'Producto',
        requestedBaseQuantity: Number(item.baseQuantity ?? item.quantity ?? 0),
        availableStock,
        unit: item.unit || product?.unit || 'uni',
        warningType: stockValidation.warningType,
        hasProductStockIssue: stockValidation.hasProductStockIssue,
        hasCompositionStockIssue: stockValidation.hasCompositionStockIssue,
        compositionValidation: stockValidation.compositionValidation,
        proceedAnyway,
        requiresConfirmation: !proceedAnyway,
      });
    }
  }

  return issues;
}

/**
 * Determina si una ambigüedad reportada por Gemini sigue sin resolverse tras la
 * hidratación actual y los parches aplicados por el usuario.
 */
function isAmbiguityUnresolved({
  ambiguity,
  hydratedPayload,
  rawDraft,
  validation,
  resolvedSet,
  confidenceReviewed,
}) {
  const code = ambiguity?.code;
  if (!code) return false;
  if (resolvedSet.has(code)) return false;

  const missingFields = new Set(validation?.missingFields || []);
  const tx = hydratedPayload || {};

  switch (code) {
    case 'MISSING_PAYMENT_METHOD': {
      const isCredit =
        tx.paymentStatus === 'pending' || rawDraft?.paymentInput?.paymentType === 'credit';
      if (isCredit) return false;
      const hasMethod = Boolean(tx.account || rawDraft?.paymentInput?.method);
      return !hasMethod || missingFields.has('account') || missingFields.has('paymentStatus');
    }
    case 'MISSING_PRICE': {
      const items = Array.isArray(tx.items) ? tx.items : [];
      if (items.length === 0) return true;
      const idx = parseItemIndexFromField(ambiguity.field);
      if (idx !== null && items[idx]) {
        return !(Number(items[idx].price) > 0);
      }
      return items.some((item) => !(Number(item?.price) > 0));
    }
    case 'MISSING_AMOUNT':
      return !(Number(tx.amount) > 0);
    case 'MISSING_CLIENT_FOR_DELIVERY':
      return !tx.clientId || tx.clientId === ANONYMOUS_CLIENT_ID;
    case 'MISSING_CLIENT_FOR_CREDIT':
      return !tx.clientId;
    case 'MISSING_DELIVERY_ADDRESS':
      return !(typeof tx.deliveryAddress === 'string' && tx.deliveryAddress.trim().length > 0);
    case 'MISSING_SUPPLIER':
      return !tx.supplierId;
    case 'MISSING_LABOR_ROLE':
      return !tx.paylabor;
    case 'MISSING_OVERHEAD_USAGE':
      return !tx.overheadUsage || missingFields.has('splits');
    case 'LOW_CONFIDENCE_TRANSCRIPT':
      return !confidenceReviewed;
    case 'AMBIGUOUS_PRODUCT_MATCH':
    case 'AMBIGUOUS_CLIENT_MATCH':
    case 'AMBIGUOUS_SUPPLIER_MATCH':
    case 'AMBIGUOUS_VARIANT':
    case 'AMBIGUOUS_TRANSFER_DIRECTION':
    default:
      return true;
  }
}

/**
 * Construye los motivos de bloqueo duro (`readiness === 'blocked'`).
 */
function detectBlockReasons({
  rawDraft,
  hydratedPayload,
  marginIssues,
  dailyBalances,
}) {
  const reasons = [];

  if (Array.isArray(marginIssues)) {
    const blockedMargin = marginIssues.filter((m) => m?.isBlockedByPolicy === true);
    if (blockedMargin.length > 0) {
      for (const issue of blockedMargin) {
        reasons.push({
          code: 'MARGIN_BLOCKED_BY_POLICY',
          message: `Precio bajo el mínimo permitido para ${issue.description || 'el producto'}`,
          itemUuid: issue.itemUuid || null,
          floorPrice: issue.floorPrice ?? null,
        });
      }
    }
  }

  const hasBalances = dailyBalances !== null && dailyBalances !== undefined;
  if (hasBalances && hydratedPayload?.type === 'transfer') {
    const fromAccount = hydratedPayload.fromAccount;
    const amount = Number(hydratedPayload.amount || 0);
    if (fromAccount && amount > 0) {
      const maxAmount = getTransferMaxAmount(fromAccount, dailyBalances);
      if (round2(amount) > round2(maxAmount)) {
        const label = fromAccount === 'cash' ? 'Efectivo' : 'Banco';
        reasons.push({
          code: 'INSUFFICIENT_BALANCE',
          account: fromAccount,
          required: round2(amount),
          available: round2(maxAmount),
          message: `Saldo insuficiente en ${label} (Disponible: S/ ${maxAmount.toFixed(2)})`,
        });
      }
    }
  }

  if (hasBalances && hydratedPayload?.type === 'expense') {
    const paymentType = rawDraft?.paymentInput?.paymentType || null;
    const isCredit =
      paymentType === 'credit' || hydratedPayload.paymentStatus === 'pending';

    if (!isCredit && Number(hydratedPayload.amount || 0) > 0) {
      const payAccount =
        rawDraft?.paymentInput?.method ||
        hydratedPayload.payments?.[0]?.account ||
        hydratedPayload.account ||
        null;
      let paidNow = 0;
      if (paymentType === 'partial') {
        paidNow = round2(Number(rawDraft?.paymentInput?.partialAmount || 0));
      } else if (paymentType === 'complete') {
        paidNow = round2(Number(hydratedPayload.amount || 0));
      } else {
        paidNow = getInitialPaidAmount(hydratedPayload);
      }

      if (paidNow > 0 && (payAccount === 'cash' || payAccount === 'bank')) {
        const available = getAvailableBalanceForBucket(dailyBalances, payAccount);
        if (round2(paidNow) > round2(available)) {
          const label = payAccount === 'cash' ? 'Efectivo' : 'Banco';
          reasons.push({
            code: 'INSUFFICIENT_BALANCE',
            account: payAccount,
            required: round2(paidNow),
            available: round2(available),
            message: `Saldo insuficiente en ${label} (Disponible: S/ ${available.toFixed(2)})`,
          });
        }
      }
    }
  }

  return reasons;
}

/**
 * Genera el arreglo deduplicado de `inlineFixes[]` según el mapa de la Sección 4.2.
 */
function buildInlineFixes({
  rawDraft,
  hydratedPayload,
  validation,
  unresolvedAmbiguities,
  stockIssues,
  marginIssues,
  blockReasons,
  productsList,
  productsById,
  clientsList,
  suppliersList,
  deliveryPlatforms,
}) {
  const fixes = [];
  const addedKeys = new Set();
  const addFix = (fix) => {
    const key = `${fix.type}:${fix.field}:${fix.itemIndex ?? ''}`;
    if (addedKeys.has(key)) return;
    addedKeys.add(key);
    fixes.push(fix);
  };

  const tx = hydratedPayload || {};
  const txType = tx.type || rawDraft?.type || 'unknown';
  const missingFields = new Set(validation?.missingFields || []);
  const ambiguityCodes = new Set(unresolvedAmbiguities.map((a) => a.code));

  const ambByCode = (code) => unresolvedAmbiguities.filter((a) => a.code === code);
  const insufficientBalanceBlock = blockReasons.find(
    (b) => b.code === 'INSUFFICIENT_BALANCE'
  );

  // 1. Método de pago
  if (
    ambiguityCodes.has('MISSING_PAYMENT_METHOD') ||
    missingFields.has('account') ||
    missingFields.has('payments') ||
    missingFields.has('paymentStatus') ||
    (txType === 'expense' && insufficientBalanceBlock)
  ) {
    if (txType === 'income') {
      addFix({
        type: 'payment_method',
        field: 'paymentInput.method',
        label: 'Método de pago',
        message: 'Selecciona cómo pagó el cliente',
        options: [
          { value: 'cash', label: 'Efectivo' },
          { value: 'yape', label: 'Yape' },
          { value: 'plin', label: 'Plin' },
          { value: 'bank', label: 'Banco' },
        ],
      });
    } else if (txType === 'expense') {
      addFix({
        type: 'payment_method',
        field: 'paymentInput.method',
        label: insufficientBalanceBlock ? 'Cambiar cuenta o pasar a crédito' : 'Método de pago',
        message: insufficientBalanceBlock
          ? insufficientBalanceBlock.message
          : 'Selecciona desde qué cuenta pagaste',
        options: [
          { value: 'cash', label: 'Efectivo', paymentType: 'complete' },
          { value: 'bank', label: 'Banco', paymentType: 'complete' },
          { value: 'credit', label: 'Crédito / Fiado', paymentType: 'credit' },
        ],
      });
    }
  }

  // 2. Precio faltante o bloqueado por margen en ítems de venta
  if (txType === 'income') {
    const items = Array.isArray(tx.items) ? tx.items : [];
    const priceAmbs = ambByCode('MISSING_PRICE');
    for (const amb of priceAmbs) {
      const idx = parseItemIndexFromField(amb.field) ?? 0;
      addFix({
        type: 'item_price',
        field: `items[${idx}].price`,
        itemIndex: idx,
        label: `Precio de ${items[idx]?.description || 'producto'}`,
        message: amb.message || 'Ingresa el precio unitario',
        currentValue: items[idx]?.price ?? 0,
      });
    }
    if (priceAmbs.length === 0) {
      for (let i = 0; i < items.length; i += 1) {
        if (!(Number(items[i]?.price) > 0)) {
          addFix({
            type: 'item_price',
            field: `items[${i}].price`,
            itemIndex: i,
            label: `Precio de ${items[i]?.description || 'producto'}`,
            message: 'El producto debe tener un precio válido',
            currentValue: items[i]?.price ?? 0,
          });
        }
      }
    }

    // MarginGuard blocked item -> ofrecer ajuste inline de precio
    if (Array.isArray(marginIssues)) {
      for (const issue of marginIssues) {
        if (!issue?.isBlockedByPolicy) continue;
        const idx = items.findIndex((it) => it?.uuid === issue.itemUuid);
        const targetIdx = idx >= 0 ? idx : 0;
        addFix({
          type: 'margin_adjust',
          field: `items[${targetIdx}].price`,
          itemIndex: targetIdx,
          label: `Ajustar precio de ${issue.description || 'producto'}`,
          message: issue.floorPrice
            ? `Precio bajo el mínimo permitido (piso sugerido: S/ ${Number(issue.floorPrice).toFixed(2)})`
            : 'Precio bloqueado por política de margen',
          currentValue: items[targetIdx]?.price ?? 0,
          floorPrice: issue.floorPrice ?? null,
        });
      }
    }
  }

  // 3. Monto faltante en gasto o transferencia
  if (
    (txType === 'expense' || txType === 'transfer') &&
    (ambiguityCodes.has('MISSING_AMOUNT') ||
      (missingFields.has('amount') && !(txType === 'transfer' && insufficientBalanceBlock)))
  ) {
    addFix({
      type: 'amount',
      field: 'amount',
      label: 'Monto',
      message: 'Ingresa un monto mayor a 0',
      currentValue: tx.amount ?? 0,
    });
  }

  // 4. Producto ambiguo (top-3 candidatos)
  for (const amb of ambByCode('AMBIGUOUS_PRODUCT_MATCH')) {
    const idx = parseItemIndexFromField(amb.field) ?? 0;
    const rawItem = Array.isArray(rawDraft?.items) ? rawDraft.items[idx] : null;
    const queries = [
      rawItem?.description,
      ...(Array.isArray(amb.suggestedOptions) ? amb.suggestedOptions : []),
    ].filter(Boolean);
    const candidates = findTopProductCandidates(productsList, queries, 3);
    addFix({
      type: 'product_match',
      field: `items[${idx}]`,
      itemIndex: idx,
      label: `Elegir producto (${rawItem?.description || 'ítem'})`,
      message: amb.message || 'Selecciona el producto exacto del catálogo',
      candidates,
      allowCreateNew: true,
      canOpenManualForNewEntity: candidates.length === 0,
    });
  }

  // 5. Variante ambigua
  for (const amb of ambByCode('AMBIGUOUS_VARIANT')) {
    const idx = parseItemIndexFromField(amb.field) ?? 0;
    const item = Array.isArray(tx.items) ? tx.items[idx] : null;
    const product = item?.selectedProductUuid
      ? lookupEntity(productsById, item.selectedProductUuid)
      : null;
    const variants = Array.isArray(product?.variantCombos)
      ? product.variantCombos
          .filter((v) => v && v.isActive !== false)
          .map((v) => ({
            id: v.id,
            label: v.label || v.sku || 'Variante',
            sku: v.sku || null,
            stock: Number(v.stock || 0),
          }))
      : [];
    addFix({
      type: 'variant',
      field: `items[${idx}].variantId`,
      itemIndex: idx,
      label: `Elegir variante (${item?.description || 'producto'})`,
      message: amb.message || 'Selecciona la variante correcta',
      variants,
    });
  }

  // 6. Cliente faltante o ambiguo (top-3 candidatos)
  const needsClientFix =
    txType === 'income' &&
    (ambiguityCodes.has('MISSING_CLIENT_FOR_DELIVERY') ||
      ambiguityCodes.has('MISSING_CLIENT_FOR_CREDIT') ||
      ambiguityCodes.has('AMBIGUOUS_CLIENT_MATCH') ||
      missingFields.has('clientId'));

  if (needsClientFix) {
    const excludeAnonymous =
      tx.salesChannel === 'DELIVERY' ||
      ambiguityCodes.has('MISSING_CLIENT_FOR_DELIVERY') ||
      ambiguityCodes.has('AMBIGUOUS_CLIENT_MATCH');
    const clientAmb =
      ambByCode('AMBIGUOUS_CLIENT_MATCH')[0] ||
      ambByCode('MISSING_CLIENT_FOR_DELIVERY')[0] ||
      ambByCode('MISSING_CLIENT_FOR_CREDIT')[0] ||
      null;
    const queries = [
      rawDraft?.clientName,
      ...(Array.isArray(clientAmb?.suggestedOptions) ? clientAmb.suggestedOptions : []),
    ].filter(Boolean);
    const candidates = findTopClientCandidates(clientsList, queries, {
      excludeAnonymous,
      limit: 3,
    });
    addFix({
      type: 'client',
      field: 'clientId',
      label: 'Cliente',
      message:
        clientAmb?.message ||
        (tx.salesChannel === 'DELIVERY'
          ? 'Selecciona un cliente registrado para el delivery'
          : 'Selecciona el cliente para este pago'),
      candidates,
      excludeAnonymous,
      canOpenManualForNewEntity: candidates.length === 0,
    });
  }

  // 7. Dirección de delivery
  if (
    txType === 'income' &&
    (ambiguityCodes.has('MISSING_DELIVERY_ADDRESS') || missingFields.has('deliveryAddress'))
  ) {
    addFix({
      type: 'delivery_address',
      field: 'deliveryAddress',
      label: 'Dirección de entrega',
      message: 'Ingresa la dirección para el delivery',
      currentValue: tx.deliveryAddress || '',
    });
  }

  // 8. Canal / plataforma de delivery
  if (
    txType === 'income' &&
    (missingFields.has('deliveryPlatform') || missingFields.has('platformCommissionPct'))
  ) {
    const platforms = (
      Array.isArray(deliveryPlatforms) && deliveryPlatforms.length > 0
        ? deliveryPlatforms
        : DEFAULT_DELIVERY_PLATFORMS
    ).filter((p) => p && p.enabled !== false);
    addFix({
      type: 'sales_channel',
      field: 'deliveryPlatform',
      label: 'Canal y plataforma de delivery',
      message: 'Selecciona la plataforma de delivery',
      channels: [
        { value: 'LOCAL', label: 'Local' },
        { value: 'TAKEAWAY', label: 'Para llevar' },
        { value: 'DELIVERY', label: 'Delivery' },
      ],
      platforms: platforms.map((p) => ({
        id: p.id,
        name: p.name,
        defaultCommission: Number(p.defaultCommission || 0),
      })),
    });
  }

  // 9. Proveedor faltante o ambiguo (top-3 candidatos)
  const needsSupplierFix =
    txType === 'expense' &&
    (ambiguityCodes.has('MISSING_SUPPLIER') ||
      ambiguityCodes.has('AMBIGUOUS_SUPPLIER_MATCH') ||
      missingFields.has('supplierId'));

  if (needsSupplierFix) {
    const supplierAmb =
      ambByCode('AMBIGUOUS_SUPPLIER_MATCH')[0] ||
      ambByCode('MISSING_SUPPLIER')[0] ||
      null;
    const queries = [
      rawDraft?.supplierName,
      ...(Array.isArray(supplierAmb?.suggestedOptions) ? supplierAmb.suggestedOptions : []),
    ].filter(Boolean);
    const candidates = findTopSupplierCandidates(suppliersList, queries, 3);
    addFix({
      type: 'supplier',
      field: 'supplierId',
      label: 'Proveedor',
      message: supplierAmb?.message || 'Selecciona el proveedor de este gasto',
      candidates,
      canOpenManualForNewEntity: candidates.length === 0,
    });
  }

  // 10. Rol de personal (paylabor)
  if (
    txType === 'expense' &&
    (ambiguityCodes.has('MISSING_LABOR_ROLE') || missingFields.has('paylabor'))
  ) {
    addFix({
      type: 'paylabor',
      field: 'paylabor',
      label: 'Rol principal del trabajador',
      message: 'Indica en qué área trabaja',
      options: [
        { value: 'DIRECT_SERVICE', label: 'Atención directa' },
        { value: 'PRODUCTION_SUPPORT', label: 'Producción' },
        { value: 'ADMIN_SUPPORT', label: 'Administración' },
      ],
    });
  }

  // 11. Uso de gasto general (overheadUsage)
  if (
    txType === 'expense' &&
    (ambiguityCodes.has('MISSING_OVERHEAD_USAGE') ||
      missingFields.has('overheadUsage') ||
      missingFields.has('splits'))
  ) {
    addFix({
      type: 'overhead_usage',
      field: 'overheadUsage',
      label: 'Uso del gasto',
      message: 'Indica si el gasto es de producción, administración o mixto',
      options: [
        { value: 'PRODUCE', label: 'Producción' },
        { value: 'ADMIN', label: 'Administración' },
        { value: 'MIXED', label: 'Mixto (50/50)', defaultProducePercentage: 0.5 },
      ],
      splitPresets: [
        { label: '50 / 50', producePercentage: 0.5 },
        { label: '70 / 30', producePercentage: 0.7 },
        { label: '30 / 70', producePercentage: 0.3 },
      ],
    });
  }

  // 12. Dirección de transferencia
  if (
    txType === 'transfer' &&
    (ambiguityCodes.has('AMBIGUOUS_TRANSFER_DIRECTION') ||
      missingFields.has('fromAccount') ||
      missingFields.has('toAccount'))
  ) {
    addFix({
      type: 'transfer_direction',
      field: 'fromAccount',
      label: 'Dirección de la transferencia',
      message: 'Elige desde qué cuenta sale el dinero',
      options: [
        { fromAccount: 'cash', toAccount: 'bank', label: 'Efectivo → Banco (Depósito)' },
        { fromAccount: 'bank', toAccount: 'cash', label: 'Banco → Efectivo (Retiro)' },
      ],
    });
  }

  // 13. Confirmación de stock insuficiente
  if (Array.isArray(stockIssues)) {
    for (const issue of stockIssues) {
      if (!issue.requiresConfirmation) continue;
      addFix({
        type: 'stock_confirm',
        field: `items[${issue.itemIndex}].proceedAnyway`,
        itemIndex: issue.itemIndex,
        label: `Stock insuficiente: ${issue.description}`,
        message: `Stock actual: ${issue.availableStock} ${issue.unit}. Confirmar venta igual (descontar hasta 0).`,
        availableStock: issue.availableStock,
        requestedBaseQuantity: issue.requestedBaseQuantity,
        unit: issue.unit,
      });
    }
  }

  // 14. Baja confianza en transcripción
  if (ambiguityCodes.has('LOW_CONFIDENCE_TRANSCRIPT')) {
    const amb = ambByCode('LOW_CONFIDENCE_TRANSCRIPT')[0];
    addFix({
      type: 'low_confidence',
      field: 'confidenceReviewed',
      label: 'Revisar dictado',
      message: amb?.message || 'Revisa los montos y productos antes de guardar.',
    });
  }

  return fixes;
}

function buildItemSummary(hydratedPayload, readiness) {
  if (!hydratedPayload || typeof hydratedPayload !== 'object') {
    return { title: 'Operación sin mapear', total: 0, readiness };
  }
  const total = round2(Number(hydratedPayload.amount || 0));
  if (hydratedPayload.type === 'income') {
    const items = Array.isArray(hydratedPayload.items) ? hydratedPayload.items : [];
    const firstDesc = items[0]?.description || 'Venta';
    const title = items.length > 1 ? `${firstDesc} (+${items.length - 1})` : firstDesc;
    return { title, total, readiness };
  }
  if (hydratedPayload.type === 'expense') {
    return {
      title: hydratedPayload.description || 'Gasto',
      total,
      readiness,
    };
  }
  if (hydratedPayload.type === 'transfer') {
    const fromLabel = hydratedPayload.fromAccount === 'cash' ? 'Efectivo' : hydratedPayload.fromAccount === 'bank' ? 'Banco' : '?';
    const toLabel = hydratedPayload.toAccount === 'cash' ? 'Efectivo' : hydratedPayload.toAccount === 'bank' ? 'Banco' : '?';
    return {
      title: `${fromLabel} → ${toLabel}`,
      total,
      readiness,
    };
  }
  return { title: 'Operación', total, readiness };
}

/**
 * Evalúa un borrador crudo de transacción de voz contra Fase 0 y calcula su
 * semáforo (`ready | needs_input | blocked`), motivos de bloqueo, alertas de stock
 * y controles de resolución rápida (`inlineFixes`).
 *
 * @param {Object|null} rawDraft
 * @param {Object} [voiceMeta={}] - `{ operationIndex, type, sourceFragment, confidence, ambiguities, voiceOperation, resolvedAmbiguityCodes, confidenceReviewed, id }`
 * @param {Object} [context={}]
 * @returns {Object}
 */
export function evaluateVoiceDraftItem(rawDraft, voiceMeta = {}, context = {}) {
  const safeMeta = voiceMeta && typeof voiceMeta === 'object' ? voiceMeta : {};
  const operationIndex = safeMeta.operationIndex ?? safeMeta.voiceOperation?.operationIndex ?? 0;
  const sourceFragment = safeMeta.sourceFragment ?? safeMeta.voiceOperation?.sourceFragment ?? '';
  const confidence = safeMeta.confidence ?? safeMeta.voiceOperation?.confidence ?? null;
  const ambiguities = Array.isArray(safeMeta.ambiguities)
    ? safeMeta.ambiguities
    : Array.isArray(safeMeta.voiceOperation?.ambiguities)
      ? safeMeta.voiceOperation.ambiguities
      : [];
  const resolvedAmbiguityCodes = Array.isArray(safeMeta.resolvedAmbiguityCodes)
    ? [...new Set(safeMeta.resolvedAmbiguityCodes)]
    : [];
  const confidenceReviewed = Boolean(safeMeta.confidenceReviewed);
  const voiceOperation = safeMeta.voiceOperation ?? null;
  const inferredType = rawDraft?.type || safeMeta.type || voiceOperation?.type || 'unknown';

  const baseIdField = safeMeta.id !== undefined ? { id: safeMeta.id } : {};

  if (!rawDraft || typeof rawDraft !== 'object') {
    const validation = {
      valid: false,
      missingFields: ['type'],
      errorsByStep: { 'Tipo de transacción': 'No se pudo mapear la operación de voz' },
      nextRequiredStep: 'Tipo de transacción',
      summaryMessage: 'No se pudo mapear la operación de voz',
    };
    return {
      ...baseIdField,
      operationIndex,
      type: inferredType,
      sourceFragment,
      confidence,
      ambiguities,
      resolvedAmbiguityCodes,
      confidenceReviewed,
      voiceOperation,
      rawPayload: null,
      hydratedPayload: null,
      totals: null,
      validation,
      readiness: 'blocked',
      blockReasons: [
        {
          code: 'UNMAPPABLE_OPERATION',
          message: 'No se pudo mapear la operación de voz',
        },
      ],
      inlineFixes: [],
      warnings: [],
      stockIssues: [],
      marginIssues: [],
      costIncreaseAlerts: [],
      unresolvedAmbiguities: ambiguities,
      summary: { title: 'Operación no reconocida', total: 0, readiness: 'blocked' },
    };
  }

  const productsById = toMap(context.productsById);
  const productsList = toProductArray(context.productsById);
  const clientsList = toEntityArray(context.clientsById);
  const suppliersList = toEntityArray(context.suppliersById);
  const hydratorContext = buildNormalizedHydratorContext(context, productsById);

  const hydrated = hydrateTransactionPayload(rawDraft, hydratorContext);
  const stockIssues = detectIncomeStockIssues(hydrated.payload, productsById);
  const unconfirmedStockIssues = stockIssues.filter((s) => s.requiresConfirmation);

  const resolvedSet = new Set(resolvedAmbiguityCodes);
  const unresolvedAmbiguities = ambiguities.filter((amb) =>
    isAmbiguityUnresolved({
      ambiguity: amb,
      hydratedPayload: hydrated.payload,
      rawDraft,
      validation: hydrated.validation,
      resolvedSet,
      confidenceReviewed,
    })
  );

  const blockReasons = detectBlockReasons({
    rawDraft,
    hydratedPayload: hydrated.payload,
    marginIssues: hydrated.marginIssues,
    dailyBalances: context.dailyBalances || null,
  });

  let readiness = 'ready';
  if (blockReasons.length > 0) {
    readiness = 'blocked';
  } else if (
    !hydrated.validation?.valid ||
    unresolvedAmbiguities.length > 0 ||
    unconfirmedStockIssues.length > 0
  ) {
    readiness = 'needs_input';
  }

  const inlineFixes = buildInlineFixes({
    rawDraft,
    hydratedPayload: hydrated.payload,
    validation: hydrated.validation,
    unresolvedAmbiguities,
    stockIssues,
    marginIssues: hydrated.marginIssues,
    blockReasons,
    productsList,
    productsById,
    clientsList,
    suppliersList,
    deliveryPlatforms: context.deliveryPlatforms,
  });

  return {
    ...baseIdField,
    operationIndex,
    type: hydrated.payload?.type || inferredType,
    sourceFragment,
    confidence,
    ambiguities,
    resolvedAmbiguityCodes,
    confidenceReviewed,
    voiceOperation,
    rawPayload: cloneValue(rawDraft),
    hydratedPayload: hydrated.payload,
    totals: hydrated.totals,
    validation: hydrated.validation,
    readiness,
    blockReasons,
    inlineFixes,
    warnings: hydrated.warnings,
    stockIssues,
    marginIssues: hydrated.marginIssues,
    costIncreaseAlerts: hydrated.costIncreaseAlerts,
    unresolvedAmbiguities,
    summary: buildItemSummary(hydrated.payload, readiness),
  };
}

/**
 * Simula secuencialmente el impacto acumulado en `cash` y `bank` de los ítems
 * seleccionados de un lote (`item.selected !== false`), detectando déficits por
 * cuenta antes de ejecutar el guardado real.
 *
 * @param {Array<Object>} draftItems
 * @param {Object|null} [dailyBalances=null]
 * @returns {{
 *   valid: boolean,
 *   skipped: boolean,
 *   startingBalances: { cash: number, bank: number } | null,
 *   projectedBalances: { cash: number, bank: number } | null,
 *   deficits: Array<{ account: 'cash'|'bank', required: number, available: number, deficit: number, operationIndex: number, draftIndex: number }>,
 *   affectedIndices: number[],
 *   stepImpacts: Array<Object>
 * }}
 */
export function validateVoiceBatchBalances(draftItems = [], dailyBalances = null) {
  if (!dailyBalances || typeof dailyBalances !== 'object') {
    return {
      valid: true,
      skipped: true,
      startingBalances: null,
      projectedBalances: null,
      deficits: [],
      affectedIndices: [],
      stepImpacts: [],
    };
  }

  const startCash = getAvailableBalanceForBucket(dailyBalances, 'cash');
  const startBank = getAvailableBalanceForBucket(dailyBalances, 'bank');
  const running = {
    cash: startCash,
    bank: startBank,
  };

  const deficits = [];
  const affectedIndicesSet = new Set();
  const stepImpacts = [];
  const items = Array.isArray(draftItems) ? draftItems : [];

  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i];
    if (!entry || entry.selected === false) continue;

    const tx = entry.hydratedPayload || entry.rawPayload;
    if (!tx || typeof tx !== 'object') continue;

    const opIndex = entry.operationIndex ?? i;

    if (tx.type === 'income') {
      const paidNow = getInitialPaidAmount(tx);
      const account = tx.payments?.[0]?.account || tx.account || null;
      const bucket = resolveBalanceBucket(account);
      if (paidNow > 0 && bucket) {
        running[bucket] = addMoney(running[bucket], paidNow);
        stepImpacts.push({
          draftIndex: i,
          operationIndex: opIndex,
          type: 'income',
          bucket,
          delta: paidNow,
          balanceAfter: running[bucket],
        });
      }
      continue;
    }

    if (tx.type === 'expense') {
      if (tx.paymentStatus === 'pending') {
        stepImpacts.push({
          draftIndex: i,
          operationIndex: opIndex,
          type: 'expense',
          bucket: null,
          delta: 0,
          balanceAfter: null,
        });
        continue;
      }
      const paidNow = getInitialPaidAmount(tx);
      const account = tx.payments?.[0]?.account || tx.account || null;
      const bucket = resolveBalanceBucket(account);
      if (paidNow > 0 && bucket) {
        const available = running[bucket];
        if (round2(paidNow) > round2(available)) {
          const deficit = round2(paidNow - available);
          deficits.push({
            account: bucket,
            required: round2(paidNow),
            available: round2(available),
            deficit,
            operationIndex: opIndex,
            draftIndex: i,
          });
          affectedIndicesSet.add(i);
        }
        running[bucket] = subtractMoney(running[bucket], paidNow);
        stepImpacts.push({
          draftIndex: i,
          operationIndex: opIndex,
          type: 'expense',
          bucket,
          delta: -paidNow,
          balanceAfter: running[bucket],
        });
      }
      continue;
    }

    if (tx.type === 'transfer') {
      const amount = round2(Number(tx.amount || 0));
      const fromBucket = resolveBalanceBucket(tx.fromAccount);
      const toBucket = resolveBalanceBucket(tx.toAccount);
      if (amount > 0 && fromBucket && toBucket && fromBucket !== toBucket) {
        const available = running[fromBucket];
        if (round2(amount) > round2(available)) {
          const deficit = round2(amount - available);
          deficits.push({
            account: fromBucket,
            required: amount,
            available: round2(available),
            deficit,
            operationIndex: opIndex,
            draftIndex: i,
          });
          affectedIndicesSet.add(i);
        }
        running[fromBucket] = subtractMoney(running[fromBucket], amount);
        running[toBucket] = addMoney(running[toBucket], amount);
        stepImpacts.push({
          draftIndex: i,
          operationIndex: opIndex,
          type: 'transfer',
          fromBucket,
          toBucket,
          amount,
          balanceAfterFrom: running[fromBucket],
          balanceAfterTo: running[toBucket],
        });
      }
    }
  }

  return {
    valid: deficits.length === 0,
    skipped: false,
    startingBalances: { cash: startCash, bank: startBank },
    projectedBalances: { cash: round2(running.cash), bank: round2(running.bank) },
    deficits,
    affectedIndices: [...affectedIndicesSet],
    stepImpacts,
  };
}

/**
 * Aplica un parche inline en memoria sobre un borrador de voz y re-ejecuta
 * `evaluateVoiceDraftItem` localmente (0 llamadas extra a Gemini, `< 5 ms`).
 *
 * @param {Object} draftItem - Resultado previo de `evaluateVoiceDraftItem`
 * @param {Object} [patch={}]
 * @param {Object} [context={}]
 * @returns {Object} Nuevo borrador evaluado (inmutable)
 */
export function applyInlinePatchAndRehydrate(draftItem, patch = {}, context = {}) {
  const safePatch = patch && typeof patch === 'object' ? patch : {};
  const nextRaw = cloneValue(draftItem?.rawPayload || {});
  const resolvedSet = new Set(
    Array.isArray(draftItem?.resolvedAmbiguityCodes)
      ? draftItem.resolvedAmbiguityCodes
      : []
  );
  let confidenceReviewed = Boolean(draftItem?.confidenceReviewed);

  const productsById = toMap(context.productsById);
  const clientsById = toMap(context.clientsById);
  const suppliersById = toMap(context.suppliersById);

  const ensurePaymentInput = () => {
    if (!nextRaw.paymentInput || typeof nextRaw.paymentInput !== 'object') {
      nextRaw.paymentInput = {
        method: null,
        paymentType: 'complete',
        partialAmount: null,
      };
    }
    return nextRaw.paymentInput;
  };

  // Ambigüedades resueltas explícitamente
  if (Array.isArray(safePatch.resolveAmbiguities)) {
    for (const code of safePatch.resolveAmbiguities) {
      if (code) resolvedSet.add(code);
    }
  }

  // Revisión de baja confianza
  if (safePatch.confidenceReviewed !== undefined) {
    confidenceReviewed = Boolean(safePatch.confidenceReviewed);
    if (confidenceReviewed) {
      resolvedSet.add('LOW_CONFIDENCE_TRANSCRIPT');
    }
  }

  // Notas / descripción
  if (safePatch.notes !== undefined) {
    nextRaw.notes = safePatch.notes;
  }
  if (safePatch.description !== undefined) {
    nextRaw.description = safePatch.description;
  }

  // Método y tipo de pago
  const hasPaymentPatch =
    safePatch.account !== undefined ||
    safePatch.paymentMethod !== undefined ||
    safePatch.paymentType !== undefined ||
    safePatch.partialAmount !== undefined ||
    safePatch.promisedPaymentDate !== undefined ||
    safePatch.paymentInput !== undefined;

  if (hasPaymentPatch) {
    const pay = ensurePaymentInput();
    if (safePatch.paymentInput && typeof safePatch.paymentInput === 'object') {
      Object.assign(pay, cloneValue(safePatch.paymentInput));
    }
    const methodInput =
      safePatch.paymentMethod !== undefined ? safePatch.paymentMethod : safePatch.account;
    if (methodInput !== undefined) {
      if (methodInput === 'credit') {
        pay.paymentType = 'credit';
        pay.method = pay.method || 'cash';
        pay.partialAmount = 0;
      } else {
        pay.method = methodInput;
        if (nextRaw.type === 'expense' && pay.paymentType === 'credit' && safePatch.paymentType === undefined) {
          pay.paymentType = 'complete';
        }
      }
      resolvedSet.add('MISSING_PAYMENT_METHOD');
    }
    if (safePatch.paymentType !== undefined) {
      pay.paymentType = safePatch.paymentType;
      if (pay.paymentType === 'credit') {
        pay.method = pay.method || 'cash';
        pay.partialAmount = 0;
      } else if (pay.paymentType === 'complete') {
        pay.partialAmount = null;
      }
      resolvedSet.add('MISSING_PAYMENT_METHOD');
    }
    if (safePatch.partialAmount !== undefined) {
      pay.partialAmount =
        safePatch.partialAmount === null ? null : Number(safePatch.partialAmount);
    }
    if (safePatch.promisedPaymentDate !== undefined) {
      pay.promisedPaymentDate = safePatch.promisedPaymentDate;
    }
    delete nextRaw.account;
    delete nextRaw.payments;
    delete nextRaw.paymentStatus;
    delete nextRaw.totalPaid;
    delete nextRaw.balance;
  }

  // Monto (expense / transfer)
  if (safePatch.amount !== undefined) {
    nextRaw.amount = Number(safePatch.amount);
    if (nextRaw.amount > 0) {
      resolvedSet.add('MISSING_AMOUNT');
    }
    // Si es gasto MIXED, limpiar splits para recalcular con el nuevo monto
    if (nextRaw.type === 'expense' && nextRaw.category === 'overhead' && nextRaw.overheadUsage === 'MIXED') {
      delete nextRaw.splits;
      delete nextRaw.bucket;
    }
  }

  // Ítems de venta (income)
  if (nextRaw.type === 'income') {
    if (!Array.isArray(nextRaw.items)) nextRaw.items = [];

    if (safePatch.productMatch && typeof safePatch.productMatch === 'object') {
      const pm = safePatch.productMatch;
      const idx = pm.itemIndex ?? 0;
      const target = nextRaw.items[idx] ? { ...nextRaw.items[idx] } : {};

      if (pm.createNew) {
        target.oldOrNewProduct = 'new';
        delete target.selectedProductUuid;
        if (pm.description !== undefined) target.description = pm.description;
        if (pm.type !== undefined) target.type = pm.type;
        if (pm.price !== undefined) {
          target.price = Number(pm.price);
          target.listPrice = Number(pm.price);
        }
        resolvedSet.add('AMBIGUOUS_PRODUCT_MATCH');
      } else {
        const productId = pm.productId || pm.selectedProductUuid || pm.uuid;
        const matched = productId ? lookupEntity(productsById, productId) : null;
        target.oldOrNewProduct = 'old';
        target.selectedProductUuid = matched?.uuid || matched?.id || productId;
        target.description =
          matched?.description || matched?.name || pm.description || target.description || '';
        target.type = matched?.type || pm.type || target.type || 'MERCH';
        target.unit = matched?.unit || pm.unit || target.unit;
        delete target.price;
        delete target.listPrice;
        delete target.negotiatedPrice;
        delete target.presentationId;
        delete target.presentationName;
        delete target.allowSellByAmount;
        delete target.variantId;
        delete target.variantLabel;
        delete target.variantSku;
        delete target.variantStock;
        target.proceedAnyway = false;

        if (pm.variantId) {
          target.variantId = pm.variantId;
          target.variantLabel = pm.variantLabel || null;
          target.variantSku = pm.variantSku || null;
          target.variantStock = pm.variantStock ?? null;
          resolvedSet.add('AMBIGUOUS_VARIANT');
        }

        if (Number(target.soldByAmount) > 0 && matched) {
          const bulkPresentation = resolveBulkSellPresentation(matched);
          if (bulkPresentation) {
            target.presentationId = bulkPresentation.presentationId;
            target.presentationName = bulkPresentation.presentationName;
            if (bulkPresentation.allowSellByAmount) {
              target.allowSellByAmount = true;
            }
          }
        }
        resolvedSet.add('AMBIGUOUS_PRODUCT_MATCH');
      }

      nextRaw.items[idx] = target;
    }

    if (safePatch.variant && typeof safePatch.variant === 'object') {
      const idx = safePatch.variant.itemIndex ?? 0;
      if (nextRaw.items[idx]) {
        const target = { ...nextRaw.items[idx] };
        target.variantId = safePatch.variant.variantId ?? safePatch.variant.id ?? null;
        target.variantLabel = safePatch.variant.variantLabel ?? safePatch.variant.label ?? null;
        target.variantSku = safePatch.variant.variantSku ?? safePatch.variant.sku ?? null;
        target.variantStock = safePatch.variant.variantStock ?? safePatch.variant.stock ?? null;
        target.proceedAnyway = false;
        nextRaw.items[idx] = target;
        resolvedSet.add('AMBIGUOUS_VARIANT');
      }
    }

    if (safePatch.itemPrice && typeof safePatch.itemPrice === 'object') {
      const idx = safePatch.itemPrice.itemIndex ?? 0;
      const newPrice = Number(safePatch.itemPrice.price);
      if (nextRaw.items[idx]) {
        const target = { ...nextRaw.items[idx] };
        target.price = newPrice;
        if (target.oldOrNewProduct === 'new') {
          target.listPrice = newPrice;
        }
        delete target.negotiatedPrice;
        delete target.discount;
        nextRaw.items[idx] = target;
        if (newPrice > 0) {
          resolvedSet.add('MISSING_PRICE');
        }
      }
    }

    if (safePatch.itemQuantity && typeof safePatch.itemQuantity === 'object') {
      const idx = safePatch.itemQuantity.itemIndex ?? 0;
      if (nextRaw.items[idx]) {
        nextRaw.items[idx] = {
          ...nextRaw.items[idx],
          quantity: Number(safePatch.itemQuantity.quantity),
        };
      }
    }

    if (safePatch.stockConfirm && typeof safePatch.stockConfirm === 'object') {
      const idx = safePatch.stockConfirm.itemIndex ?? 0;
      if (nextRaw.items[idx]) {
        nextRaw.items[idx] = {
          ...nextRaw.items[idx],
          proceedAnyway: Boolean(safePatch.stockConfirm.proceedAnyway ?? true),
        };
      }
    } else if (safePatch.proceedAnyway !== undefined) {
      nextRaw.items = nextRaw.items.map((item) => ({
        ...item,
        proceedAnyway: Boolean(safePatch.proceedAnyway),
      }));
    }

    // Cliente
    if (safePatch.client && typeof safePatch.client === 'object') {
      const clientId = safePatch.client.id || safePatch.client.uuid || safePatch.client.clientId || null;
      const matched = clientId ? lookupEntity(clientsById, clientId) : null;
      nextRaw.clientId = clientId;
      nextRaw.clientName = matched?.name || safePatch.client.name || null;
      const resolvedAddr = matched?.address || safePatch.client.address || null;
      if (!nextRaw.deliveryAddress && resolvedAddr) {
        nextRaw.deliveryAddress = resolvedAddr;
        resolvedSet.add('MISSING_DELIVERY_ADDRESS');
      }
      if (clientId && clientId !== ANONYMOUS_CLIENT_ID) {
        resolvedSet.add('MISSING_CLIENT_FOR_DELIVERY');
        resolvedSet.add('AMBIGUOUS_CLIENT_MATCH');
      }
      if (clientId) {
        resolvedSet.add('MISSING_CLIENT_FOR_CREDIT');
      }
    } else if (safePatch.clientId !== undefined) {
      const matched = safePatch.clientId ? lookupEntity(clientsById, safePatch.clientId) : null;
      nextRaw.clientId = safePatch.clientId || null;
      nextRaw.clientName = matched?.name || safePatch.clientName || null;
      if (!nextRaw.deliveryAddress && matched?.address) {
        nextRaw.deliveryAddress = matched.address;
        resolvedSet.add('MISSING_DELIVERY_ADDRESS');
      }
      if (nextRaw.clientId && nextRaw.clientId !== ANONYMOUS_CLIENT_ID) {
        resolvedSet.add('MISSING_CLIENT_FOR_DELIVERY');
        resolvedSet.add('AMBIGUOUS_CLIENT_MATCH');
      }
      if (nextRaw.clientId) {
        resolvedSet.add('MISSING_CLIENT_FOR_CREDIT');
      }
    }

    if (safePatch.deliveryAddress !== undefined) {
      nextRaw.deliveryAddress = safePatch.deliveryAddress;
      if (typeof safePatch.deliveryAddress === 'string' && safePatch.deliveryAddress.trim()) {
        resolvedSet.add('MISSING_DELIVERY_ADDRESS');
      }
    }

    // Canal / plataforma / delivery
    const hasChannelPatch =
      safePatch.salesChannel !== undefined ||
      safePatch.deliveryPlatform !== undefined ||
      safePatch.deliveryCost !== undefined ||
      safePatch.isDeliveryFree !== undefined ||
      safePatch.platformCommissionPct !== undefined;

    if (hasChannelPatch) {
      if (safePatch.salesChannel !== undefined) {
        nextRaw.salesChannel = safePatch.salesChannel;
        if (safePatch.salesChannel !== 'DELIVERY') {
          nextRaw.deliveryPlatform = null;
          nextRaw.deliveryCost = null;
          nextRaw.isDeliveryFree = false;
          delete nextRaw.platformCommissionPct;
        }
      }
      if (safePatch.deliveryPlatform !== undefined) {
        nextRaw.deliveryPlatform = safePatch.deliveryPlatform;
        if (safePatch.deliveryPlatform && safePatch.salesChannel === undefined) {
          nextRaw.salesChannel = 'DELIVERY';
        }
        delete nextRaw.platformCommissionPct;
      }
      if (safePatch.deliveryCost !== undefined) {
        nextRaw.deliveryCost =
          safePatch.deliveryCost === null ? null : Number(safePatch.deliveryCost);
      }
      if (safePatch.platformCommissionPct !== undefined) {
        nextRaw.platformCommissionPct =
          safePatch.platformCommissionPct === null
            ? null
            : Number(safePatch.platformCommissionPct);
      }
      if (safePatch.isDeliveryFree !== undefined) {
        nextRaw.isDeliveryFree =
          safePatch.isDeliveryFree === null ? null : Boolean(safePatch.isDeliveryFree);
      } else {
        nextRaw.isDeliveryFree = resolveWhatsappDeliveryFreeFlag({
          salesChannel: nextRaw.salesChannel,
          deliveryPlatform: nextRaw.deliveryPlatform,
          deliveryCost: nextRaw.deliveryCost,
          isDeliveryFree: nextRaw.isDeliveryFree,
        });
      }
    }
  }

  // Parches específicos de gasto (expense)
  if (nextRaw.type === 'expense') {
    if (safePatch.supplier && typeof safePatch.supplier === 'object') {
      const supplierId =
        safePatch.supplier.id || safePatch.supplier.uuid || safePatch.supplier.supplierId || null;
      const matched = supplierId ? lookupEntity(suppliersById, supplierId) : null;
      nextRaw.supplierId = supplierId;
      nextRaw.supplierName = matched?.name || safePatch.supplier.name || null;
      if (supplierId) {
        resolvedSet.add('MISSING_SUPPLIER');
        resolvedSet.add('AMBIGUOUS_SUPPLIER_MATCH');
      }
    } else if (safePatch.supplierId !== undefined) {
      const matched = safePatch.supplierId ? lookupEntity(suppliersById, safePatch.supplierId) : null;
      nextRaw.supplierId = safePatch.supplierId || null;
      nextRaw.supplierName = matched?.name || safePatch.supplierName || null;
      if (nextRaw.supplierId) {
        resolvedSet.add('MISSING_SUPPLIER');
        resolvedSet.add('AMBIGUOUS_SUPPLIER_MATCH');
      }
    }

    if (safePatch.paylabor !== undefined) {
      nextRaw.paylabor = safePatch.paylabor;
      delete nextRaw.bucket;
      delete nextRaw.splits;
      if (safePatch.paylabor) {
        resolvedSet.add('MISSING_LABOR_ROLE');
      }
    }

    const hasOverheadPatch =
      safePatch.overheadUsage !== undefined ||
      safePatch.producePercentage !== undefined ||
      safePatch.produceAmount !== undefined ||
      safePatch.adminAmount !== undefined ||
      safePatch.splits !== undefined;

    if (hasOverheadPatch) {
      if (safePatch.overheadUsage !== undefined) {
        nextRaw.overheadUsage = safePatch.overheadUsage;
        if (safePatch.overheadUsage) {
          resolvedSet.add('MISSING_OVERHEAD_USAGE');
        }
      }
      delete nextRaw.bucket;
      delete nextRaw.splits;
      delete nextRaw.producePercentage;
      delete nextRaw.produceAmount;
      delete nextRaw.adminAmount;

      if (Array.isArray(safePatch.splits)) {
        nextRaw.splits = cloneValue(safePatch.splits);
      } else if (safePatch.producePercentage !== undefined) {
        nextRaw.producePercentage = Number(safePatch.producePercentage);
      } else if (safePatch.produceAmount !== undefined) {
        nextRaw.produceAmount = Number(safePatch.produceAmount);
      } else if (safePatch.adminAmount !== undefined) {
        nextRaw.adminAmount = Number(safePatch.adminAmount);
      } else if (nextRaw.overheadUsage === 'MIXED') {
        nextRaw.producePercentage = 0.5;
      }
    }
  }

  // Parches de transferencia
  if (nextRaw.type === 'transfer') {
    if (safePatch.transferDirection && typeof safePatch.transferDirection === 'object') {
      const resolved = resolveTransferAccounts(
        safePatch.transferDirection.fromAccount,
        safePatch.transferDirection.toAccount
      );
      nextRaw.fromAccount = resolved.fromAccount;
      nextRaw.toAccount = resolved.toAccount;
      resolvedSet.add('AMBIGUOUS_TRANSFER_DIRECTION');
    } else if (safePatch.fromAccount !== undefined || safePatch.toAccount !== undefined) {
      const fromAcc =
        safePatch.fromAccount !== undefined ? safePatch.fromAccount : nextRaw.fromAccount;
      const toAcc =
        safePatch.toAccount !== undefined ? safePatch.toAccount : nextRaw.toAccount;
      const resolved = resolveTransferAccounts(fromAcc, toAcc);
      nextRaw.fromAccount = resolved.fromAccount;
      nextRaw.toAccount = resolved.toAccount;
      if (resolved.fromAccount && resolved.toAccount && resolved.fromAccount !== resolved.toAccount) {
        resolvedSet.add('AMBIGUOUS_TRANSFER_DIRECTION');
      }
    }
  }

  return evaluateVoiceDraftItem(
    nextRaw,
    {
      id: draftItem?.id,
      operationIndex: draftItem?.operationIndex ?? 0,
      type: draftItem?.type || nextRaw.type,
      sourceFragment: draftItem?.sourceFragment || '',
      confidence: draftItem?.confidence ?? null,
      ambiguities: draftItem?.ambiguities || [],
      voiceOperation: draftItem?.voiceOperation || null,
      resolvedAmbiguityCodes: [...resolvedSet],
      confidenceReviewed,
    },
    context
  );
}

/**
 * Ejecuta un preview 100% puro e inmutable (SIN escribir en Firestore) de todas
 * las operaciones devueltas por `processVoiceTransaction` pasándolas por
 * `evaluateVoiceDraftItem` (`hydrateTransactionPayload` + semáforo de autonomía).
 *
 * @param {Object|null|undefined} voiceResult - Campo `result` retornado por `processVoiceTransaction`
 * @param {Object} [context={}]
 * @returns {{
 *   hydratedOperations: Array<Object>,
 *   unsupportedOperations: Array<Object>,
 *   globalAmbiguities: Array<Object>,
 *   summary: {
 *     totalOperations: number,
 *     validCount: number,
 *     invalidCount: number,
 *     readyCount: number,
 *     needsInputCount: number,
 *     blockedCount: number,
 *     unsupportedCount: number,
 *     canRegisterAll: boolean
 *   }
 * }}
 */
export function previewVoiceTransactions(voiceResult, context = {}) {
  const safeResult = voiceResult && typeof voiceResult === 'object' ? voiceResult : {};
  const operations = Array.isArray(safeResult.operations) ? safeResult.operations : [];
  const unsupportedOperations = Array.isArray(safeResult.unsupportedOperations)
    ? safeResult.unsupportedOperations
    : [];
  const globalAmbiguities = Array.isArray(safeResult.globalAmbiguities)
    ? safeResult.globalAmbiguities
    : [];

  const productsById = toMap(context.productsById);
  const clientsById = toMap(context.clientsById);
  const suppliersById = toMap(context.suppliersById);
  const expensesById = toMap(context.expensesById);

  const catalog = {
    productsById,
    clientsById,
    suppliersById,
    expensesById,
    ownerSalaryAmount: context.ownerSalaryAmount ?? null,
  };

  const hydratedOperations = operations.map((operation, idx) => {
    const rawPayload = mapVoiceOperationToRawPayload(operation, catalog);
    return evaluateVoiceDraftItem(
      rawPayload,
      {
        operationIndex: operation?.operationIndex ?? idx,
        type: operation?.type || 'unknown',
        sourceFragment: operation?.sourceFragment || '',
        confidence: operation?.confidence ?? null,
        ambiguities: Array.isArray(operation?.ambiguities) ? operation.ambiguities : [],
        voiceOperation: operation,
      },
      context
    );
  });

  const validCount = hydratedOperations.filter((op) => op.validation?.valid).length;
  const invalidCount = hydratedOperations.length - validCount;
  const readyCount = hydratedOperations.filter((op) => op.readiness === 'ready').length;
  const needsInputCount = hydratedOperations.filter((op) => op.readiness === 'needs_input').length;
  const blockedCount = hydratedOperations.filter((op) => op.readiness === 'blocked').length;

  return {
    hydratedOperations,
    unsupportedOperations,
    globalAmbiguities,
    summary: {
      totalOperations: hydratedOperations.length,
      validCount,
      invalidCount,
      readyCount,
      needsInputCount,
      blockedCount,
      unsupportedCount: unsupportedOperations.length,
      canRegisterAll: hydratedOperations.length > 0 && invalidCount === 0,
    },
  };
}
