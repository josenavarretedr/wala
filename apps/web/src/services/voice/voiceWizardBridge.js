/**
 * @file voiceWizardBridge.js
 * @description Helpers 100% puros para construir el estado pre-hidratado del
 * wizard manual (`BasicAccountingRecordsWrapper.vue` / `transactionStore` /
 * `transactionFlowStore`) a partir de un borrador de voz o una operación fuera
 * de v1 (ej. `materials_purchase_manual_only`).
 *
 * REGLA CRÍTICA NODE ESM:
 * CERO imports de Vue, Pinia, vue-router, DOM, Firebase SDK ni alias `@/`.
 */

const VALID_TRANSACTION_TYPES = new Set(['income', 'expense', 'transfer']);
const VALID_EXPENSE_CATEGORIES = new Set(['materials', 'labor', 'overhead', 'owner_draw']);

const TRANSACTION_TO_ADD_ALLOWED_KEYS = Object.freeze([
  'uuid',
  'type',
  'account',
  'items',
  'itemsAndStockLogs',
  'payments',
  'paymentStatus',
  'promisedPaymentDate',
  'receivableNote',
  'totalPaid',
  'balance',
  'clientId',
  'clientName',
  'clientRucOrDni',
  'supplierRucOrDni',
  'supplierId',
  'supplierName',
  'supplierPhone',
  'acopioId',
  'description',
  'category',
  'subcategory',
  'subsubcategory',
  'expensePreset',
  'statementLine',
  'amount',
  'notes',
  'expenseId',
  'oldOrNewExpense',
  'materialItems',
  'materialItemsAndStockLogs',
  'paylabor',
  'overheadUsage',
  'bucket',
  'splits',
  'paymentDecision',
  'expirationDays',
  'orderId',
  'fromAccount',
  'toAccount',
  'salesChannel',
  'deliveryPlatform',
  'deliveryPlatformName',
  'platformCommissionPct',
  'platformCommissionAmount',
  'deliveryCost',
  'deliveryAddress',
  'isDeliveryFree',
  'packagingItems',
  'packagingCost',
  'packagingStockLogs',
  'isSubjectToDetraction',
  'detractionRate',
  'detractionAmount',
  'netAmount',
  'detractionAccount',
  'quoteId',
  'deliveryCheck',
  'recurringId',
  'recurringPeriod',
]);

const ARRAY_FIELDS = new Set([
  'items',
  'itemsAndStockLogs',
  'payments',
  'materialItems',
  'materialItemsAndStockLogs',
  'packagingItems',
  'packagingStockLogs',
]);

/**
 * Mapa de etiquetas entre `validateTransactionDraft` y `transactionFlowStore`.
 * Hallazgo #2 del plan: `defineDynamicSteps('income')` nombra el paso 1 como
 * `'Detalles pedido'` mientras el validador emite `'Detalles ingreso'`.
 */
export const WIZARD_STEP_LABEL_MAP = Object.freeze({
  'Detalles ingreso': 'Detalles pedido',
});

const isTimestampLike = (value) =>
  value !== null &&
  typeof value === 'object' &&
  typeof value.toDate === 'function' &&
  typeof value.seconds === 'number';

