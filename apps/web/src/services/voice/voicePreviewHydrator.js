/**
 * @file voicePreviewHydrator.js
 * @description Mapper puro y preview headless (sin escrituras a Firestore) desde
 * la respuesta estructurada v1.0 de `processVoiceTransaction` hacia
 * `hydrateTransactionPayload` de la Fase 0 (`transactionRunner.js`).
 *
 * No importa Vue, Pinia ni Firebase SDK (compatible con Node ESM tests y Vite).
 */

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

const normalizeNotes = (...parts) => {
  const clean = parts
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return clean.length > 0 ? clean.join(' | ') : null;
};

/**
 * Mapea una operación extraída por Gemini v1.0 (`operations[i]`) al `rawPayload`
 * que espera `hydrateTransactionPayload` de Fase 0.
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

      const resolvedQty =
        item?.quantity !== null && item?.quantity !== undefined
          ? Number(item.quantity)
          : item?.soldByAmount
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
        soldByAmount:
          item?.soldByAmount !== null && item?.soldByAmount !== undefined
            ? Number(item.soldByAmount)
            : null,
        discount,
        negotiatedPrice:
          item?.negotiatedUnitPrice !== null && item?.negotiatedUnitPrice !== undefined
            ? Number(item.negotiatedUnitPrice)
            : undefined,
      };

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

    return {
      type: 'income',
      items,
      salesChannel: inc.salesChannel || 'LOCAL',
      deliveryPlatform: inc.deliveryPlatform || null,
      deliveryCost:
        inc.deliveryCost !== null && inc.deliveryCost !== undefined
          ? Number(inc.deliveryCost)
          : null,
      isDeliveryFree:
        inc.isDeliveryFree !== null && inc.isDeliveryFree !== undefined
          ? Boolean(inc.isDeliveryFree)
          : null,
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
 * Ejecuta un preview 100% puro e inmutable (SIN escribir en Firestore) de todas
 * las operaciones devueltas por `processVoiceTransaction` pasándolas por
 * `hydrateTransactionPayload` de la Fase 0.
 *
 * @param {Object|null|undefined} voiceResult - Campo `result` retornado por `processVoiceTransaction`
 * @param {Object} [context={}] - Contexto de negocio (`businessId`, `businessType`, `industry`, `productsById`, `clientsById`, `suppliersById`, `expensesById`, `deliveryPlatforms`, `ownerSalaryAmount`, `user`)
 * @returns {{
 *   hydratedOperations: Array<Object>,
 *   unsupportedOperations: Array<Object>,
 *   globalAmbiguities: Array<Object>,
 *   summary: {
 *     totalOperations: number,
 *     validCount: number,
 *     invalidCount: number,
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

  const hydratorContext = {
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

  const hydratedOperations = operations.map((operation, idx) => {
    const rawPayload = mapVoiceOperationToRawPayload(operation, catalog);
    if (!rawPayload) {
      return {
        operationIndex: operation?.operationIndex ?? idx,
        type: operation?.type || 'unknown',
        sourceFragment: operation?.sourceFragment || '',
        confidence: operation?.confidence ?? null,
        ambiguities: Array.isArray(operation?.ambiguities) ? operation.ambiguities : [],
        voiceOperation: operation,
        rawPayload: null,
        hydratedPayload: null,
        totals: null,
        validation: {
          valid: false,
          missingFields: ['type'],
          errorsByStep: { 'Tipo de transacción': 'No se pudo mapear la operación de voz' },
          nextRequiredStep: 'Tipo de transacción',
          summaryMessage: 'No se pudo mapear la operación de voz',
        },
        warnings: [],
        marginIssues: [],
        costIncreaseAlerts: [],
      };
    }

    const hydrated = hydrateTransactionPayload(rawPayload, hydratorContext);
    return {
      operationIndex: operation.operationIndex ?? idx,
      type: operation.type,
      sourceFragment: operation.sourceFragment || '',
      confidence: operation.confidence ?? null,
      ambiguities: Array.isArray(operation.ambiguities) ? operation.ambiguities : [],
      voiceOperation: operation,
      rawPayload,
      hydratedPayload: hydrated.payload,
      totals: hydrated.totals,
      validation: hydrated.validation,
      warnings: hydrated.warnings,
      marginIssues: hydrated.marginIssues,
      costIncreaseAlerts: hydrated.costIncreaseAlerts,
    };
  });

  const validCount = hydratedOperations.filter((op) => op.validation?.valid).length;
  const invalidCount = hydratedOperations.length - validCount;

  return {
    hydratedOperations,
    unsupportedOperations,
    globalAmbiguities,
    summary: {
      totalOperations: hydratedOperations.length,
      validCount,
      invalidCount,
      unsupportedCount: unsupportedOperations.length,
      canRegisterAll: hydratedOperations.length > 0 && invalidCount === 0,
    },
  };
}
