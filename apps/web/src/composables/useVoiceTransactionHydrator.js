/**
 * @file useVoiceTransactionHydrator.js
 * @description Composable orquestador de la Fase 3B del Motor de Transacciones por Voz.
 * Conecta `voiceTransactionApi`, `voicePreviewHydrator`, `executeTransactionBatch`
 * (Fase 0) y `voiceWizardBridge` con inyección de dependencias opcional para pruebas
 * deterministas en `node:test` (ESM puro sin Firebase/Pinia/router en top-level).
 */

import { ref, computed } from 'vue';
import {
  createVoiceTransactionApi,
  normalizeVoiceCallableError,
} from '../services/voice/voiceTransactionApi.js';
import {
  previewVoiceTransactions,
  applyInlinePatchAndRehydrate,
  validateVoiceBatchBalances,
} from '../services/voice/voicePreviewHydrator.js';
import { executeTransactionBatch } from '../services/transactions/transactionRunner.js';
import {
  buildManualWizardStateFromDraft,
  buildManualWizardStateFromUnsupported,
  applyWizardStateToStores,
} from '../services/voice/voiceWizardBridge.js';

function resolveBusinessIdValue(source) {
  if (typeof source === 'function') return String(source() || '').trim();
  if (source && typeof source === 'object' && 'value' in source) {
    return String(source.value || '').trim();
  }
  return String(source || '').trim();
}

function makeDraftId(requestId, operationIndex, idx) {
  const prefix = requestId ? String(requestId).slice(0, 8) : 'voice';
  return `${prefix}-op-${operationIndex ?? idx}-${idx}`;
}

function getSafeErrorMessage(error) {
  if (!error) return 'No se pudo guardar esta operación.';
  if (typeof error === 'string') return error;
  if (typeof error.userMessage === 'string' && error.userMessage.trim()) {
    return error.userMessage.trim();
  }
  if (typeof error.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }
  return 'No se pudo guardar esta operación.';
}

async function defaultCreateAdapters({ businessId, user }) {
  const { createFirestoreTransactionAdapters } = await import(
    '../services/transactions/firestoreTransactionAdapters.js'
  );
  return createFirestoreTransactionAdapters({ businessId, user });
}

