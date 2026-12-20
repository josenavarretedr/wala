/**
 * @file useVoiceAccess.js
 * @description Composable de acceso, feature flag y cuota de sesión (Etapa 4C)
 * para el Motor de Transacciones por Voz.
 *
 * Compatible con Node 22 ESM (`node --test`): cero imports top-level de
 * Firebase, Pinia o Vue Router. Solo importa dinámicamente cuando se ejecuta
 * en navegador sin dependencias inyectadas.
 *
 * Solo lee `voiceTransactionsEnabled` y `voiceDailyLimit` desde
 * `businesses/{businessId}/settings/config`. No consulta contadores de uso
 * diarios en Firestore; la cuota mostrada se mantiene únicamente en sesión
 * a partir del límite configurado y las respuestas del callable.
 */

import { ref, computed, watch } from 'vue';

const voiceConfigCache = new Map();

/**
 * Limpia el caché en memoria de configuración de voz por negocio.
 */
export function clearVoiceAccessCache() {
  voiceConfigCache.clear();
}

function resolveBusinessId(source) {
  if (typeof source === 'function') {
    return String(source() || '').trim();
  }
  if (source && typeof source === 'object' && 'value' in source) {
    return String(source.value || '').trim();
  }
  return String(source || '').trim();
}

function isReactiveBusinessIdSource(source) {
  return (
    typeof source === 'function' ||
    Boolean(source && typeof source === 'object' && 'value' in source)
  );
}

function normalizePositiveInteger(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

function normalizeConfig(rawConfig) {
  return {
    voiceTransactionsEnabled: rawConfig?.voiceTransactionsEnabled === true,
    voiceDailyLimit: normalizePositiveInteger(rawConfig?.voiceDailyLimit),
  };
}

async function defaultGetConfig(businessId) {
  const { useBusinessSettings } = await import('./useBusinessSettings.js');
  return useBusinessSettings().getConfig(businessId);
}

/**
 * Composable reactivo de control de acceso y cuota en sesión para voz.
 *
 * @param {string|import('vue').Ref<string>|(() => string)} businessIdSource
 * @param {Object} [options={}]
 * @param {(businessId: string) => Promise<Object|null>} [options.getConfig]
 * @param {Object|null} [options.businessStore]
 * @param {Object|null} [options.userStore]
 */
export function useVoiceAccess(businessIdSource, options = {}) {
  const getConfigFn =
    typeof options.getConfig === 'function' ? options.getConfig : defaultGetConfig;

  const hasInjectedStores = Boolean(options.businessStore || options.userStore);
  const lazyBusinessStore = ref(null);
  const lazyUserStore = ref(null);

  if (!hasInjectedStores && typeof window !== 'undefined') {
    Promise.all([
      import('pinia'),
      import('../stores/businessStore.js'),
      import('../stores/useUserStore.js'),
    ])
      .then(([{ getActivePinia }, { useBusinessStore }, { useUserStore }]) => {
        if (typeof getActivePinia === 'function' && getActivePinia()) {
          lazyBusinessStore.value = useBusinessStore();
          lazyUserStore.value = useUserStore();
        }
      })
      .catch(() => {
        // Sin Pinia activo o fuera de contexto Vue: falla cerrado en permisos.
      });
  }

  const voiceEnabledState = ref(false);
  const isLoadingState = ref(false);
  const quotaRemaining = ref(null);
  const quotaLimit = ref(null);

  let lastBusinessId = null;
  let requestSeq = 0;

  const voiceEnabled = computed(() => voiceEnabledState.value);
  const isLoading = computed(() => isLoadingState.value);

  const hasCreatePermission = computed(() => {
    const bStore = options.businessStore || lazyBusinessStore.value;
    const uStore = options.userStore || lazyUserStore.value;
    return Boolean(
      bStore?.isCurrentUserManager ||
        uStore?.isCurrentBusinessManager ||
        uStore?.hasPermission?.('crearMovimientos') ||
        bStore?.hasPermission?.('crearMovimientos')
    );
  });

  const isVoiceVisible = computed(
    () => Boolean(voiceEnabled.value && hasCreatePermission.value)
  );

  const isQuotaLow = computed(
    () =>
      quotaRemaining.value !== null &&
      quotaRemaining.value > 0 &&
      quotaRemaining.value <= 5
  );

  const isQuotaExhausted = computed(() => quotaRemaining.value === 0);

  function applyConfig(normalized, businessChanged) {
    voiceEnabledState.value = normalized.voiceTransactionsEnabled;
    if (
      normalized.voiceDailyLimit !== null &&
      (businessChanged || quotaLimit.value === null)
    ) {
      quotaLimit.value = normalized.voiceDailyLimit;
    } else if (businessChanged && normalized.voiceDailyLimit === null) {
      quotaLimit.value = null;
    }
  }

  async function loadConfig(businessId, { force = false } = {}) {
    const resolvedId = String(businessId || '').trim();
    const businessChanged = resolvedId !== lastBusinessId;
    const seq = ++requestSeq;

    if (businessChanged) {
      lastBusinessId = resolvedId;
      quotaRemaining.value = null;
      quotaLimit.value = null;
      voiceEnabledState.value = false;
    }

    if (!resolvedId) {
      voiceEnabledState.value = false;
      isLoadingState.value = false;
      return normalizeConfig(null);
    }

    if (!force && voiceConfigCache.has(resolvedId)) {
      const cached = voiceConfigCache.get(resolvedId);
      applyConfig(cached, businessChanged);
      isLoadingState.value = false;
      return cached;
    }

    isLoadingState.value = true;
    try {
      const rawConfig = await getConfigFn(resolvedId);
      const normalized = normalizeConfig(rawConfig);
      voiceConfigCache.set(resolvedId, normalized);

      if (seq === requestSeq) {
        applyConfig(normalized, businessChanged);
      }
      return normalized;
    } catch {
      const failClosed = normalizeConfig(null);
      if (seq === requestSeq) {
        voiceEnabledState.value = false;
        if (businessChanged) {
          quotaLimit.value = null;
        }
      }
      return failClosed;
    } finally {
      if (seq === requestSeq) {
        isLoadingState.value = false;
      }
    }
  }

  async function refresh({ force = false } = {}) {
    return loadConfig(resolveBusinessId(businessIdSource), { force });
  }

  function updateQuotaFromResponse(payload = {}) {
    const data = payload && typeof payload === 'object' ? payload : {};
    if (
      typeof data.quotaRemaining === 'number' &&
      Number.isFinite(data.quotaRemaining)
    ) {
      quotaRemaining.value = Math.max(0, Math.trunc(data.quotaRemaining));
    }
    if (
      typeof data.quotaLimit === 'number' &&
      Number.isFinite(data.quotaLimit) &&
      data.quotaLimit > 0
    ) {
      quotaLimit.value = Math.trunc(data.quotaLimit);
    }
  }

  if (isReactiveBusinessIdSource(businessIdSource)) {
    watch(
      () => resolveBusinessId(businessIdSource),
      (nextId) => {
        void loadConfig(nextId, { force: false });
      },
      { immediate: true, flush: 'sync' }
    );
  } else {
    void loadConfig(resolveBusinessId(businessIdSource), { force: false });
  }

  return {
    voiceEnabled,
    hasCreatePermission,
    isVoiceVisible,
    quotaRemaining,
    quotaLimit,
    isQuotaLow,
    isQuotaExhausted,
    isLoading,
    refresh,
    updateQuotaFromResponse,
  };
}
