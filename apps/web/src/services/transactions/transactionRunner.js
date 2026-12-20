/**
 * @file transactionRunner.js
 * @description Motor headless e inmutable de hidratación, validación y ejecución de
 * transacciones WALA (apto para Voz, Whisper + LLM y multisolicitudes secuenciales).
 *
 * REGLA CRÍTICA NODE ESM:
 * CERO imports de Vue, Pinia, vue-router, DOM, Firebase SDK, `uuid` ni alias `@/`.
 * Todos los imports locales usan ruta relativa con extensión `.js`.
 */

import {
  round2,
  addMoney,
  subtractMoney,
  multiplyMoney,
  roundStock,
  addStock,
  subtractStock,
} from '../../utils/mathUtils.js';
import {
  normalizePresentationFactor,
  toBaseQuantity,
  toBaseUnitCost,
  isFractionalUnit,
  computeWeightedAverageCost,
} from '../../utils/presentationMath.js';
import { calculatePaymentStatus } from '../../utils/paymentCalculator.js';
import { classifyStatementLine } from '../../utils/statementLineClassifier.js';
import { classifyOverhead } from '../../utils/overheadClassifier.js';
import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';
import {
  createTransactionExecutionState,
  ensureCheckpointEntry,
  runIdempotentStep,
  computeIncomeTotals,
  buildSaleLineItem,
  resolveSalesChannelAndPackaging,
  resolveIncomePaymentAndDetraction,
  applyExpenseTypePreset,
  buildMaterialPurchaseItem,
  computeMaterialsTotal,
  configureMaterialsExpense,
  configureLaborExpense,
  configureOverheadExpense,
  configureOwnerDrawExpense,
  applyExpenseTemplate,
  resolveExpensePayment,
  validateTransactionDraft,
  DEFAULT_DELIVERY_PLATFORMS,
} from '../../domain/transactions/index.js';

/**
 * Error lanzado cuando un borrador no supera la validación estricta antes de
 * ejecutar cualquier escritura en adapters.
 */
export class TransactionValidationError extends Error {
  /**
   * @param {string} message
   * @param {Object} validation
   */
  constructor(message, validation = {}) {
    super(message || validation?.summaryMessage || 'La transacción no es válida');
    this.name = 'TransactionValidationError';
    this.code = 'VALIDATION_ERROR';
    this.validation = validation;
    this.missingFields = Array.isArray(validation?.missingFields)
      ? [...validation.missingFields]
      : [];
    this.errorsByStep =
      validation?.errorsByStep && typeof validation.errorsByStep === 'object'
        ? { ...validation.errorsByStep }
        : {};
  }
}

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

const isTimestampLike = (value) =>
  value !== null &&
  typeof value === 'object' &&
  typeof value.toDate === 'function' &&
  typeof value.seconds === 'number';

/**
 * Deep-clone inmutable que preserva `Date` y objetos tipo Firestore `Timestamp`
 * por duck-typing (`toDate()` + `seconds`).
 * @template T
 * @param {T} value
 * @param {WeakMap<object, any>} [seen]
 * @returns {T}
 */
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
    const cloned = [];
    seen.set(value, cloned);
    for (let i = 0; i < value.length; i += 1) {
      cloned[i] = cloneValue(value[i], seen);
    }
    return cloned;
  }
  if (value instanceof Map) {
    const cloned = new Map();
    seen.set(value, cloned);
    for (const [k, v] of value.entries()) {
      cloned.set(k, cloneValue(v, seen));
    }
    return cloned;
  }
  if (value instanceof Set) {
    const cloned = new Set();
    seen.set(value, cloned);
    for (const v of value.values()) {
      cloned.add(cloneValue(v, seen));
    }
    return cloned;
  }
  const cloned = {};
  seen.set(value, cloned);
  for (const [k, v] of Object.entries(value)) {
    cloned[k] = cloneValue(v, seen);
  }
  return cloned;
};

const lookupProduct = (productsById, productId) => {
  if (!productsById || !productId) return null;
  if (typeof productsById.get === 'function') {
    return productsById.get(productId) || null;
  }
  if (Array.isArray(productsById)) {
    return productsById.find((entry) => (entry?.uuid || entry?.id) === productId) || null;
  }
  return productsById[productId] || null;
};

const detectProductsContainerKind = (productsById) => {
  if (productsById instanceof Map) return 'map';
  if (Array.isArray(productsById)) return 'array';
  if (productsById && typeof productsById === 'object') return 'object';
  return 'map';
};

const cloneProductsToMap = (productsById) => {
  const map = new Map();
  if (!productsById) return map;

  if (productsById instanceof Map) {
    for (const [key, value] of productsById.entries()) {
      map.set(key, cloneValue(value));
    }
    return map;
  }
  if (Array.isArray(productsById)) {
    for (const entry of productsById) {
      const id = entry?.uuid || entry?.id;
      if (id) {
        map.set(id, cloneValue(entry));
      }
    }
    return map;
  }
  if (typeof productsById === 'object') {
    for (const [key, value] of Object.entries(productsById)) {
      map.set(key, cloneValue(value));
    }
  }
  return map;
};

const exportProductsFromMap = (productsMap, kind) => {
  if (kind === 'array') {
    return [...productsMap.values()].map((p) => cloneValue(p));
  }
  if (kind === 'object') {
    const obj = {};
    for (const [key, value] of productsMap.entries()) {
      obj[key] = cloneValue(value);
    }
    return obj;
  }
  return cloneProductsToMap(productsMap);
};

const cloneBalances = (dailyBalances) => {
  if (!dailyBalances || typeof dailyBalances !== 'object') return null;
  const cash = round2(Number(dailyBalances.cash ?? dailyBalances.expectedFinalCash ?? 0));
  const bank = round2(Number(dailyBalances.bank ?? dailyBalances.expectedFinalBank ?? 0));
  return {
    ...cloneValue(dailyBalances),
    cash,
    bank,
    expectedFinalCash: cash,
    expectedFinalBank: bank,
  };
};

const createNowTimestamp = (adapters) => {
  if (typeof adapters?.createTimestamp === 'function') {
    return adapters.createTimestamp();
  }
  return new Date();
};