async function defaultLoadContext(businessId) {
  const [
    { doc, getDoc, collection, getDocs },
    { auth, db },
    { useBusinessStore },
    { useUserStore },
    { useAccountsBalanceStore },
  ] = await Promise.all([
    import('firebase/firestore'),
    import('../firebaseInit.js'),
    import('../stores/businessStore.js'),
    import('../stores/useUserStore.js'),
    import('../stores/AccountsBalanceApp/accountsBalanceStore.js'),
  ]);

  const bizRef = doc(db, 'businesses', businessId);
  const [bizSnap, prodSnap, cliSnap, supSnap, expSnap] = await Promise.all([
    getDoc(bizRef),
    getDocs(collection(db, 'businesses', businessId, 'products')),
    getDocs(collection(db, 'businesses', businessId, 'clients')),
    getDocs(collection(db, 'businesses', businessId, 'suppliers')),
    getDocs(collection(db, 'businesses', businessId, 'expenses')),
  ]);

  const bizData = bizSnap.exists() ? bizSnap.data() || {} : {};
  const productsById = new Map();
  prodSnap.forEach((snap) => {
    const data = snap.data() || {};
    const id = data.uuid || snap.id;
    productsById.set(id, { ...data, uuid: id, id });
  });

  const clientsById = new Map();
  cliSnap.forEach((snap) => {
    const data = snap.data() || {};
    const id = data.uuid || data.id || snap.id;
    clientsById.set(id, { ...data, uuid: id, id });
  });

  const suppliersById = new Map();
  supSnap.forEach((snap) => {
    const data = snap.data() || {};
    const id = data.uuid || data.id || snap.id;
    suppliersById.set(id, { ...data, uuid: id, id });
  });

  const expensesById = new Map();
  expSnap.forEach((snap) => {
    const data = snap.data() || {};
    const id = data.uuid || data.id || snap.id;
    expensesById.set(id, { ...data, uuid: id, id });
  });

  let dailyBalances = null;
  try {
    const accountsBalanceStore = useAccountsBalanceStore();
    if (
      accountsBalanceStore.hasDailySummary ||
      accountsBalanceStore.openingTransaction
    ) {
      dailyBalances = {
        cash: Number(accountsBalanceStore.expectedFinalCash ?? 0),
        bank: Number(accountsBalanceStore.expectedFinalBank ?? 0),
        expectedFinalCash: Number(accountsBalanceStore.expectedFinalCash ?? 0),
        expectedFinalBank: Number(accountsBalanceStore.expectedFinalBank ?? 0),
        hasDailySummary: Boolean(accountsBalanceStore.hasDailySummary),
      };
    }
  } catch {
    dailyBalances = null;
  }

  let isManager = false;
  let permissions = null;
  try {
    const businessStore = useBusinessStore();
    const userStore = useUserStore();
    isManager = Boolean(
      businessStore.isCurrentUserManager || userStore.isCurrentBusinessManager
    );
    permissions = userStore.currentBusiness?.permissions || null;
  } catch {
    permissions = null;
  }

  const currentUser = auth?.currentUser || null;
  const userObj = currentUser
    ? {
        uid: currentUser.uid,
        email: currentUser.email || null,
        displayName: currentUser.displayName || null,
      }
    : null;

  return {
    businessId,
    businessType: bizData.businessType || bizData.type || null,
    industry: bizData.industry || null,
    isPremium: bizData.isPremium ?? true,
    deliveryPlatforms: bizData.deliveryPlatforms || undefined,
    pricingPolicy: bizData.pricingPolicy || null,
    ownerSalaryAmount: bizData.ownerSalaryAmount ?? null,
    user: userObj,
    userId: userObj?.uid || null,
    registeredBy: userObj?.email || userObj?.uid || null,
    userPermissions: {
      isCurrentUserManager: isManager,
      canBypassMargin: isManager || Boolean(permissions?.manage_pricing),
      permissions: permissions || [],
    },
    productsById,
    clientsById,
    suppliersById,
    expensesById,
    dailyBalances,
  };
}

/**
 * Refresco post-guardado sin condición de carrera contra `onTransactionWrite`
 * (Hallazgo #7): actualiza `transactionStore.transactionsInStore` de inmediato
 * y sincroniza `accountsBalanceStore.setTransactions(...)`, dejando que el
 * listener en tiempo real `startDailySummaryListener()` reciba el `dailySummary`
 * recalculado en backend sin invocar `forceReloadSummary()`.
 */
async function defaultOnAfterSave({ savedResults = [] } = {}) {
  const [{ useTransactionStore }, { useAccountsBalanceStore }] =
    await Promise.all([
      import('../stores/transaction/transactionStore.js'),
      import('../stores/AccountsBalanceApp/accountsBalanceStore.js'),
    ]);

  const transactionStore = useTransactionStore();
  const accountsBalanceStore = useAccountsBalanceStore();

  try {
    if (typeof transactionStore.getTransactionsToday === 'function') {
      await transactionStore.getTransactionsToday();
    }
  } catch {
    // Si la recarga falla temporalmente, el merge inmediato mantiene consistencia UI.
  }

  const existing = Array.isArray(transactionStore.transactionsInStore?.value)
    ? [...transactionStore.transactionsInStore.value]
    : [];
  const seenIds = new Set(existing.map((tx) => tx?.uuid || tx?.id).filter(Boolean));

  for (const res of savedResults) {
    const docs = [
      res?.transaction,
      ...(Array.isArray(res?.linkedTransactions) ? res.linkedTransactions : []),
    ].filter(Boolean);
    for (const docItem of docs) {
      const id = docItem.uuid || docItem.id;
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        existing.unshift(docItem);
      }
    }
  }

  if (transactionStore.transactionsInStore && 'value' in transactionStore.transactionsInStore) {
    transactionStore.transactionsInStore.value = existing;
  }
  if (typeof accountsBalanceStore.setTransactions === 'function') {
    accountsBalanceStore.setTransactions(existing);
  }
}