const cloneValue = (value, seen = new WeakMap()) => {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (isTimestampLike(value)) return value;
  if (seen.has(value)) return seen.get(value);
  if (Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for (let i = 0; i < value.length; i += 1) {
      out[i] = cloneValue(value[i], seen);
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

const lookupEntity = (collection, id) => {
  if (!collection || !id) return null;
  if (typeof collection.get === 'function') return collection.get(id) || null;
  if (Array.isArray(collection)) {
    return collection.find((entry) => (entry?.uuid || entry?.id) === id) || null;
  }
  return collection[id] || null;
};

/**
 * Retorna la secuencia de etiquetas de pasos del wizard manual equivalente a
 * `transactionFlowStore.defineDynamicSteps(type)`.
 *
 * @param {string|null} type - 'income' | 'expense' | 'transfer' | null
 * @param {Object} [context={}]
 * @returns {string[]}
 */
export function getWizardStepsForType(type, context = {}) {
  if (type === 'income') {
    if (context?.industry === 'cooperativa_agricola') {
      return [
        'Tipo de transacción',
        'Detalles pedido',
        'Método de pago',
        'Adjuntar cliente',
        'Preview ingreso',
      ];
    }
    return [
      'Tipo de transacción',
      'Detalles pedido',
      'Canal de venta',
      'Método de pago',
      'Adjuntar cliente',
      'Preview ingreso',
    ];
  }

  if (type === 'expense') {
    return [
      'Tipo de transacción',
      'Tipo Egreso',
      'Detalles egreso',
      'Método de pago',
      'Adjuntar proveedor',
      'Preview egreso',
    ];
  }

  if (type === 'transfer') {
    return [
      'Tipo de transacción',
      'Detalles transferencia',
      'Preview transferencia',
    ];
  }

  return ['Tipo de transacción'];
}

/**
 * Resuelve el índice de un paso dentro de `steps` (strings u objetos `{ label }`),
 * aplicando `WIZARD_STEP_LABEL_MAP` (`'Detalles ingreso' → 'Detalles pedido'`).
 *
 * @param {string} targetStepLabel
 * @param {Array<string|{label: string}>} [steps=[]]
 * @returns {number}
 */
export function resolveWizardStepIndex(targetStepLabel, steps = []) {
  if (!Array.isArray(steps) || steps.length === 0) return 0;
  const normalizedTarget =
    WIZARD_STEP_LABEL_MAP[targetStepLabel] || targetStepLabel;
  const idx = steps.findIndex((step) => {
    const label = typeof step === 'string' ? step : step?.label;
    return label === normalizedTarget;
  });
  if (idx >= 0) return idx;
  return steps.length > 1 ? 1 : 0;
}

function resolvePreviewStepLabel(type) {
  if (type === 'income') return 'Preview ingreso';
  if (type === 'expense') return 'Preview egreso';
  if (type === 'transfer') return 'Preview transferencia';
  return 'Tipo de transacción';
}

function resolveTargetStepForDraft(draftItem, type) {
  if (!type || !VALID_TRANSACTION_TYPES.has(type)) {
    return 'Tipo de transacción';
  }

  const validation = draftItem?.validation;
  if (validation && validation.valid === false && validation.nextRequiredStep) {
    return (
      WIZARD_STEP_LABEL_MAP[validation.nextRequiredStep] ||
      validation.nextRequiredStep
    );
  }

  const stockIssues = Array.isArray(draftItem?.stockIssues)
    ? draftItem.stockIssues
    : [];
  if (type === 'income' && stockIssues.some((s) => s?.requiresConfirmation)) {
    return 'Detalles pedido';
  }

  const unresolved = Array.isArray(draftItem?.unresolvedAmbiguities)
    ? draftItem.unresolvedAmbiguities
    : [];
  const codes = new Set(unresolved.map((a) => a?.code).filter(Boolean));

  if (type === 'income') {
    if (
      codes.has('AMBIGUOUS_PRODUCT_MATCH') ||
      codes.has('AMBIGUOUS_VARIANT') ||
      codes.has('MISSING_PRICE')
    ) {
      return 'Detalles pedido';
    }
    if (codes.has('MISSING_PAYMENT_METHOD')) {
      return 'Método de pago';
    }
    if (
      codes.has('MISSING_CLIENT_FOR_DELIVERY') ||
      codes.has('MISSING_CLIENT_FOR_CREDIT') ||
      codes.has('AMBIGUOUS_CLIENT_MATCH') ||
      codes.has('MISSING_DELIVERY_ADDRESS')
    ) {
      return 'Adjuntar cliente';
    }
  } else if (type === 'expense') {
    if (
      codes.has('MISSING_AMOUNT') ||
      codes.has('MISSING_LABOR_ROLE') ||
      codes.has('MISSING_OVERHEAD_USAGE')
    ) {
      return 'Detalles egreso';
    }
    if (codes.has('MISSING_PAYMENT_METHOD')) {
      return 'Método de pago';
    }
    if (
      codes.has('MISSING_SUPPLIER') ||
      codes.has('AMBIGUOUS_SUPPLIER_MATCH')
    ) {
      return 'Adjuntar proveedor';
    }
  } else if (type === 'transfer') {
    if (
      codes.has('MISSING_AMOUNT') ||
      codes.has('AMBIGUOUS_TRANSFER_DIRECTION')
    ) {
      return 'Detalles transferencia';
    }
  }

  return resolvePreviewStepLabel(type);
}

function buildWizardRoute(businessId) {
  const route = {
    name: 'BasicAccountingRecordsBook',
    query: { fromVoice: '1' },
  };
  if (businessId) {
    route.params = { businessId };
  }
  return route;
}

function sanitizeTransactionPatch(source, type) {
  const patch = {};
  if (source && typeof source === 'object') {
    for (const key of TRANSACTION_TO_ADD_ALLOWED_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      if (source[key] === undefined) continue;
      patch[key] = cloneValue(source[key]);
    }
  }

  patch.uuid = null;
  if (type && VALID_TRANSACTION_TYPES.has(type)) {
    patch.type = type;
  }

  for (const arrayKey of ARRAY_FIELDS) {
    if (arrayKey in patch && !Array.isArray(patch[arrayKey])) {
      patch[arrayKey] = [];
    }
  }

  if (type === 'income') {
    patch.deliveryAddress =
      typeof patch.deliveryAddress === 'string' ? patch.deliveryAddress : '';
    patch.paymentDecision = patch.paymentDecision || 'paid';
    if (!patch.salesChannel) {
      patch.salesChannel = 'LOCAL';
    }
  }

  return patch;
}

/**
 * Construye el estado del wizard manual para abrir un borrador de voz sin perder
 * los datos ya hidratados por Fase 0.
 *
 * @param {Object} draftItem - Elemento de `draftItems[]` / `evaluateVoiceDraftItem`
 * @param {Object} [context={}]
 * @returns {{
 *   type: string|null,
 *   transactionPatch: Object,
 *   targetStepLabel: string,
 *   targetStepIndex: number,
 *   steps: string[],
 *   route: Object
 * }}
 */
export function buildManualWizardStateFromDraft(draftItem, context = {}) {
  const hydrated =
    draftItem?.hydratedPayload && typeof draftItem.hydratedPayload === 'object'
      ? draftItem.hydratedPayload
      : null;
  const raw =
    draftItem?.rawPayload && typeof draftItem.rawPayload === 'object'
      ? draftItem.rawPayload
      : null;

  const inferredType = hydrated?.type || raw?.type || draftItem?.type || null;
  const type = VALID_TRANSACTION_TYPES.has(inferredType) ? inferredType : null;
  const source = hydrated || raw || {};
  const transactionPatch = sanitizeTransactionPatch(source, type);

  // Preservar método de pago crudo si aún no estaba hidratado en `account`
  if (!transactionPatch.account && raw?.paymentInput?.method) {
    transactionPatch.account = raw.paymentInput.method;
  }

  const steps = getWizardStepsForType(type, context);
  const targetStepLabel = resolveTargetStepForDraft(draftItem, type);
  const targetStepIndex = resolveWizardStepIndex(targetStepLabel, steps);

  return {
    type,
    transactionPatch,
    targetStepLabel,
    targetStepIndex,
    steps,
    route: buildWizardRoute(context?.businessId || null),
  };
}

/**
 * Construye el estado prellenado del wizard manual para una operación fuera de
 * v1 (`unsupportedOperations[]`), principalmente `materials_purchase_manual_only`.
 *
 * @param {Object} unsupportedItem
 * @param {Object} [context={}]
 * @returns {{
 *   type: string|null,
 *   transactionPatch: Object,
 *   targetStepLabel: string,
 *   targetStepIndex: number,
 *   steps: string[],
 *   prefillHint: Object|null,
 *   route: Object
 * }}
 */
export function buildManualWizardStateFromUnsupported(unsupportedItem, context = {}) {
  const safeItem =
    unsupportedItem && typeof unsupportedItem === 'object' ? unsupportedItem : {};
  const hint =
    safeItem.prefillHint && typeof safeItem.prefillHint === 'object'
      ? safeItem.prefillHint
      : {};

  const isMaterialsPurchase =
    safeItem.reason === 'materials_purchase_manual_only' ||
    hint.category === 'materials';

  const hasKnownExpenseCategory =
    typeof hint.category === 'string' && VALID_EXPENSE_CATEGORIES.has(hint.category);

  const noteParts = [];
  if (typeof safeItem.sourceFragment === 'string' && safeItem.sourceFragment.trim()) {
    noteParts.push(`Dictado: "${safeItem.sourceFragment.trim()}"`);
  } else if (typeof safeItem.summary === 'string' && safeItem.summary.trim()) {
    noteParts.push(safeItem.summary.trim());
  }
  const notes = noteParts.length > 0 ? noteParts.join(' | ') : null;

  if (isMaterialsPurchase || hasKnownExpenseCategory) {
    const category = isMaterialsPurchase ? 'materials' : hint.category;
    const matchedSupplier = hint.matchedSupplierId
      ? lookupEntity(context?.suppliersById, hint.matchedSupplierId)
      : null;
    const estimatedAmount =
      Number(hint.estimatedAmount) > 0 ? Number(hint.estimatedAmount) : 0;

    const patch = sanitizeTransactionPatch(
      {
        type: 'expense',
        category,
        oldOrNewExpense: 'new',
        materialItems: [],
        description: hint.description || safeItem.summary || '',
        amount: estimatedAmount,
        account: hint.account || null,
        supplierId: hint.matchedSupplierId || null,
        supplierName:
          matchedSupplier?.name || hint.supplierRawName || null,
        notes,
      },
      'expense'
    );

    const steps = getWizardStepsForType('expense', context);
    const targetStepLabel = 'Detalles egreso';
    const targetStepIndex = resolveWizardStepIndex(targetStepLabel, steps);

    return {
      type: 'expense',
      transactionPatch: patch,
      targetStepLabel,
      targetStepIndex,
      steps,
      prefillHint: cloneValue(hint),
      route: buildWizardRoute(context?.businessId || null),
    };
  }

  const steps = getWizardStepsForType(null, context);
  return {
    type: null,
    transactionPatch: {
      uuid: null,
      type: null,
      notes,
    },
    targetStepLabel: 'Tipo de transacción',
    targetStepIndex: 0,
    steps,
    prefillHint: Object.keys(hint).length > 0 ? cloneValue(hint) : null,
    route: buildWizardRoute(context?.businessId || null),
  };
}

/**
 * Aplica un `wizardState` sobre `transactionStore` y `flowStore`, respetando
 * estrictamente el orden crítico del Hallazgo #2:
 * 1. `transactionStore.resetTransactionToAdd()`
 * 2. `flowStore.defineDynamicSteps(wizardState.type)` (antes de copiar campos)
 * 3. Copiar `wizardState.transactionPatch` a `transactionStore.transactionToAdd`
 * 4. Asignar `flowStore.currentStep`
 *
 * @param {Object} wizardState
 * @param {{ transactionStore: Object, flowStore: Object }} stores
 * @returns {number} Paso asignado en `flowStore.currentStep`
 */
export function applyWizardStateToStores(wizardState, { transactionStore, flowStore }) {
  if (!wizardState || !transactionStore || !flowStore) {
    return 0;
  }

  if (typeof transactionStore.resetTransactionToAdd === 'function') {
    transactionStore.resetTransactionToAdd();
  }

  if (wizardState.type && VALID_TRANSACTION_TYPES.has(wizardState.type)) {
    flowStore.defineDynamicSteps(wizardState.type);
  } else if (typeof flowStore.resetFlow === 'function') {
    flowStore.resetFlow();
  }

  const targetRef = transactionStore.transactionToAdd;
  const targetObj =
    targetRef && typeof targetRef === 'object' && 'value' in targetRef && targetRef.value
      ? targetRef.value
      : targetRef;

  if (targetObj && typeof targetObj === 'object' && wizardState.transactionPatch) {
    for (const [key, value] of Object.entries(wizardState.transactionPatch)) {
      targetObj[key] = cloneValue(value);
    }
  }

  const stepIndex = resolveWizardStepIndex(
    wizardState.targetStepLabel,
    flowStore.steps || wizardState.steps || []
  );
  flowStore.currentStep = stepIndex;
  return stepIndex;
}