const formatDayId = (dateInput = new Date()) => {
  const d =
    dateInput instanceof Date
      ? dateInput
      : isTimestampLike(dateInput)
        ? dateInput.toDate()
        : new Date(dateInput);
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const year = safe.getFullYear();
  const month = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const safeFireAndForget = (fn) => {
  try {
    const maybePromise = fn();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch {
    // Hooks opcionales fire-and-forget nunca deben abortar la transacción.
  }
};

const normalizeAdapters = (rawAdapters = {}) => {
  const a = rawAdapters && typeof rawAdapters === 'object' ? rawAdapters : {};
  return {
    createTransaction: a.createTransaction,
    createStockLog: a.createStockLog,
    getProductById: a.getProductById,
    createProductItem: a.createProductItem,
    updateProduct: a.updateProduct,
    createExpenseWithLog: a.createExpenseWithLog,
    addLogToExpense: a.addLogToExpense,
    updateExpenseMetadata: a.updateExpenseMetadata,
    getExpenseById: a.getExpenseById,
    findExpenseByDescription: a.findExpenseByDescription,
    processMaterialPurchases:
      typeof a.processMaterialPurchases === 'function' ? a.processMaterialPurchases : null,
    createTimestamp:
      typeof a.createTimestamp === 'function' ? a.createTimestamp : () => new Date(),
    startOperationChain:
      typeof a.startOperationChain === 'function'
        ? a.startOperationChain
        : () => ({ addStep: async () => {}, finish: async () => {} }),
    logTransactionOperation:
      typeof a.logTransactionOperation === 'function'
        ? a.logTransactionOperation
        : async () => null,
    updateSupplierMetadata:
      typeof a.updateSupplierMetadata === 'function' ? a.updateSupplierMetadata : null,
    trackTransactionCreated:
      typeof a.trackTransactionCreated === 'function' ? a.trackTransactionCreated : null,
    onExpenseStoreReset:
      typeof a.onExpenseStoreReset === 'function' ? a.onExpenseStoreReset : null,
  };
};

const addStepError = (errorsByStep, missingFieldsSet, stepLabel, field, message) => {
  if (!errorsByStep[stepLabel]) {
    errorsByStep[stepLabel] = message;
  } else if (!errorsByStep[stepLabel].includes(message)) {
    errorsByStep[stepLabel] = `${errorsByStep[stepLabel]}; ${message}`;
  }
  if (field) {
    missingFieldsSet.add(field);
  }
};

const isPrebuiltSaleItem = (item) =>
  Boolean(
    item &&
      typeof item === 'object' &&
      item.uuid &&
      item.costStructure &&
      typeof item.costStructure === 'object' &&
      item.conversionFactor !== undefined &&
      item.baseQuantity !== undefined &&
      item.baseQuantity !== null &&
      item.baseUnitCost !== undefined &&
      item.baseUnitCost !== null &&
      item.type &&
      item.trackStock !== undefined &&
      !item.negotiatedPrice
  );

const isPrebuiltMaterialItem = (item) =>
  Boolean(
    item &&
      typeof item === 'object' &&
      item.uuid &&
      item.productId &&
      item.conversionFactor !== undefined &&
      item.baseQuantity !== undefined &&
      item.baseQuantity !== null &&
      item.baseUnitCost !== undefined &&
      item.baseUnitCost !== null &&
      item.totalCost !== undefined &&
      item.totalCost !== null &&
      !item.isCustomPackage
  );

const normalizeCostStructure = (rawCostStructure, fallbackCost) => {
  const safeCost = round2(Number(fallbackCost) || 0);
  if (rawCostStructure && typeof rawCostStructure === 'object') {
    return {
      materials: Number(rawCostStructure.materials ?? safeCost ?? 0),
      mod: Number(rawCostStructure.mod ?? 0),
      cif: Number(rawCostStructure.cif ?? 0),
    };
  }
  return {
    materials: safeCost,
    mod: 0,
    cif: 0,
  };
};

const resolveIncomeGrossTotal = (tx = {}) => {
  const items = Array.isArray(tx?.items) ? tx.items : [];
  const itemsTotal = items.reduce((sum, item) => {
    return addMoney(sum, multiplyMoney(Number(item?.price) || 0, Number(item?.quantity) || 0));
  }, 0);
  const packagingTotal = Number(tx?.packagingCost) || 0;
  const isFree = tx?.isDeliveryFree === true;
  const deliveryTotal =
    tx?.salesChannel === 'DELIVERY' && tx?.deliveryPlatform === 'whatsapp' && !isFree
      ? Number(tx?.deliveryCost) || 0
      : 0;
  return {
    itemsTotal: round2(itemsTotal),
    packagingTotal: round2(packagingTotal),
    deliveryTotal: round2(deliveryTotal),
    totalAmount: addMoney(addMoney(itemsTotal, packagingTotal), deliveryTotal),
  };
};

const synthesizeInitialPayment = (amount, account, userId, timestamp) => [
  {
    uuid: defaultIdGenerator(),
    amount: round2(Number(amount) || 0),
    isInitial: true,
    date: timestamp,
    account: account || 'cash',
    notes: 'Pago completo al registrar',
    registeredBy: userId || 'unknown',
  },
];

const getInitialPaidAmountForBalance = (tx = {}) => {
  if (tx?.acopioId && (!Array.isArray(tx.payments) || tx.payments.length === 0)) {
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
  return round2(Number(tx?.amount) || 0);
};

const resolveBalanceBucket = (account) => {
  if (account === 'cash') return 'cash';
  if (account === 'bank' || account === 'yape' || account === 'plin') return 'bank';
  return null;
};

const applyBalanceDelta = (balances, account, delta) => {
  if (!balances || !delta) return;
  const bucket = resolveBalanceBucket(account);
  if (!bucket) return;

  if (bucket === 'cash') {
    const current = Number(balances.cash ?? balances.expectedFinalCash ?? 0);
    const next = delta >= 0 ? addMoney(current, delta) : subtractMoney(current, Math.abs(delta));
    balances.cash = next;
    balances.expectedFinalCash = next;
  } else {
    const current = Number(balances.bank ?? balances.expectedFinalBank ?? 0);
    const next = delta >= 0 ? addMoney(current, delta) : subtractMoney(current, Math.abs(delta));
    balances.bank = next;
    balances.expectedFinalBank = next;
  }
};

/**
 * Hidrata y valida un payload crudo de transacción de forma 100% pura e inmutable.
 * Nunca muta `rawPayload`, `context.dailyBalances` ni `context.productsById`.
 *
 * @param {Object} rawPayload
 * @param {Object} [context={}]
 * @returns {{
 *   payload: Object,
 *   totals: Object|null,
 *   validation: Object,
 *   warnings: string[],
 *   marginIssues: Object[],
 *   costIncreaseAlerts: Object[]
 * }}
 */
export function hydrateTransactionPayload(rawPayload, context = {}) {
  const base = rawPayload && typeof rawPayload === 'object' ? cloneValue(rawPayload) : {};
  const generateId =
    typeof context.idGenerator === 'function' ? context.idGenerator : defaultIdGenerator;

  const payload = { ...base };
  const warnings = [];
  const marginIssues = [];
  const costIncreaseAlerts = [];
  const extraErrorsByStep = {};
  const extraMissingFields = new Set();
  let totals = null;

  // Estampar metadatos base
  payload.uuid = payload.uuid || generateId();
  payload.userId =
    payload.userId ?? context.userId ?? context.user?.uid ?? context.user?.id ?? null;
  payload.registeredBy =
    payload.registeredBy ??
    context.registeredBy ??
    context.user?.email ??
    context.user?.displayName ??
    payload.userId ??
    'unknown';
  if (context.businessId && !payload.businessId) {
    payload.businessId = context.businessId;
  }

  // Extraer directivas transitorias de input (no persisten en el documento final)
  const paymentInput = base.paymentInput || null;
  const presetDirective = base.preset ?? base.expensePreset ?? null;
  const withdrawalReason = base.withdrawalReason ?? null;
  const recipientDirective = base.recipient ?? null;
  const familyMemberName = base.familyMemberName ?? null;
  const ownerSalaryAmount = base.ownerSalaryAmount ?? null;
  const produceAmount = base.produceAmount ?? null;
  const adminAmount = base.adminAmount ?? null;
  const producePercentage = base.producePercentage ?? null;
  const existingExpenseDirective = base.existingExpense ?? null;

  delete payload.paymentInput;
  delete payload.preset;
  delete payload.withdrawalReason;
  delete payload.recipient;
  delete payload.familyMemberName;
  delete payload.ownerSalaryAmount;
  delete payload.produceAmount;
  delete payload.adminAmount;
  delete payload.producePercentage;
  delete payload.existingExpense;

  const nowTimestamp = createNowTimestamp(context.adapters);

  if (payload.type === 'income') {
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    payload.items = rawItems.map((rawItem) => {
      const lookupId = rawItem?.selectedProductUuid || rawItem?.productId || rawItem?.uuid;
      const product = lookupProduct(context.productsById, lookupId);

      if (isPrebuiltSaleItem(rawItem)) {
        const factor = normalizePresentationFactor(rawItem.conversionFactor || 1);
        const isPres = factor !== 1;
        const cost = rawItem.cost !== undefined && rawItem.cost !== null ? Number(rawItem.cost) : 0;
        const baseUnitCost =
          rawItem.baseUnitCost !== undefined && rawItem.baseUnitCost !== null
            ? Number(rawItem.baseUnitCost)
            : round2(isPres ? cost / factor : cost);
        const resolvedType = rawItem.type || 'MERCH';
        const resolvedTrackStock =
          resolvedType === 'SERVICE'
            ? false
            : resolvedType === 'MERCH'
              ? true
              : Boolean(rawItem.trackStock);
        const baseQuantity =
          rawItem.baseQuantity !== undefined &&
          rawItem.baseQuantity !== null &&
          Number.isFinite(Number(rawItem.baseQuantity))
            ? toBaseQuantity(Number(rawItem.baseQuantity), 1)
            : toBaseQuantity(rawItem.quantity, factor);
        const normalized = {
          ...rawItem,
          uuid: rawItem.uuid || rawItem.selectedProductUuid || generateId(),
          selectedProductUuid: rawItem.selectedProductUuid || rawItem.uuid,
          conversionFactor: factor,
          baseQuantity,
          cost,
          baseUnitCost,
          costStructure: normalizeCostStructure(rawItem.costStructure, cost),
          type: resolvedType,
          unit: resolvedType === 'SERVICE' ? 'service' : rawItem.unit || 'uni',
          trackStock: resolvedTrackStock,
        };
        if (normalized.marginCheck && normalized.marginCheck.status && normalized.marginCheck.status !== 'ok') {
          const hasAuth = Boolean(normalized.marginCheck.authorizedBy);
          const blocked =
            normalized.marginCheck.status === 'below_cost' &&
            !hasAuth &&
            !context.pricingPolicy?.allowBelowCost &&
            !context.userPermissions?.canBypassMargin;
          marginIssues.push({
            itemUuid: normalized.uuid,
            description: normalized.description,
            ...normalized.marginCheck,
            isBlockedByPolicy: blocked,
          });
          if (blocked) {
            addStepError(
              extraErrorsByStep,
              extraMissingFields,
              'Detalles ingreso',
              'items',
              `Venta bloqueada por política de margen: ${normalized.description || normalized.uuid}`
            );
          }
        }
        return normalized;
      }

      const built = buildSaleLineItem(
        { ...rawItem, idGenerator: generateId },
        product,
        context.pricingPolicy || null,
        context.userPermissions || null,
        context.productsById || null
      );

      if (built.marginEvaluation && built.marginEvaluation.status !== 'ok') {
        marginIssues.push({
          itemUuid: built.item.uuid,
          description: built.item.description,
          ...built.marginEvaluation,
        });
        if (built.marginEvaluation.isBlockedByPolicy) {
          addStepError(
            extraErrorsByStep,
            extraMissingFields,
            'Detalles ingreso',
            'items',
            `Venta bloqueada por política de margen: ${built.item.description || built.item.uuid}`
          );
        }
      }

      if (built.stockValidation?.hasStockWarning) {
        warnings.push(
          `Stock insuficiente para ${built.item.description || built.item.uuid}`
        );
      }

      if (!built.valid) {
        for (const err of built.errors) {
          if (err === 'Stock insuficiente (requiere confirmación para proceder igual)') {
            continue;
          }
          if (err === 'Venta bloqueada por política de margen') {
            continue;
          }
          addStepError(extraErrorsByStep, extraMissingFields, 'Detalles ingreso', 'items', err);
        }
      }

      return built.item;
    });

    // Resolver canal y empaques (preservando packagingCost existente si no se pasó productsById)
    const hasProductsById = Boolean(context.productsById);
    const preservedPackagingItems = Array.isArray(payload.packagingItems)
      ? payload.packagingItems
      : [];
    const preservedPackagingCost = round2(Number(payload.packagingCost) || 0);

    const channelInfo = resolveSalesChannelAndPackaging(
      payload,
      hasProductsById ? context.productsById : null,
      context.deliveryPlatforms || DEFAULT_DELIVERY_PLATFORMS
    );

    payload.salesChannel = channelInfo.salesChannel;
    payload.deliveryPlatform = channelInfo.deliveryPlatform;
    payload.deliveryPlatformName = channelInfo.deliveryPlatformName;
    payload.platformCommissionPct = channelInfo.platformCommissionPct;
    payload.platformCommissionAmount = channelInfo.platformCommissionAmount;
    payload.deliveryCost = channelInfo.deliveryCost;
    payload.isDeliveryFree = channelInfo.isDeliveryFree;

    if (!hasProductsById && channelInfo.salesChannel !== 'LOCAL') {
      payload.packagingItems = preservedPackagingItems;
      payload.packagingCost =
        preservedPackagingItems.length > 0 ? channelInfo.packagingCost : preservedPackagingCost;
    } else {
      payload.packagingItems = channelInfo.packagingItems;
      payload.packagingCost = channelInfo.packagingCost;
    }

    // Totales autoritativos
    totals = computeIncomeTotals(payload);
    payload.amount = totals.total;
    payload.platformCommissionAmount = totals.commissionAmount;

    // Pago y detracción SPOT
    const isSpotEligible =
      context.industry === 'cooperativa_agricola' && totals.total > 700;

    if (paymentInput) {
      const payResult = resolveIncomePaymentAndDetraction(
        payload,
        {
          ...paymentInput,
          userId: paymentInput.userId ?? payload.userId ?? 'unknown',
          paymentDate: paymentInput.paymentDate ?? nowTimestamp,
        },
        {
          industry: context.industry,
          isPremium: context.isPremium,
        }
      );
      if (payResult.paymentPatch) {
        Object.assign(payload, payResult.paymentPatch);
      } else {
        payload.isSubjectToDetraction = payResult.detractionData.isSubjectToDetraction;
        payload.detractionRate = payResult.detractionData.detractionRate;
        payload.detractionAmount = payResult.detractionData.detractionAmount;
        payload.netAmount = payResult.detractionData.netAmount;
        payload.detractionAccount = payResult.detractionData.detractionAccount;
      }
      if (!payResult.valid && payResult.error) {
        addStepError(
          extraErrorsByStep,
          extraMissingFields,
          'Método de pago',
          'payments',
          payResult.error
        );
      }
    } else if (isSpotEligible) {
      const spotMethod = payload.account || payload.payments?.[0]?.account || null;
      const spotResult = resolveIncomePaymentAndDetraction(
        payload,
        {
          method: spotMethod,
          paymentType: 'complete',
          detractionRate: payload.detractionRate ?? 1.5,
          userId: payload.userId ?? 'unknown',
          paymentDate: nowTimestamp,
        },
        {
          industry: context.industry,
          isPremium: context.isPremium,
        }
      );
      Object.assign(payload, spotResult.detractionData);
    }

    // Sintetizar payments[0] inicial si está vacío y existe cuenta
    if (
      (!Array.isArray(payload.payments) || payload.payments.length === 0) &&
      payload.account &&
      totals.total > 0
    ) {
      payload.payments = synthesizeInitialPayment(
        totals.total,
        payload.account,
        payload.userId,
        nowTimestamp
      );
      payload.payments[0].uuid = generateId();
    }

    // Recalcular estado de pago
    const calc = calculatePaymentStatus({
      ...payload,
      total: totals.total,
      amount: totals.total,
    });
    payload.paymentStatus = calc.paymentStatus;
    payload.totalPaid = calc.totalPaid;
    payload.balance = calc.balance;

    // Cliente anónimo solo si no es delivery y está pagada completa
    if (
      !payload.clientId &&
      payload.salesChannel !== 'DELIVERY' &&
      payload.paymentStatus === 'completed'
    ) {
      payload.clientId = ANONYMOUS_CLIENT_ID;
      payload.clientName = payload.clientName || 'Cliente Anónimo';
    }

    payload.statementLine = classifyStatementLine(payload);
    payload.processingStatus = 'pending';
  } else if (payload.type === 'expense') {
    let working = payload;

    if (presetDirective || base.category === 'owner_draw') {
      working = applyExpenseTypePreset(working, {
        category: working.category,
        preset: presetDirective,
      });
    }

    if (existingExpenseDirective) {
      working = applyExpenseTemplate(working, existingExpenseDirective, {
        businessType: context.businessType,
      });
    }

    if (working.category === 'materials') {
      if (!working.bucket) {
        working = configureMaterialsExpense(working, context.businessType);
      }

      const rawMaterials = Array.isArray(working.materialItems) ? working.materialItems : [];
      working.materialItems = rawMaterials.map((rawMat) => {
        const lookupId = rawMat?.selectedProductUuid || rawMat?.productId || rawMat?.uuid;
        const product = lookupProduct(context.productsById, lookupId);

        if (isPrebuiltMaterialItem(rawMat)) {
          const factor = normalizePresentationFactor(rawMat.conversionFactor || 1);
          const baseQuantity = toBaseQuantity(Number(rawMat.baseQuantity), 1);
          const baseUnitCost = round2(Number(rawMat.baseUnitCost));
          const totalCost = round2(Number(rawMat.totalCost));
          return {
            ...rawMat,
            conversionFactor: factor,
            baseQuantity,
            baseUnitCost,
            totalCost,
          };
        }

        const built = buildMaterialPurchaseItem(rawMat, product, {
          businessType: context.businessType,
          idGenerator: generateId,
        });

        if (built.costIncreaseAlert) {
          costIncreaseAlerts.push(built.costIncreaseAlert);
        }

        if (!built.valid) {
          for (const err of built.errors) {
            addStepError(
              extraErrorsByStep,
              extraMissingFields,
              'Detalles egreso',
              'materialItems',
              err
            );
          }
        }

        return built.item;
      });

      working.amount = computeMaterialsTotal(working.materialItems);
      working.oldOrNewExpense = 'new';
      totals = {
        total: working.amount,
        materialsTotal: working.amount,
      };
    } else if (working.category === 'labor') {
      if (!working.bucket || recipientDirective) {
        working = configureLaborExpense(
          working,
          {
            recipient: recipientDirective,
            description: working.description,
            amount: working.amount,
            familyMemberName,
            ownerSalaryAmount,
            paylabor: working.paylabor,
          },
          context.businessType
        );
      }
      working.oldOrNewExpense = working.oldOrNewExpense || (working.expenseId ? 'old' : 'new');
      working.amount = round2(Number(working.amount) || 0);
      totals = { total: working.amount };
    } else if (working.category === 'overhead') {
      working.oldOrNewExpense = working.oldOrNewExpense || (working.expenseId ? 'old' : 'new');
      working = configureOverheadExpense(
        working,
        {
          description: working.description,
          amount: working.amount,
          overheadUsage: working.overheadUsage,
          splits: working.splits,
          produceAmount,
          adminAmount,
          producePercentage,
        },
        context.businessType
      );
      if (working.oldOrNewExpense !== 'old' && !working.subcategory && working.description) {
        const classification = classifyOverhead(working.description);
        if (classification) {
          working.subcategory = classification.subcategory;
          working.subsubcategory = classification.subsubcategory || null;
        }
      }
      working.amount = round2(Number(working.amount) || 0);
      totals = { total: working.amount };
    } else if (working.category === 'owner_draw') {
      working = configureOwnerDrawExpense(working, {
        description: working.description,
        withdrawalReason,
        amount: working.amount,
      });
      working.amount = round2(Number(working.amount) || 0);
      totals = { total: working.amount };
    } else {
      working.amount = round2(Number(working.amount) || 0);
      totals = { total: working.amount };
    }

    // Pago de egreso
    if (paymentInput) {
      const expPay = resolveExpensePayment(
        working.amount,
        {
          ...paymentInput,
          userId: paymentInput.userId ?? working.userId ?? 'unknown',
          paymentDate: paymentInput.paymentDate ?? nowTimestamp,
        },
        context.dailyBalances || null
      );
      if (expPay.paymentPatch) {
        Object.assign(working, expPay.paymentPatch);
      } else {
        if (paymentInput.method) {
          working.account = paymentInput.method;
        }
      }
      if (!expPay.valid && expPay.error) {
        addStepError(
          extraErrorsByStep,
          extraMissingFields,
          'Método de pago',
          'account',
          expPay.error
        );
      }
    }

    // Sintetizar payments[0] si vacío y no es acopio
    if (
      (!Array.isArray(working.payments) || working.payments.length === 0) &&
      !working.acopioId &&
      working.account &&
      working.amount > 0
    ) {
      working.payments = synthesizeInitialPayment(
        working.amount,
        working.account,
        working.userId,
        nowTimestamp
      );
      working.payments[0].uuid = generateId();
    }

    const calc = calculatePaymentStatus({
      ...working,
      total: working.amount,
      amount: working.amount,
    });
    working.paymentStatus = calc.paymentStatus;
    working.totalPaid = calc.totalPaid;
    working.balance = calc.balance;

    // Validar saldo insuficiente en egreso no-crédito cuando dailyBalances fue provisto
    if (
      context.dailyBalances &&
      !paymentInput &&
      working.paymentStatus !== 'pending' &&
      working.amount > 0
    ) {
      const paidNow = getInitialPaidAmountForBalance(working);
      const payAccount = working.payments?.[0]?.account || working.account || null;
      if (paidNow > 0 && (payAccount === 'cash' || payAccount === 'bank')) {
        const available =
          payAccount === 'cash'
            ? Number(context.dailyBalances.cash ?? context.dailyBalances.expectedFinalCash ?? 0)
            : Number(context.dailyBalances.bank ?? context.dailyBalances.expectedFinalBank ?? 0);
        if (round2(paidNow) > round2(available)) {
          const label = payAccount === 'cash' ? 'Efectivo' : 'Banco';
          addStepError(
            extraErrorsByStep,
            extraMissingFields,
            'Método de pago',
            'account',
            `Saldo insuficiente en ${label} (Disponible: S/ ${available.toFixed(2)})`
          );
        }
      }
    }

    working.statementLine = classifyStatementLine(working);
    working.processingStatus = 'pending';

    Object.keys(payload).forEach((key) => {
      if (!(key in working)) {
        delete payload[key];
      }
    });
    Object.assign(payload, working);
  } else if (payload.type === 'transfer') {
    payload.amount = round2(Number(payload.amount) || 0);
    payload.account = null;
    payload.statementLine = classifyStatementLine(payload);
    payload.processingStatus = 'pending';
    totals = { total: payload.amount };
  }

  const baseValidation = validateTransactionDraft(payload, {
    industry: context.industry,
    dailyBalances: context.dailyBalances,
  });

  const mergedErrorsByStep = { ...baseValidation.errorsByStep };
  for (const [step, msg] of Object.entries(extraErrorsByStep)) {
    if (!mergedErrorsByStep[step]) {
      mergedErrorsByStep[step] = msg;
    } else if (!mergedErrorsByStep[step].includes(msg)) {
      mergedErrorsByStep[step] = `${mergedErrorsByStep[step]}; ${msg}`;
    }
  }
  const mergedMissingFields = [
    ...new Set([...baseValidation.missingFields, ...extraMissingFields]),
  ];
  const valid = Object.keys(mergedErrorsByStep).length === 0;
  const nextRequiredStep =
    baseValidation.nextRequiredStep || Object.keys(mergedErrorsByStep)[0] || null;
  const summaryMessage = valid ? null : mergedErrorsByStep[nextRequiredStep];

  const validation = {
    valid,
    missingFields: mergedMissingFields,
    errorsByStep: mergedErrorsByStep,
    nextRequiredStep,
    summaryMessage,
  };

  return {
    payload,
    totals,
    validation,
    warnings,
    marginIssues,
    costIncreaseAlerts,
  };
}

/**
 * Ejecuta una sola transacción de forma headless, inmutable e idempotente por checkpoint.
 *
 * @param {Object} rawPayload
 * @param {Object} [context={}]
 * @param {Object} [options={}]
 * @param {Object} [options.checkpoint]
 * @param {boolean} [options.validate=true]
 * @param {boolean} [options.skipHydration=false]
 * @param {() => string} [options.idGenerator]
 * @returns {Promise<{
 *   success: true,
 *   transactionId: string,
 *   transactionUuid: string,
 *   transaction: Object,
 *   linkedTransactions: Object[],
 *   checkpoint: Object,
 *   warnings: string[]
 * }>}
 */
export async function executeTransactionPayload(rawPayload, context = {}, options = {}) {
  const adapters = normalizeAdapters(context.adapters);
  const generateId =
    typeof options.idGenerator === 'function'
      ? options.idGenerator
      : typeof context.idGenerator === 'function'
        ? context.idGenerator
        : defaultIdGenerator;

  const hadExplicitStatementLine = Boolean(rawPayload?.statementLine);
  const inputWithCheckpointUuid =
    options.checkpoint?.transactionId && !rawPayload?.uuid
      ? { ...cloneValue(rawPayload), uuid: options.checkpoint.transactionId }
      : rawPayload;

  let workingSnapshot;
  let warnings = [];

  if (!options.skipHydration) {
    const hydrated = hydrateTransactionPayload(inputWithCheckpointUuid, {
      ...context,
      adapters,
      idGenerator: generateId,
    });
    if (options.validate !== false && !hydrated.validation.valid) {
      throw new TransactionValidationError(
        hydrated.validation.summaryMessage || 'La transacción no es válida',
        hydrated.validation
      );
    }
    workingSnapshot = hydrated.payload;
    warnings = hydrated.warnings;
  } else {
    workingSnapshot = cloneValue(inputWithCheckpointUuid);
    if (!workingSnapshot.uuid) {
      workingSnapshot.uuid = options.checkpoint?.transactionId || generateId();
    }
    if (options.validate !== false) {
      const validation = validateTransactionDraft(workingSnapshot, {
        industry: context.industry,
        dailyBalances: context.dailyBalances,
      });
      if (!validation.valid) {
        throw new TransactionValidationError(
          validation.summaryMessage || 'La transacción no es válida',
          validation
        );
      }
    }
  }

  const checkpoint =
    options.checkpoint || createTransactionExecutionState(workingSnapshot, { idGenerator: generateId });
  const transactionId = checkpoint.transactionId;
  const transactionSnapshot = cloneValue(workingSnapshot);
  transactionSnapshot.uuid = transactionId;

  const rawChain = adapters.startOperationChain('add_transaction');
  const operationChain = {
    addStep:
      typeof rawChain?.addStep === 'function'
        ? (...args) => rawChain.addStep(...args)
        : async () => {},
    finish:
      typeof rawChain?.finish === 'function'
        ? (...args) => rawChain.finish(...args)
        : async () => {},
  };

  let traceId = null;
  const relatedEntities = [];
  const linkedTransactions = [];

  const processCompositionStockLogs = async (
    productId,
    quantitySold,
    txId,
    variantId = null,
    materialLogUuids = null
  ) => {
    try {
      const product = await adapters.getProductById(productId);
      if (!product || !Array.isArray(product.composition) || product.composition.length === 0) {
        return [];
      }

      let quantityToProduce = quantitySold;
      if (product.trackStock) {
        let productStock = product.stock ?? 0;
        if (variantId && Array.isArray(product.variantCombos)) {
          const variant = product.variantCombos.find((v) => v.id === variantId);
          if (variant) {
            productStock = Number(variant.stock || 0);
          }
        }
        quantityToProduce = quantitySold > productStock ? quantitySold - productStock : 0;
      }

      if (quantityToProduce <= 0) {
        return [];
      }

      const materialPromises = product.composition.map(async (material) => {
        try {
          const materialProductId = material.productId;
          const quantityPerUnit = parseFloat(material.quantity) || 0;
          const yieldRatio = material.yieldFactor ? material.yieldFactor / 100 : 1;
          const grossQuantityPerUnit = quantityPerUnit / yieldRatio;
          const totalQuantityNeeded = roundStock(grossQuantityPerUnit * quantityToProduce);

          const materialProduct = await adapters.getProductById(materialProductId);
          if (!materialProduct || !materialProduct.trackStock) {
            return null;
          }

          const deterministicMaterialLogUuid = materialLogUuids
            ? (materialLogUuids[materialProductId] =
                materialLogUuids[materialProductId] || generateId())
            : null;

          const materialItem = {
            uuid: materialProductId,
            ...(deterministicMaterialLogUuid ? { stockLogUuid: deterministicMaterialLogUuid } : {}),
            quantity: roundStock(totalQuantityNeeded),
            transactionId: txId,
            oldOrNewProduct: 'old',
            description: materialProduct.description,
            unit: materialProduct.unit || 'uni',
            trackStock: true,
            cost: materialProduct.cost,
            price: materialProduct.price,
            relatedProductId: productId,
            relatedTransactionType: 'income_composition',
          };

          const stockLogUuid = await adapters.createStockLog(materialItem, 'production_out');
          return {
            materialId: materialProductId,
            stockLogUuid: stockLogUuid || deterministicMaterialLogUuid,
            quantityUsed: materialItem.quantity,
            description: materialProduct.description,
          };
        } catch {
          return null;
        }
      });

      const results = await Promise.all(materialPromises);
      return results.filter((result) => result !== null);
    } catch {
      return [];
    }
  };

  const processMaterialPurchasesHeadless = async (pendingMaterials, txId) => {
    const materialPromises = pendingMaterials.map(async (rawMaterial) => {
      const material = { ...rawMaterial };
      const productId = material.productId || material.selectedProductUuid || material.uuid;
      let existingProduct = null;

      if (material.oldOrNewProduct === 'old') {
        existingProduct = await adapters.getProductById(productId);
        if (!existingProduct) {
          material.oldOrNewProduct = 'new';
          safeFireAndForget(() =>
            operationChain.addStep('update', 'inventory', productId, {
              reason: 'auto_convert_old_to_new_material',
              severity: 'medium',
              tags: ['inventory_validation', 'material_purchase', 'auto_correction'],
              previousState: { oldOrNewProduct: 'old' },
              newState: { oldOrNewProduct: 'new' },
            })
          );
        }
      }

      const factor = normalizePresentationFactor(material.conversionFactor || 1);
      const isPres = Boolean(factor !== 1 && material.presentationName);
      const baseQty = Number(
        material.baseQuantity !== undefined && material.baseQuantity !== null
          ? material.baseQuantity
          : isPres
            ? toBaseQuantity(material.quantity, factor)
            : material.quantity
      );
      const stockLogQty = roundStock(baseQty);
      const baseCost = Number(
        material.baseUnitCost !== undefined && material.baseUnitCost !== null
          ? material.baseUnitCost
          : isPres
            ? toBaseUnitCost(material.cost, factor)
            : material.cost
      );
      const materialType = material.productType || existingProduct?.type || 'MERCH';
      const defaultUsage = materialType === 'RAW_MATERIAL' ? ['buy'] : ['buy', 'sell'];

      if (material.oldOrNewProduct === 'new' && material.stockLogUuid) {
        existingProduct = await adapters.getProductById(productId);
      }

      if (material.oldOrNewProduct === 'new' && !existingProduct) {
        const baseUnit = material.unit || 'uni';
        const initialPresentations = isPres
          ? [
              {
                id: 'pres_base',
                name: baseUnit.toUpperCase(),
                factor: 1,
                price: 0,
                minMarginPct: null,
                usage: defaultUsage,
                isBase: true,
                isActive: true,
                sku: null,
                allowSellByAmount: isFractionalUnit(baseUnit),
              },
              {
                id: material.presentationId || `pres_${Date.now().toString(36)}`,
                name: String(material.presentationName).trim(),
                factor,
                price: 0,
                minMarginPct: null,
                usage:
                  Array.isArray(material.presentationUsage) &&
                  material.presentationUsage.length > 0
                    ? material.presentationUsage
                    : defaultUsage,
                isBase: false,
                isActive: true,
                sku: null,
                allowSellByAmount: false,
              },
            ]
          : [];

        const newProduct = {
          uuid: productId,
          description: material.description,
          price: 0,
          cost: 0,
          unit: baseUnit,
          stock: 0,
          trackStock: material.trackStock ?? true,
          hasPresentations: isPres,
          presentations: initialPresentations,
        };

        await adapters.createProductItem(newProduct, materialType);
      } else if (existingProduct && material.isNewPresentationOnTheFly && isPres) {
        const currentPres = Array.isArray(existingProduct.presentations)
          ? existingProduct.presentations.filter((p) => p && p.isActive !== false)
          : [];
        const normalizedNewName = String(material.presentationName).trim().toLowerCase();
        const alreadyExists = currentPres.some(
          (p) => String(p.name || '').trim().toLowerCase() === normalizedNewName
        );

        if (!alreadyExists) {
          const baseUnit = existingProduct.unit || material.unit || 'uni';
          const mergedPresentations =
            currentPres.length > 0
              ? [...currentPres]
              : [
                  {
                    id: 'pres_base',
                    name: baseUnit.toUpperCase(),
                    factor: 1,
                    price: Number(existingProduct.price || 0),
                    minMarginPct: null,
                    usage: defaultUsage,
                    isBase: true,
                    isActive: true,
                    sku: null,
                    allowSellByAmount: isFractionalUnit(baseUnit),
                  },
                ];

          mergedPresentations.push({
            id: material.presentationId || `pres_${Date.now().toString(36)}`,
            name: String(material.presentationName).trim(),
            factor,
            price: 0,
            minMarginPct: null,
            usage: defaultUsage,
            isBase: false,
            isActive: true,
            sku: null,
            allowSellByAmount: false,
          });

          await adapters.updateProduct(productId, {
            hasPresentations: true,
            presentations: mergedPresentations,
          });
        }
      }

      const stockLogData = {
        uuid: productId,
        productId,
        ...(material.stockLogUuid ? { stockLogUuid: material.stockLogUuid } : {}),
        quantity: stockLogQty,
        type: 'buy',
        cost: baseCost,
        totalCost: material.totalCost ?? round2(material.cost * material.quantity),
        unit: material.unit,
        description: isPres
          ? `Compra (${material.quantity} ${material.presentationName}): ${material.description}`
          : `Compra: ${material.description}`,
        createdAt: createNowTimestamp(adapters),
        ...(material.presentationId ? { presentationId: material.presentationId } : {}),
        ...(material.presentationName ? { presentationName: material.presentationName } : {}),
        ...(factor ? { conversionFactor: factor } : {}),
        ...(isPres ? { presentationQty: material.quantity } : {}),
        ...(txId ? { transactionId: txId } : {}),
        ...(material.variantId ? { variantId: material.variantId } : {}),
        ...(material.variantLabel ? { variantLabel: material.variantLabel } : {}),
        ...(material.variantSku ? { variantSku: material.variantSku } : {}),
      };

      const stockLogId = await adapters.createStockLog(stockLogData, 'buy');
      return {
        materialUuid: material.uuid,
        productId,
        stockLogId: stockLogId || material.stockLogUuid,
      };
    });

    return Promise.all(materialPromises);
  };

  try {
    if (transactionSnapshot.type === 'income') {
      const { itemsTotal, totalAmount } = resolveIncomeGrossTotal(transactionSnapshot);
      transactionSnapshot.amount = totalAmount;

      const items = Array.isArray(transactionSnapshot.items) ? transactionSnapshot.items : [];
      for (const item of items) {
        relatedEntities.push({
          type: 'inventory',
          id: item.uuid || item.selectedProductUuid,
          relationship: 'stock_affected',
          impact: 'high',
        });
      }

      const itemsPromises = items.map(async (item, itemIndex) => {
        const itemCheckpoint = ensureCheckpointEntry(
          checkpoint.stockLogsByItemIndex,
          itemIndex,
          () => ({
            stockLogUuid: generateId(),
            stockLogDone: false,
            materialLogUuids: {},
            materialStockLogs: null,
            completed: false,
            result: null,
          })
        );

        if (itemCheckpoint.completed && itemCheckpoint.result) {
          return itemCheckpoint.result;
        }

        safeFireAndForget(() =>
          operationChain.addStep('update', 'inventory', item.uuid || item.selectedProductUuid, {
            previousState: { stock: item.stock || 0 },
            newState: { stock: (item.stock || 0) - item.quantity },
            reason: 'stock_decrease_from_income_transaction',
            severity: 'high',
            tags: ['stock_update', 'income_transaction'],
          })
        );

        const factor = normalizePresentationFactor(item.conversionFactor || 1);
        const isPres = factor !== 1;
        const baseQty =
          item.baseQuantity !== undefined && item.baseQuantity !== null
            ? Number(item.baseQuantity)
            : toBaseQuantity(item.quantity, factor);
        const stockLogQty = roundStock(baseQty);
        const stockLogQtyForStock = roundStock(
          item.quantityForStock !== undefined ? item.quantityForStock : baseQty
        );
        const baseUnitCost = Number(
          item.baseUnitCost ?? (isPres ? item.cost / factor : item.cost) ?? 0
        );
        const baseUnitPrice = (Number(item.price) || 0) / factor;
        const resolvedType = item.type || 'MERCH';
        const resolvedTrackStock =
          resolvedType === 'SERVICE'
            ? false
            : resolvedType === 'MERCH'
              ? true
              : item.trackStock !== undefined
                ? Boolean(item.trackStock)
                : false;

        const itemWithTransaction = {
          ...item,
          stockLogUuid: itemCheckpoint.stockLogUuid,
          transactionId,
          // Kardex siempre en unidad base redondeada a 2 decimales (roundStock)
          quantity: stockLogQty,
          quantityForStock: stockLogQtyForStock,
          cost: baseUnitCost,
          price: baseUnitPrice,
          presentationId: item.presentationId || null,
          presentationName: item.presentationName || null,
          conversionFactor: factor,
          presentationQty: item.quantity,
          oldOrNewProduct: item.oldOrNewProduct,
          description: item.description,
          unit: resolvedType === 'SERVICE' ? 'service' : item.unit,
          trackStock: resolvedTrackStock,
          productType: resolvedType,
        };

        const itemUuid = item.uuid;
        const [stockLogUuid, materialStockLogs] = await Promise.all([
          itemCheckpoint.stockLogDone
            ? Promise.resolve(itemCheckpoint.stockLogUuid)
            : adapters.createStockLog(itemWithTransaction, 'sell').then((uuid) => {
                itemCheckpoint.stockLogUuid = uuid || itemCheckpoint.stockLogUuid;
                itemCheckpoint.stockLogDone = true;
                return itemCheckpoint.stockLogUuid;
              }),
          itemCheckpoint.materialStockLogs !== null
            ? Promise.resolve(itemCheckpoint.materialStockLogs)
            : processCompositionStockLogs(
                itemUuid,
                baseQty,
                transactionId,
                item.variantId,
                itemCheckpoint.materialLogUuids
              ).then((logs) => {
                itemCheckpoint.materialStockLogs = logs;
                return logs;
              }),
        ]);

        const result = {
          itemUuid,
          stockLogUuid,
          materialStockLogs,
        };
        itemCheckpoint.result = result;
        itemCheckpoint.completed = true;
        return result;
      });

      transactionSnapshot.itemsAndStockLogs = await Promise.all(itemsPromises);

      // Envases para DELIVERY / TAKEAWAY
      if (
        (transactionSnapshot.salesChannel === 'DELIVERY' ||
          transactionSnapshot.salesChannel === 'TAKEAWAY') &&
        Array.isArray(transactionSnapshot.packagingItems) &&
        transactionSnapshot.packagingItems.length > 0
      ) {
        const packagingPromises = transactionSnapshot.packagingItems.map(async (pkg) => {
          const pkgCheckpoint = ensureCheckpointEntry(
            checkpoint.packagingLogsByProductId,
            pkg.productId,
            () => ({
              stockLogUuid: generateId(),
              completed: false,
              result: null,
            })
          );

          if (pkgCheckpoint.completed) {
            return pkgCheckpoint.result;
          }

          try {
            const packagingProduct = await adapters.getProductById(pkg.productId);
            if (!packagingProduct) {
              pkgCheckpoint.completed = true;
              pkgCheckpoint.result = null;
              return null;
            }

            const packagingItem = {
              uuid: pkg.productId,
              stockLogUuid: pkgCheckpoint.stockLogUuid,
              quantity: roundStock(pkg.quantity),
              transactionId,
              oldOrNewProduct: 'old',
              description: pkg.description,
              unit: pkg.unit || 'uni',
              trackStock: true,
            };

            const stockLogUuid = await adapters.createStockLog(packagingItem, 'sell');
            const result = {
              materialId: pkg.productId,
              stockLogUuid: stockLogUuid || pkgCheckpoint.stockLogUuid,
              quantityUsed: pkg.quantity,
              description: pkg.description,
            };
            pkgCheckpoint.result = result;
            pkgCheckpoint.completed = true;
            return result;
          } catch {
            return null;
          }
        });

        const packagingResults = await Promise.all(packagingPromises);
        transactionSnapshot.packagingStockLogs = packagingResults.filter((r) => r !== null);
      }

      // Comisión de plataforma solo sobre itemsTotal
      if (
        transactionSnapshot.salesChannel === 'DELIVERY' &&
        transactionSnapshot.deliveryPlatform !== 'whatsapp' &&
        Number(transactionSnapshot.platformCommissionPct) > 0
      ) {
        transactionSnapshot.platformCommissionAmount = round2(
          (itemsTotal * Number(transactionSnapshot.platformCommissionPct)) / 100
        );
      }
    } else if (transactionSnapshot.type === 'expense') {
      let expenseId = null;

      if (transactionSnapshot.category === 'materials') {
        const materialsList = Array.isArray(transactionSnapshot.materialItems)
          ? transactionSnapshot.materialItems
          : [];
        const pendingMaterials = [];

        materialsList.forEach((material, idx) => {
          const matKey = String(material.uuid || idx);
          const matCheckpoint = ensureCheckpointEntry(
            checkpoint.materialPurchaseMap,
            matKey,
            () => ({
              stockLogUuid: generateId(),
              completed: false,
              productId: null,
              stockLogId: null,
            })
          );

          if (!matCheckpoint.completed) {
            pendingMaterials.push({
              ...material,
              uuid: material.uuid || matKey,
              stockLogUuid: matCheckpoint.stockLogUuid,
            });
          }
        });

        if (pendingMaterials.length > 0) {
          const partialMap = adapters.processMaterialPurchases
            ? await adapters.processMaterialPurchases(pendingMaterials, transactionId)
            : await processMaterialPurchasesHeadless(pendingMaterials, transactionId);

          if (Array.isArray(partialMap)) {
            partialMap.forEach((mapping) => {
              const key = String(mapping.materialUuid);
              const matCheckpoint = ensureCheckpointEntry(
                checkpoint.materialPurchaseMap,
                key,
                () => ({
                  stockLogUuid: mapping.stockLogId,
                  completed: false,
                  productId: null,
                  stockLogId: null,
                })
              );
              matCheckpoint.productId = mapping.productId;
              matCheckpoint.stockLogId = mapping.stockLogId;
              matCheckpoint.completed = true;
            });
          }
        }

        const materialStockLogMap = materialsList
          .map((material, idx) => {
            const matKey = String(material.uuid || idx);
            const matCheckpoint = checkpoint.materialPurchaseMap[matKey];
            if (!matCheckpoint?.completed) return null;
            return {
              materialUuid: material.uuid || matKey,
              productId: matCheckpoint.productId,
              stockLogId: matCheckpoint.stockLogId,
            };
          })
          .filter(Boolean);

        if (materialStockLogMap.length > 0) {
          transactionSnapshot.materialItems = materialsList.map((material, idx) => {
            const matKey = String(material.uuid || idx);
            const mapping = materialStockLogMap.find((m) => m.materialUuid === matKey);
            if (mapping) {
              return {
                ...material,
                productId: mapping.productId,
                stockLogId: mapping.stockLogId,
              };
            }
            return material;
          });

          transactionSnapshot.materialItemsAndStockLogs = materialStockLogMap.map((m) => ({
            itemUuid: m.productId,
            stockLogUuid: m.stockLogId,
          }));
        }

        transactionSnapshot.amount = computeMaterialsTotal(transactionSnapshot.materialItems || []);

        const expenseData = {
          uuid: checkpoint.expenseId,
          description: transactionSnapshot.description || 'Compra de materiales',
          category: 'materials',
          bucket: transactionSnapshot.bucket || null,
        };

        const logData = {
          logId: checkpoint.expenseLogId,
          amount: transactionSnapshot.amount,
          date: createNowTimestamp(adapters),
          transactionRef: transactionId,
          account: transactionSnapshot.account,
          notes: transactionSnapshot.notes || null,
          materialItems: (transactionSnapshot.materialItems || []).map((item) => ({
            ...item,
            totalCost: round2((Number(item.cost) || 0) * (Number(item.quantity) || 0)),
          })),
        };

        expenseId = await runIdempotentStep(
          checkpoint,
          'expenseWritten',
          () => adapters.createExpenseWithLog(expenseData, logData),
          'expenseId'
        );

        transactionSnapshot.expenseId = expenseId;
        transactionSnapshot.oldOrNewExpense = 'new';
      } else {
        transactionSnapshot.amount = round2(Number(transactionSnapshot.amount) || 0);

        const logData = {
          logId: checkpoint.expenseLogId,
          amount: transactionSnapshot.amount,
          date: createNowTimestamp(adapters),
          transactionRef: transactionId,
          account: transactionSnapshot.account,
          notes: transactionSnapshot.notes || null,
        };

        if (transactionSnapshot.oldOrNewExpense === 'old' && transactionSnapshot.expenseId) {
          expenseId = transactionSnapshot.expenseId;
          checkpoint.expenseId = expenseId;

          await runIdempotentStep(checkpoint, 'expenseLogAdded', () =>
            adapters.addLogToExpense(expenseId, logData)
          );
          await runIdempotentStep(checkpoint, 'expenseMetadataUpdated', () =>
            adapters.updateExpenseMetadata(expenseId)
          );

          try {
            const expenseDocData =
              checkpoint.existingExpenseData || (await adapters.getExpenseById(expenseId));
            if (expenseDocData) {
              checkpoint.existingExpenseData = expenseDocData;
              transactionSnapshot.subcategory =
                expenseDocData.subcategory ?? transactionSnapshot.subcategory ?? null;
              transactionSnapshot.subsubcategory =
                expenseDocData.subsubcategory ?? transactionSnapshot.subsubcategory ?? null;
              if (!transactionSnapshot.paylabor && expenseDocData.paylabor) {
                transactionSnapshot.paylabor = expenseDocData.paylabor;
              }
              if (!transactionSnapshot.overheadUsage && expenseDocData.overheadUsage) {
                transactionSnapshot.overheadUsage = expenseDocData.overheadUsage;
              }
              if (!transactionSnapshot.bucket && expenseDocData.bucket) {
                transactionSnapshot.bucket = expenseDocData.bucket;
              }
              if (!transactionSnapshot.splits && expenseDocData.splits) {
                transactionSnapshot.splits = expenseDocData.splits;
              }
              if (!hadExplicitStatementLine) {
                if (expenseDocData.statementLine) {
                  transactionSnapshot.statementLine = expenseDocData.statementLine;
                } else {
                  transactionSnapshot.statementLine = classifyStatementLine({
                    ...transactionSnapshot,
                    statementLine: null,
                  });
                }
              }
            }
          } catch {
            // No abortar si falla la lectura de clasificación heredada.
          }
        } else {
          if (transactionSnapshot.category === 'overhead' && !transactionSnapshot.subcategory) {
            try {
              const classification = classifyOverhead(transactionSnapshot.description);
              if (classification) {
                transactionSnapshot.subcategory = classification.subcategory;
                transactionSnapshot.subsubcategory = classification.subsubcategory || null;
              }
            } catch {
              // Ignorar errores del clasificador local
            }
          }

          const expenseData = {
            uuid: checkpoint.expenseId,
            description: transactionSnapshot.description,
            category: transactionSnapshot.category,
            subcategory: transactionSnapshot.subcategory || null,
            subsubcategory: transactionSnapshot.subsubcategory || null,
            bucket: transactionSnapshot.bucket || null,
            paylabor: transactionSnapshot.paylabor || null,
            overheadUsage: transactionSnapshot.overheadUsage || null,
            splits: transactionSnapshot.splits || null,
          };

          expenseId = await runIdempotentStep(
            checkpoint,
            'expenseWritten',
            () => adapters.createExpenseWithLog(expenseData, logData),
            'expenseId'
          );

          transactionSnapshot.expenseId = expenseId;
        }
      }

      relatedEntities.push({
        type: 'expense',
        id: expenseId,
        relationship: 'generates_expense_log',
        impact: 'medium',
        metadata: {
          isNew: transactionSnapshot.oldOrNewExpense === 'new',
          category: transactionSnapshot.category,
          amount: transactionSnapshot.amount,
          isMaterialPurchase: transactionSnapshot.category === 'materials',
          materialItemsCount: transactionSnapshot.materialItems?.length || 0,
        },
      });

      if (!checkpoint.expenseStoreReset) {
        if (adapters.onExpenseStoreReset) {
          adapters.onExpenseStoreReset();
        }
        checkpoint.expenseStoreReset = true;
      }
    }

    // === PROCESAMIENTO DE PAGOS (income / expense; transfer salta este bloque) ===
    if (transactionSnapshot.type === 'income') {
      const { totalAmount } = resolveIncomeGrossTotal(transactionSnapshot);

      if (!Array.isArray(transactionSnapshot.payments) || transactionSnapshot.payments.length === 0) {
        transactionSnapshot.payments = synthesizeInitialPayment(
          totalAmount,
          transactionSnapshot.account || 'cash',
          transactionSnapshot.userId,
          createNowTimestamp(adapters)
        );
        transactionSnapshot.payments[0].uuid = generateId();
      }

      const calculatedFields = calculatePaymentStatus({
        ...transactionSnapshot,
        total: totalAmount,
        amount: totalAmount,
      });

      transactionSnapshot.paymentStatus = calculatedFields.paymentStatus;
      transactionSnapshot.totalPaid = calculatedFields.totalPaid;
      transactionSnapshot.balance = calculatedFields.balance;

      if (!transactionSnapshot.clientId) {
        transactionSnapshot.clientId = ANONYMOUS_CLIENT_ID;
        transactionSnapshot.clientName = 'Cliente Anónimo';
      }
    } else if (transactionSnapshot.type === 'expense') {
      const totalAmount = transactionSnapshot.amount || 0;

      if (
        (!Array.isArray(transactionSnapshot.payments) ||
          transactionSnapshot.payments.length === 0) &&
        !transactionSnapshot.acopioId
      ) {
        transactionSnapshot.payments = synthesizeInitialPayment(
          totalAmount,
          transactionSnapshot.account || 'cash',
          transactionSnapshot.userId,
          createNowTimestamp(adapters)
        );
        transactionSnapshot.payments[0].uuid = generateId();
      }

      const calculatedFields = calculatePaymentStatus({
        ...transactionSnapshot,
        total: totalAmount,
        amount: totalAmount,
      });

      transactionSnapshot.paymentStatus = calculatedFields.paymentStatus;
      transactionSnapshot.totalPaid = calculatedFields.totalPaid;
      transactionSnapshot.balance = calculatedFields.balance;
    }

    // === TRAZABILIDAD (fire-and-forget) ===
    safeFireAndForget(() =>
      adapters
        .logTransactionOperation('create', transactionId, transactionSnapshot, {
          reason: 'headless_transaction_creation',
          severity: transactionSnapshot.amount > 10000 ? 'high' : 'medium',
          tags: [
            'transaction_creation',
            `transaction_${transactionSnapshot.type}`,
            `payment_${transactionSnapshot.account}`,
            transactionSnapshot.amount > 10000 ? 'high_value' : 'standard_value',
          ],
          relatedEntities,
          component: 'transactionRunner.executeTransactionPayload',
        })
        .then((id) => {
          traceId = id;
        })
    );

    // === SANITIZACIÓN DE cleanTransaction ===
    const cleanTransaction = Object.fromEntries(
      Object.entries(transactionSnapshot).map(([key, value]) => [
        key,
        value === undefined ? null : value,
      ])
    );

    if (Array.isArray(transactionSnapshot.items)) {
      cleanTransaction.items = transactionSnapshot.items.map((item) => {
        const cost = item.cost !== undefined && item.cost !== null ? Number(item.cost) : 0;
        return {
          ...item,
          cost,
          costStructure: normalizeCostStructure(item.costStructure, cost),
        };
      });
    }
    if (Array.isArray(transactionSnapshot.payments)) {
      cleanTransaction.payments = [...transactionSnapshot.payments];
    }
    if (Array.isArray(transactionSnapshot.itemsAndStockLogs)) {
      cleanTransaction.itemsAndStockLogs = [...transactionSnapshot.itemsAndStockLogs];
    }
    if (Array.isArray(transactionSnapshot.materialItems)) {
      cleanTransaction.materialItems = [...transactionSnapshot.materialItems];
    }
    if (Array.isArray(transactionSnapshot.materialItemsAndStockLogs)) {
      cleanTransaction.materialItemsAndStockLogs = [
        ...transactionSnapshot.materialItemsAndStockLogs,
      ];
    }
    if (Array.isArray(transactionSnapshot.splits)) {
      cleanTransaction.splits = [...transactionSnapshot.splits];
    }
    if (Array.isArray(transactionSnapshot.packagingItems)) {
      cleanTransaction.packagingItems = [...transactionSnapshot.packagingItems];
    }
    if (Array.isArray(transactionSnapshot.packagingStockLogs)) {
      cleanTransaction.packagingStockLogs = [...transactionSnapshot.packagingStockLogs];
    }

    cleanTransaction.uuid = transactionId;
    cleanTransaction.id = transactionId;
    cleanTransaction.processingStatus = 'pending';
    cleanTransaction.statementLine = classifyStatementLine(cleanTransaction);

    // === ESCRITURA PRINCIPAL IDEMPOTENTE ===
    await runIdempotentStep(checkpoint, 'mainTransactionWritten', () =>
      adapters.createTransaction(cleanTransaction)
    );

    // === METADATA DE PROVEEDOR (fire-and-forget) ===
    if (cleanTransaction.type === 'expense' && cleanTransaction.supplierId && adapters.updateSupplierMetadata) {
      safeFireAndForget(() => adapters.updateSupplierMetadata(cleanTransaction.supplierId));
    }

    // === GASTO ENLAZADO: COMISIÓN POR DELIVERY ===
    if (
      cleanTransaction.type === 'income' &&
      cleanTransaction.salesChannel === 'DELIVERY' &&
      Number(cleanTransaction.platformCommissionAmount) > 0
    ) {
      if (!checkpoint.commissionWritten) {
        const commissionExpenseUuid = checkpoint.commissionExpenseUuid;
        const commissionDescription = `Comisión ${cleanTransaction.deliveryPlatformName || 'Plataforma'}`;
        const logData = {
          logId: checkpoint.commissionLogId,
          amount: cleanTransaction.platformCommissionAmount,
          date: cleanTransaction.createdAt || createNowTimestamp(adapters),
          transactionRef: commissionExpenseUuid,
          account: cleanTransaction.account || 'bank',
          notes: `Comisión asociada a la venta ${cleanTransaction.uuid}`,
        };

        if (!checkpoint.commissionExpenseReady) {
          const existing = await adapters.findExpenseByDescription(commissionDescription);
          if (existing?.id) {
            if (!checkpoint.commissionExpenseLogAdded && !checkpoint.commissionExpenseWritten) {
              checkpoint.commissionExpenseId = existing.id;
            }
            await runIdempotentStep(checkpoint, 'commissionExpenseLogAdded', () =>
              adapters.addLogToExpense(checkpoint.commissionExpenseId, logData)
            );
            await runIdempotentStep(checkpoint, 'commissionExpenseMetadataUpdated', () =>
              adapters.updateExpenseMetadata(checkpoint.commissionExpenseId)
            );
          } else {
            const expenseData = {
              uuid: checkpoint.commissionExpenseId,
              description: commissionDescription,
              category: 'overhead',
              subcategory: 'platform_commission',
              bucket: 'OVERHEAD',
              overheadUsage: 'ADMIN',
            };
            await runIdempotentStep(
              checkpoint,
              'commissionExpenseWritten',
              () => adapters.createExpenseWithLog(expenseData, logData),
              'commissionExpenseId'
            );
          }
          checkpoint.commissionExpenseReady = true;
        }

        const commissionTransaction = {
          uuid: commissionExpenseUuid,
          id: commissionExpenseUuid,
          type: 'expense',
          category: 'overhead',
          subcategory: 'platform_commission',
          bucket: 'OVERHEAD',
          amount: cleanTransaction.platformCommissionAmount,
          account: cleanTransaction.account || 'bank',
          description: commissionDescription,
          notes: `Comisión asociada a la venta ${cleanTransaction.uuid}`,
          relatedTransactionId: cleanTransaction.uuid,
          isDeliveryCommission: true,
          createdAt: cleanTransaction.createdAt || createNowTimestamp(adapters),
          userId: cleanTransaction.userId || null,
          businessId: cleanTransaction.businessId || context.businessId || null,
          expenseId: checkpoint.commissionExpenseId,
          statementLine: 'opex_sales',
          processingStatus: 'pending',
        };

        await runIdempotentStep(checkpoint, 'commissionWritten', () =>
          adapters.createTransaction(commissionTransaction)
        );
        checkpoint.commissionTransaction = commissionTransaction;
        linkedTransactions.push(commissionTransaction);
      } else if (checkpoint.commissionTransaction) {
        linkedTransactions.push(checkpoint.commissionTransaction);
      }
    }

    // === GASTO ENLAZADO: DELIVERY PROPIO (WHATSAPP DIRECTO - INCLUSO SI isDeliveryFree) ===
    if (
      cleanTransaction.type === 'income' &&
      cleanTransaction.salesChannel === 'DELIVERY' &&
      cleanTransaction.deliveryPlatform === 'whatsapp' &&
      Number(cleanTransaction.deliveryCost) > 0
    ) {
      if (!checkpoint.deliveryWritten) {
        const deliveryExpenseUuid = checkpoint.deliveryExpenseUuid;
        const deliveryDescription = 'Pago de Delivery (Logística)';
        const logData = {
          logId: checkpoint.deliveryLogId,
          amount: cleanTransaction.deliveryCost,
          date: cleanTransaction.createdAt || createNowTimestamp(adapters),
          transactionRef: deliveryExpenseUuid,
          account: cleanTransaction.account || 'cash',
          notes: `Pago de delivery asociado a la venta ${cleanTransaction.uuid}`,
        };

        if (!checkpoint.deliveryExpenseReady) {
          const existing = await adapters.findExpenseByDescription(deliveryDescription);
          if (existing?.id) {
            if (!checkpoint.deliveryExpenseLogAdded && !checkpoint.deliveryExpenseWritten) {
              checkpoint.deliveryExpenseId = existing.id;
            }
            await runIdempotentStep(checkpoint, 'deliveryExpenseLogAdded', () =>
              adapters.addLogToExpense(checkpoint.deliveryExpenseId, logData)
            );
            await runIdempotentStep(checkpoint, 'deliveryExpenseMetadataUpdated', () =>
              adapters.updateExpenseMetadata(checkpoint.deliveryExpenseId)
            );
          } else {
            const expenseData = {
              uuid: checkpoint.deliveryExpenseId,
              description: deliveryDescription,
              category: 'overhead',
              subcategory: 'delivery_cost',
              bucket: 'OVERHEAD',
              overheadUsage: 'LOGISTICS',
            };
            await runIdempotentStep(
              checkpoint,
              'deliveryExpenseWritten',
              () => adapters.createExpenseWithLog(expenseData, logData),
              'deliveryExpenseId'
            );
          }
          checkpoint.deliveryExpenseReady = true;
        }

        const deliveryExpenseTransaction = {
          uuid: deliveryExpenseUuid,
          id: deliveryExpenseUuid,
          type: 'expense',
          category: 'overhead',
          subcategory: 'delivery_cost',
          bucket: 'OVERHEAD',
          overheadUsage: 'LOGISTICS',
          amount: cleanTransaction.deliveryCost,
          account: cleanTransaction.account || 'cash',
          description: deliveryDescription,
          notes: `Pago de delivery asociado a la venta ${cleanTransaction.uuid}`,
          relatedTransactionId: cleanTransaction.uuid,
          isDeliveryCostExpense: true,
          createdAt: cleanTransaction.createdAt || createNowTimestamp(adapters),
          userId: cleanTransaction.userId || null,
          businessId: cleanTransaction.businessId || context.businessId || null,
          expenseId: checkpoint.deliveryExpenseId,
          statementLine: 'opex_sales',
          processingStatus: 'pending',
        };

        await runIdempotentStep(checkpoint, 'deliveryWritten', () =>
          adapters.createTransaction(deliveryExpenseTransaction)
        );
        checkpoint.deliveryTransaction = deliveryExpenseTransaction;
        linkedTransactions.push(deliveryExpenseTransaction);
      } else if (checkpoint.deliveryTransaction) {
        linkedTransactions.push(checkpoint.deliveryTransaction);
      }
    }

    // === ANALYTICS Y CIERRE DE TRAZABILIDAD (fire-and-forget) ===
    if (
      adapters.trackTransactionCreated &&
      (cleanTransaction.type === 'income' || cleanTransaction.type === 'expense')
    ) {
      safeFireAndForget(() =>
        adapters.trackTransactionCreated({
          businessId: cleanTransaction.businessId || context.businessId || null,
          dayId: formatDayId(cleanTransaction.createdAt || createNowTimestamp(adapters)),
          transactionType: cleanTransaction.type,
          amount: cleanTransaction.amount || 0,
          account: cleanTransaction.account,
          isFirstTransactionOfDay: false,
        })
      );
    }

    safeFireAndForget(() =>
      operationChain.finish({
        reason: 'transaction_creation_completed',
        metadata: {
          transactionId,
          transactionType: cleanTransaction.type,
          totalValue: cleanTransaction.amount,
          itemsCount: cleanTransaction.items?.length || 0,
          linkedTransactionsCount: linkedTransactions.length,
        },
      })
    );

    return {
      success: true,
      transactionId,
      transactionUuid: transactionId,
      transaction: cleanTransaction,
      linkedTransactions,
      checkpoint,
      warnings,
    };
  } catch (error) {
    if (traceId) {
      safeFireAndForget(() =>
        adapters.logTransactionOperation(
          'error',
          transactionId || 'unknown',
          { error: error?.message || String(error) },
          {
            reason: 'transaction_creation_failed',
            severity: 'critical',
            tags: ['transaction_error', 'creation_failure'],
            component: 'transactionRunner.executeTransactionPayload',
          }
        )
      );
    }
    throw error;
  }
}

const applyTransactionEffectsToState = (tx, linkedTransactions, balances, productsMap) => {
  // 1. Actualizar saldos de caja/banco
  if (balances) {
    if (tx.type === 'income') {
      const paidRaw = getInitialPaidAmountForBalance(tx);
      const netReceived =
        tx.isSubjectToDetraction && Number(tx.detractionAmount) > 0
          ? Math.max(0, subtractMoney(paidRaw, Number(tx.detractionAmount)))
          : paidRaw;
      const account = tx.payments?.[0]?.account || tx.account || 'cash';
      applyBalanceDelta(balances, account, netReceived);
    } else if (tx.type === 'expense') {
      const paidOut = getInitialPaidAmountForBalance(tx);
      const account = tx.payments?.[0]?.account || tx.account || 'cash';
      applyBalanceDelta(balances, account, -paidOut);
    } else if (tx.type === 'transfer') {
      const amount = Number(tx.amount) || 0;
      applyBalanceDelta(balances, tx.fromAccount, -amount);
      applyBalanceDelta(balances, tx.toAccount, amount);
    }

    if (Array.isArray(linkedTransactions)) {
      for (const linkedTx of linkedTransactions) {
        applyBalanceDelta(
          balances,
          linkedTx.account || 'cash',
          -(Number(linkedTx.amount) || 0)
        );
      }
    }
  }

  // 2. Actualizar stock y CPP en productsMap
  if (productsMap) {
    if (tx.type === 'income') {
      if (Array.isArray(tx.items)) {
        for (const item of tx.items) {
          const productId = item.uuid || item.selectedProductUuid;
          const product = productsMap.get(productId);
          if (!product || !product.trackStock) continue;

          const qtyToDeduct = roundStock(
            item.quantityForStock !== undefined && item.quantityForStock !== null
              ? Number(item.quantityForStock)
              : Number(
                  item.baseQuantity ?? toBaseQuantity(item.quantity, item.conversionFactor || 1)
                )
          );

          if (item.variantId && Array.isArray(product.variantCombos)) {
            let totalVariantStock = 0;
            product.variantCombos = product.variantCombos.map((variant) => {
              if (variant.id === item.variantId) {
                const nextStock = Math.max(
                  0,
                  subtractStock(Number(variant.stock || 0), qtyToDeduct)
                );
                totalVariantStock = roundStock(totalVariantStock + nextStock);
                return { ...variant, stock: nextStock };
              }
              totalVariantStock = roundStock(totalVariantStock + Number(variant.stock || 0));
              return variant;
            });
            product.stock = totalVariantStock;
          } else {
            product.stock = Math.max(0, subtractStock(Number(product.stock || 0), qtyToDeduct));
          }
        }
      }

      if (Array.isArray(tx.itemsAndStockLogs)) {
        for (const entry of tx.itemsAndStockLogs) {
          if (!Array.isArray(entry?.materialStockLogs)) continue;
          for (const matLog of entry.materialStockLogs) {
            const mat = productsMap.get(matLog.materialId);
            if (!mat || !mat.trackStock) continue;
            mat.stock = Math.max(
              0,
              subtractStock(Number(mat.stock || 0), Number(matLog.quantityUsed || 0))
            );
          }
        }
      }

      if (Array.isArray(tx.packagingStockLogs)) {
        for (const pkgLog of tx.packagingStockLogs) {
          const pkg = productsMap.get(pkgLog.materialId);
          if (!pkg) continue;
          pkg.stock = Math.max(
            0,
            subtractStock(Number(pkg.stock || 0), Number(pkgLog.quantityUsed || 0))
          );
        }
      }
    } else if (tx.type === 'expense' && tx.category === 'materials') {
      if (Array.isArray(tx.materialItems)) {
        for (const mat of tx.materialItems) {
          const productId = mat.productId || mat.selectedProductUuid || mat.uuid;
          if (!productId) continue;

          const factor = normalizePresentationFactor(mat.conversionFactor || 1);
          const inQty = roundStock(
            mat.baseQuantity !== undefined && mat.baseQuantity !== null
              ? Number(mat.baseQuantity)
              : toBaseQuantity(mat.quantity, factor)
          );
          const inUnitCost = round2(
            Number(mat.baseUnitCost ?? toBaseUnitCost(mat.cost, factor)) || 0
          );

          const existing = productsMap.get(productId);
          if (existing) {
            const currentStock = Number(existing.stock || 0);
            const currentCost = Number(existing.cost || 0);
            const newCost = computeWeightedAverageCost({
              currentStock,
              currentCost,
              inQty,
              inUnitCost,
            });

            if (mat.variantId && Array.isArray(existing.variantCombos)) {
              let totalVariantStock = 0;
              existing.variantCombos = existing.variantCombos.map((variant) => {
                if (variant.id === mat.variantId) {
                  const nextStock = addStock(Number(variant.stock || 0), inQty);
                  totalVariantStock = roundStock(totalVariantStock + nextStock);
                  return { ...variant, stock: nextStock };
                }
                totalVariantStock = roundStock(totalVariantStock + Number(variant.stock || 0));
                return variant;
              });
              existing.stock = totalVariantStock;
            } else {
              existing.stock = addStock(currentStock, inQty);
            }

            existing.cost = newCost;
            if (existing.costStructure && typeof existing.costStructure === 'object') {
              existing.costStructure = {
                ...existing.costStructure,
                materials: newCost,
              };
            }
          } else {
            productsMap.set(productId, {
              uuid: productId,
              description: mat.description,
              type: mat.productType || 'RAW_MATERIAL',
              unit: mat.unit || 'uni',
              stock: inQty,
              cost: inUnitCost,
              price: 0,
              trackStock: mat.trackStock ?? true,
              hasPresentations: Boolean(factor !== 1 && mat.presentationName),
              presentations: [],
            });
          }
        }
      }
    }
  }
};

/**
 * Ejecuta un lote de transacciones estrictamente EN SECUENCIA sobre copias
 * aisladas de `dailyBalances` y `productsById`, actualizando saldos, stock y CPP
 * tras cada operación exitosa.
 *
 * @param {Array<Object>} payloads
 * @param {Object} [context={}]
 * @param {Object} [options={}]
 * @param {boolean} [options.stopOnError=false]
 * @param {boolean} [options.validate=true]
 * @param {boolean} [options.skipHydration=false]
 * @param {() => string} [options.idGenerator]
 * @param {(result: Object, index: number) => void} [options.onItemComplete]
 * @param {(failure: Object, index: number) => void} [options.onItemError]
 * @returns {Promise<{
 *   success: boolean,
 *   total: number,
 *   succeededCount: number,
 *   failedCount: number,
 *   results: Array<Object>,
 *   finalBalances: Object|null,
 *   finalProductsById: Map<string, Object>|Record<string, Object>|Array<Object>
 * }>}
 */
export async function executeTransactionBatch(payloads, context = {}, options = {}) {
  const list = Array.isArray(payloads) ? payloads : [];
  const stopOnError = options.stopOnError === true;
  const currentBalances = cloneBalances(context.dailyBalances);
  const productsContainerKind = detectProductsContainerKind(context.productsById);
  const currentProductsMap = cloneProductsToMap(context.productsById);

  const results = [];
  let succeededCount = 0;
  let failedCount = 0;

  for (let i = 0; i < list.length; i += 1) {
    const rawPayload = list[i];
    const iterContext = {
      ...context,
      ...(currentBalances ? { dailyBalances: cloneBalances(currentBalances) } : {}),
      ...(context.productsById !== undefined
        ? { productsById: cloneProductsToMap(currentProductsMap) }
        : {}),
    };

    try {
      const result = await executeTransactionPayload(rawPayload, iterContext, {
        validate: options.validate,
        skipHydration: options.skipHydration,
        idGenerator: options.idGenerator,
      });

      applyTransactionEffectsToState(
        result.transaction,
        result.linkedTransactions,
        currentBalances,
        currentProductsMap
      );

      const entry = { index: i, ...result };
      results.push(entry);
      succeededCount += 1;

      if (typeof options.onItemComplete === 'function') {
        options.onItemComplete(entry, i);
      }
    } catch (error) {
      const failure = {
        index: i,
        success: false,
        error,
        code: error?.code || 'EXECUTION_ERROR',
        validation: error?.validation || null,
      };
      results.push(failure);
      failedCount += 1;

      if (typeof options.onItemError === 'function') {
        options.onItemError(failure, i);
      }

      if (stopOnError) {
        break;
      }
    }
  }

  return {
    success: failedCount === 0,
    total: list.length,
    succeededCount,
    failedCount,
    results,
    finalBalances: currentBalances,
    finalProductsById: exportProductsFromMap(currentProductsMap, productsContainerKind),
  };
}