async function defaultWizardNavigator(wizardState) {
  const [
    { useTransactionStore },
    { useTransactionFlowStore },
    { default: router },
  ] = await Promise.all([
    import('../stores/transaction/transactionStore.js'),
    import('../stores/transaction/transactionFlowStore.js'),
    import('../router/index.js'),
  ]);

  const transactionStore = useTransactionStore();
  const flowStore = useTransactionFlowStore();
  applyWizardStateToStores(wizardState, { transactionStore, flowStore });
  await router.push(wizardState.route);
  return wizardState;
}

/**
 * Composable orquestador de voz: captura/envío, hidratación, semáforo,
 * parches locales instantáneos, guardado batch secuencial y puente manual.
 *
 * @param {Object} [options={}]
 */
export function useVoiceTransactionHydrator(options = {}) {
  const api = options.api || createVoiceTransactionApi();
  const executeBatch = options.executeBatch || executeTransactionBatch;
  const createAdapters = options.createAdapters || defaultCreateAdapters;
  const loadContext = options.loadContext || defaultLoadContext;
  const onAfterSave = options.onAfterSave || defaultOnAfterSave;
  const wizardNavigator = options.wizardNavigator || defaultWizardNavigator;

  // Estado reactivo principal
  const status = ref('idle'); // 'idle' | 'processing' | 'review' | 'saving' | 'done' | 'error'
  const transcript = ref('');
  const overallConfidence = ref(null);
  const voiceStatus = ref(null);
  const quotaRemaining = ref(null);
  const quotaLimit = ref(null);
  const dayKey = ref(null);
  const draftItems = ref([]);
  const unsupportedItems = ref([]);
  const globalAmbiguities = ref([]);
  const lastMeta = ref(null);
  const error = ref(null);
  const lastSaveReport = ref(null);
  const activeContext = ref(null);

  // Computeds de conveniencia
  const selectedDraftItems = computed(() =>
    draftItems.value.filter(
      (item) => item.saveStatus !== 'saved' && item.selected === true
    )
  );

  const batchBalanceValidation = computed(() =>
    validateVoiceBatchBalances(
      selectedDraftItems.value,
      activeContext.value?.dailyBalances || null
    )
  );

  const canConfirmSave = computed(
    () =>
      selectedDraftItems.value.length > 0 &&
      selectedDraftItems.value.every((item) => item.readiness === 'ready') &&
      batchBalanceValidation.value.valid &&
      status.value !== 'saving' &&
      status.value !== 'processing'
  );

  const readyCount = computed(
    () =>
      draftItems.value.filter(
        (item) => item.saveStatus !== 'saved' && item.readiness === 'ready'
      ).length
  );

  const needsInputCount = computed(
    () =>
      draftItems.value.filter(
        (item) => item.saveStatus !== 'saved' && item.readiness === 'needs_input'
      ).length
  );

  const blockedCount = computed(
    () =>
      draftItems.value.filter(
        (item) => item.saveStatus !== 'saved' && item.readiness === 'blocked'
      ).length
  );

  const hasFailedItems = computed(() =>
    draftItems.value.some((item) => item.saveStatus === 'failed')
  );

  async function resolveContext(businessId, explicitContext) {
    if (explicitContext && typeof explicitContext === 'object') {
      return {
        ...explicitContext,
        businessId: explicitContext.businessId || businessId,
      };
    }
    const loaded = await loadContext(businessId);
    return loaded && typeof loaded === 'object'
      ? { ...loaded, businessId: loaded.businessId || businessId }
      : { businessId };
  }

  /**
   * Envía audio o texto a `processVoiceTransaction`, carga contexto e hidrata
   * todas las operaciones en `draftItems[]`.
   *
   * @param {Object} input - `{ audioBase64, mimeType, durationSec }` o `{ text }` (+ opcional `businessId`, `context`)
   */
  async function submitVoiceInput(input = {}) {
    const resolvedBusinessId =
      resolveBusinessIdValue(input.businessId) ||
      resolveBusinessIdValue(options.businessId);

    const requestPayload = { businessId: resolvedBusinessId };
    if (input.audio && typeof input.audio === 'object') {
      requestPayload.audio = input.audio;
    } else if (input.audioBase64 !== undefined && input.audioBase64 !== null) {
      requestPayload.audioBase64 = input.audioBase64;
      requestPayload.mimeType = input.mimeType;
      requestPayload.durationSec = input.durationSec;
    } else if (input.text !== undefined) {
      requestPayload.text = input.text;
    }

    status.value = 'processing';
    error.value = null;
    lastSaveReport.value = null;

    try {
      const response = await api.processVoiceTransaction(requestPayload);

      if (response?.quotaRemaining !== undefined && response?.quotaRemaining !== null) {
        quotaRemaining.value = Number(response.quotaRemaining);
      }
      if (response?.quotaLimit !== undefined && response?.quotaLimit !== null) {
        quotaLimit.value = Number(response.quotaLimit);
      }
      if (response?.dayKey) {
        dayKey.value = response.dayKey;
      }

      lastMeta.value = {
        requestId: response?.requestId || null,
        modelId: response?.modelId || null,
        primaryModel: response?.primaryModel || null,
        finalModel: response?.finalModel || response?.modelId || null,
        thinkingLevel: response?.thinkingLevel || null,
        escalated: Boolean(response?.escalated),
        escalationReasons: Array.isArray(response?.escalationReasons)
          ? response.escalationReasons
          : [],
        latencyMs: response?.latencyMs ?? null,
        usage: response?.usage || null,
        estimatedCostUsd: response?.estimatedCostUsd ?? null,
        contextStats: response?.contextStats || null,
      };

      const result = response?.result || {};
      voiceStatus.value = result.status || null;
      transcript.value = result.transcript || '';
      overallConfidence.value = result.overallConfidence ?? null;
      globalAmbiguities.value = Array.isArray(result.globalAmbiguities)
        ? result.globalAmbiguities
        : [];

      const ctx = await resolveContext(resolvedBusinessId, input.context);
      activeContext.value = ctx;

      const preview = previewVoiceTransactions(result, ctx);
      unsupportedItems.value = preview.unsupportedOperations;
      draftItems.value = preview.hydratedOperations.map((op, idx) => ({
        ...op,
        id: makeDraftId(response?.requestId, op.operationIndex, idx),
        selected: op.readiness !== 'blocked',
        saveStatus: 'pending',
        saveResult: null,
        saveError: null,
      }));

      status.value = 'review';
      return {
        ok: true,
        response,
        preview,
      };
    } catch (err) {
      const normalized = normalizeVoiceCallableError(err);
      error.value = normalized;
      if (normalized.quotaInfo) {
        if (normalized.quotaInfo.quotaRemaining !== undefined) {
          quotaRemaining.value = normalized.quotaInfo.quotaRemaining;
        }
        if (normalized.quotaInfo.dailyLimit !== undefined) {
          quotaLimit.value = normalized.quotaInfo.dailyLimit;
        }
        if (normalized.quotaInfo.dayKey) {
          dayKey.value = normalized.quotaInfo.dayKey;
        }
      }
      status.value = 'error';
      return {
        ok: false,
        error: normalized,
      };
    }
  }

  /**
   * Aplica un parche inline en memoria y re-hidrata localmente sin invocar a Gemini.
   *
   * @param {number} index
   * @param {Object} patch
   */
  function patchDraftItem(index, patch) {
    const current = draftItems.value[index];
    if (!current || current.saveStatus === 'saved') return null;

    const previousReadiness = current.readiness;
    const rehydrated = applyInlinePatchAndRehydrate(
      current,
      patch,
      activeContext.value || {}
    );

    const nextSelected =
      previousReadiness === 'blocked' && rehydrated.readiness === 'ready'
        ? true
        : current.selected;

    const updated = {
      ...rehydrated,
      id: current.id,
      selected: nextSelected,
      saveStatus: 'pending',
      saveResult: null,
      saveError: null,
    };

    const nextList = [...draftItems.value];
    nextList[index] = updated;
    draftItems.value = nextList;
    return updated;
  }

  function toggleDraftSelection(index, forceValue = undefined) {
    const current = draftItems.value[index];
    if (!current || current.saveStatus === 'saved') return;

    const nextSelected =
      typeof forceValue === 'boolean' ? forceValue : !current.selected;
    const nextList = [...draftItems.value];
    nextList[index] = {
      ...current,
      selected: nextSelected,
    };
    draftItems.value = nextList;
  }

  function removeDraftItem(index) {
    if (index < 0 || index >= draftItems.value.length) return;
    const nextList = [...draftItems.value];
    nextList.splice(index, 1);
    draftItems.value = nextList;
  }

  /**
   * Ejecuta `executeTransactionBatch` sobre un subconjunto indexado de borradores
   * pendientes/fallidos, actualizando estados de forma aislada y evitando duplicar
   * cualquier ítem ya persistido.
   */
  async function runBatchForIndices(targetIndices) {
    if (!Array.isArray(targetIndices) || targetIndices.length === 0) {
      return null;
    }

    const baseCtx = activeContext.value || {};
    const resolvedBusinessId =
      baseCtx.businessId || resolveBusinessIdValue(options.businessId);

    status.value = 'saving';
    error.value = null;

    let adapters = baseCtx.adapters || null;
    if (!adapters && typeof createAdapters === 'function') {
      adapters = await createAdapters({
        businessId: resolvedBusinessId,
        user: baseCtx.user || null,
      });
    }

    const payloads = targetIndices.map((idx) => {
      const entry = draftItems.value[idx];
      return entry.rawPayload || entry.hydratedPayload;
    });

    const batchContext = {
      ...baseCtx,
      businessId: resolvedBusinessId,
      ...(adapters ? { adapters } : {}),
    };

    const batchReport = await executeBatch(payloads, batchContext, {
      stopOnError: false,
    });

    const nextList = [...draftItems.value];
    const savedResults = [];
    const failedResults = [];

    for (let i = 0; i < targetIndices.length; i += 1) {
      const draftIdx = targetIndices[i];
      const current = nextList[draftIdx];
      if (!current) continue;

      const res = batchReport.results?.[i];
      if (res && res.success) {
        nextList[draftIdx] = {
          ...current,
          selected: false,
          saveStatus: 'saved',
          saveResult: res,
          saveError: null,
        };
        savedResults.push(res);
      } else {
        const errMessage = getSafeErrorMessage(res?.error);
        nextList[draftIdx] = {
          ...current,
          selected: true,
          saveStatus: 'failed',
          saveResult: null,
          saveError: errMessage,
        };
        failedResults.push({
          index: draftIdx,
          operationIndex: current.operationIndex,
          error: errMessage,
          rawError: res?.error || null,
        });
      }
    }

    draftItems.value = nextList;

    // Actualizar contexto local con saldos/stock resultantes para reintentos consistentes
    if (batchReport.finalBalances || batchReport.finalProductsById !== undefined) {
      activeContext.value = {
        ...baseCtx,
        ...(batchReport.finalBalances
          ? { dailyBalances: batchReport.finalBalances }
          : {}),
        ...(batchReport.finalProductsById !== undefined
          ? { productsById: batchReport.finalProductsById }
          : {}),
      };
    }

    if (savedResults.length > 0 && typeof onAfterSave === 'function') {
      await onAfterSave({
        businessId: resolvedBusinessId,
        savedResults,
        batchReport,
      });
    }

    const report = {
      success: failedResults.length === 0,
      total: targetIndices.length,
      succeededCount: savedResults.length,
      failedCount: failedResults.length,
      savedResults,
      failedResults,
      finalBalances: batchReport.finalBalances || null,
    };
    lastSaveReport.value = report;

    status.value = failedResults.length === 0 ? 'done' : 'review';
    return report;
  }

  /**
   * Confirma y guarda secuencialmente los ítems seleccionados en estado `'ready'`
   * siempre que el saldo acumulado del lote sea válido.
   */
  async function confirmAndSaveSelected() {
    if (!canConfirmSave.value) {
      return null;
    }

    const targetIndices = [];
    for (let i = 0; i < draftItems.value.length; i += 1) {
      const item = draftItems.value[i];
      if (item.saveStatus !== 'saved' && item.selected === true && item.readiness === 'ready') {
        targetIndices.push(i);
      }
    }

    return runBatchForIndices(targetIndices);
  }

  /**
   * Reintenta EXCLUSIVAMENTE los ítems con `saveStatus === 'failed'` (jamás
   * vuelve a ejecutar transacciones que ya devolvieron `success: true`).
   */
  async function retryFailedItems() {
    if (status.value === 'saving' || status.value === 'processing') {
      return null;
    }

    const targetIndices = [];
    for (let i = 0; i < draftItems.value.length; i += 1) {
      const item = draftItems.value[i];
      if (item.saveStatus === 'failed' && item.readiness === 'ready') {
        targetIndices.push(i);
      }
    }

    if (targetIndices.length === 0) {
      return null;
    }

    const failedEntries = targetIndices.map((idx) => ({
      ...draftItems.value[idx],
      selected: true,
    }));
    const balanceCheck = validateVoiceBatchBalances(
      failedEntries,
      activeContext.value?.dailyBalances || null
    );
    if (!balanceCheck.valid) {
      return {
        success: false,
        total: targetIndices.length,
        succeededCount: 0,
        failedCount: targetIndices.length,
        savedResults: [],
        failedResults: [],
        balanceCheck,
      };
    }

    return runBatchForIndices(targetIndices);
  }

  /**
   * Abre un borrador de voz en el wizard manual (`?fromVoice=1`) hidratando
   * `transactionToAdd` y posicionando `flow.currentStep` en el paso exacto.
   */
  async function openDraftInManualWizard(index) {
    const item = draftItems.value[index];
    if (!item) return null;

    const ctx = {
      ...(activeContext.value || {}),
      businessId:
        activeContext.value?.businessId ||
        resolveBusinessIdValue(options.businessId) ||
        null,
    };
    const wizardState = buildManualWizardStateFromDraft(item, ctx);
    await wizardNavigator(wizardState);
    return wizardState;
  }

  /**
   * Abre una operación fuera de v1 (ej. compra de materiales) en el wizard manual
   * con `prefillHint` prellenado (`?fromVoice=1`).
   */
  async function openUnsupportedInManualWizard(index) {
    const item = unsupportedItems.value[index];
    if (!item) return null;

    const ctx = {
      ...(activeContext.value || {}),
      businessId:
        activeContext.value?.businessId ||
        resolveBusinessIdValue(options.businessId) ||
        null,
    };
    const wizardState = buildManualWizardStateFromUnsupported(item, ctx);
    await wizardNavigator(wizardState);
    return wizardState;
  }

  function reset({ resetQuota = false } = {}) {
    status.value = 'idle';
    transcript.value = '';
    overallConfidence.value = null;
    voiceStatus.value = null;
    draftItems.value = [];
    unsupportedItems.value = [];
    globalAmbiguities.value = [];
    lastMeta.value = null;
    error.value = null;
    lastSaveReport.value = null;
    activeContext.value = null;
    if (resetQuota) {
      quotaRemaining.value = null;
      quotaLimit.value = null;
      dayKey.value = null;
    }
  }

  return {
    // Estado
    status,
    transcript,
    overallConfidence,
    voiceStatus,
    quotaRemaining,
    quotaLimit,
    dayKey,
    draftItems,
    unsupportedItems,
    globalAmbiguities,
    lastMeta,
    error,
    lastSaveReport,
    activeContext,

    // Computeds
    selectedDraftItems,
    batchBalanceValidation,
    canConfirmSave,
    readyCount,
    needsInputCount,
    blockedCount,
    hasFailedItems,

    // Acciones
    submitVoiceInput,
    patchDraftItem,
    toggleDraftSelection,
    removeDraftItem,
    confirmAndSaveSelected,
    retryFailedItems,
    openDraftInManualWizard,
    openUnsupportedInManualWizard,
    reset,
  };
}
