import test from 'node:test';
import assert from 'node:assert/strict';
import { ref } from 'vue';
import { useVoiceAccess, clearVoiceAccessCache } from './useVoiceAccess.js';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

test.beforeEach(() => {
  clearVoiceAccessCache();
});

test('fails closed when voiceTransactionsEnabled is false, config is missing, or getConfig throws', async () => {
  const managerStore = { isCurrentUserManager: true };

  // 1a. Flag explicitly false
  const disabledAccess = useVoiceAccess('biz-disabled', {
    businessStore: managerStore,
    getConfig: async () => ({ voiceTransactionsEnabled: false, voiceDailyLimit: 40 }),
  });
  await flushAsync();
  assert.equal(disabledAccess.voiceEnabled.value, false);
  assert.equal(disabledAccess.isVoiceVisible.value, false);
  assert.equal(disabledAccess.quotaLimit.value, 40);
  assert.equal(disabledAccess.isLoading.value, false);

  // 1b. Missing config (null)
  const missingAccess = useVoiceAccess('biz-missing', {
    businessStore: managerStore,
    getConfig: async () => null,
  });
  await flushAsync();
  assert.equal(missingAccess.voiceEnabled.value, false);
  assert.equal(missingAccess.isVoiceVisible.value, false);
  assert.equal(missingAccess.quotaLimit.value, null);
  assert.equal(missingAccess.isLoading.value, false);

  // 1c. getConfig throws
  const errorAccess = useVoiceAccess('biz-error', {
    businessStore: managerStore,
    getConfig: async () => {
      throw new Error('permission-denied');
    },
  });
  await flushAsync();
  assert.equal(errorAccess.voiceEnabled.value, false);
  assert.equal(errorAccess.isVoiceVisible.value, false);
  assert.equal(errorAccess.quotaLimit.value, null);
  assert.equal(errorAccess.isLoading.value, false);

  // 1d. Empty businessId never calls getConfig and fails closed
  let emptyCalls = 0;
  const emptyAccess = useVoiceAccess('', {
    businessStore: managerStore,
    getConfig: async () => {
      emptyCalls += 1;
      return { voiceTransactionsEnabled: true };
    },
  });
  await flushAsync();
  assert.equal(emptyCalls, 0);
  assert.equal(emptyAccess.voiceEnabled.value, false);
  assert.equal(emptyAccess.isVoiceVisible.value, false);
});

test('flag true + manager via businessStore or userStore sets isVoiceVisible true', async () => {
  const getConfig = async () => ({
    voiceTransactionsEnabled: true,
    voiceDailyLimit: 30,
  });

  const viaBusinessStore = useVoiceAccess('biz-mgr-1', {
    businessStore: { isCurrentUserManager: true },
    getConfig,
  });
  await flushAsync();
  assert.equal(viaBusinessStore.voiceEnabled.value, true);
  assert.equal(viaBusinessStore.hasCreatePermission.value, true);
  assert.equal(viaBusinessStore.isVoiceVisible.value, true);
  assert.equal(viaBusinessStore.quotaLimit.value, 30);

  const viaUserStore = useVoiceAccess('biz-mgr-2', {
    userStore: { isCurrentBusinessManager: true },
    getConfig,
  });
  await flushAsync();
  assert.equal(viaUserStore.voiceEnabled.value, true);
  assert.equal(viaUserStore.hasCreatePermission.value, true);
  assert.equal(viaUserStore.isVoiceVisible.value, true);
});

test('flag true + employee checks crearMovimientos permission accurately', async () => {
  const getConfig = async () => ({
    voiceTransactionsEnabled: true,
    voiceDailyLimit: 25,
  });

  const withUserPerm = useVoiceAccess('biz-emp-1', {
    userStore: {
      isCurrentBusinessManager: false,
      hasPermission: (perm) => perm === 'crearMovimientos',
    },
    getConfig,
  });
  await flushAsync();
  assert.equal(withUserPerm.voiceEnabled.value, true);
  assert.equal(withUserPerm.hasCreatePermission.value, true);
  assert.equal(withUserPerm.isVoiceVisible.value, true);

  const withBusinessPerm = useVoiceAccess('biz-emp-2', {
    businessStore: {
      isCurrentUserManager: false,
      hasPermission: (perm) => perm === 'crearMovimientos',
    },
    getConfig,
  });
  await flushAsync();
  assert.equal(withBusinessPerm.isVoiceVisible.value, true);

  const withoutPerm = useVoiceAccess('biz-emp-3', {
    businessStore: {
      isCurrentUserManager: false,
      hasPermission: () => false,
    },
    userStore: {
      isCurrentBusinessManager: false,
      hasPermission: () => false,
    },
    getConfig,
  });
  await flushAsync();
  assert.equal(withoutPerm.voiceEnabled.value, true);
  assert.equal(withoutPerm.hasCreatePermission.value, false);
  assert.equal(withoutPerm.isVoiceVisible.value, false);
});

test('caches config per businessId until refresh({ force: true }) or clearVoiceAccessCache()', async () => {
  let calls = 0;
  const getConfig = async (businessId) => {
    calls += 1;
    return {
      voiceTransactionsEnabled: calls !== 2,
      voiceDailyLimit: businessId === 'biz-cache' ? 40 : 10,
    };
  };

  const first = useVoiceAccess('biz-cache', {
    businessStore: { isCurrentUserManager: true },
    getConfig,
  });
  await flushAsync();
  assert.equal(calls, 1);
  assert.equal(first.voiceEnabled.value, true);
  assert.equal(first.quotaLimit.value, 40);

  // Regular refresh hits cache
  await first.refresh();
  assert.equal(calls, 1);

  // Second instance for same businessId also hits cache
  const second = useVoiceAccess('biz-cache', {
    businessStore: { isCurrentUserManager: true },
    getConfig,
  });
  await flushAsync();
  assert.equal(calls, 1);
  assert.equal(second.voiceEnabled.value, true);

  // Force refresh bypasses cache
  await first.refresh({ force: true });
  assert.equal(calls, 2);
  assert.equal(first.voiceEnabled.value, false);

  // clearVoiceAccessCache forces next read to hit getConfig again
  clearVoiceAccessCache();
  await first.refresh();
  assert.equal(calls, 3);
  assert.equal(first.voiceEnabled.value, true);
});

test('updateQuotaFromResponse updates session quota refs and computes low/exhausted flags', async () => {
  const access = useVoiceAccess('biz-quota', {
    businessStore: { isCurrentUserManager: true },
    getConfig: async () => ({
      voiceTransactionsEnabled: true,
      voiceDailyLimit: 40,
    }),
  });
  await flushAsync();

  assert.equal(access.quotaRemaining.value, null);
  assert.equal(access.quotaLimit.value, 40);
  assert.equal(access.isQuotaLow.value, false);
  assert.equal(access.isQuotaExhausted.value, false);

  access.updateQuotaFromResponse({ quotaRemaining: 12, quotaLimit: 40 });
  assert.equal(access.quotaRemaining.value, 12);
  assert.equal(access.isQuotaLow.value, false);
  assert.equal(access.isQuotaExhausted.value, false);

  access.updateQuotaFromResponse({ quotaRemaining: 5 });
  assert.equal(access.quotaRemaining.value, 5);
  assert.equal(access.quotaLimit.value, 40);
  assert.equal(access.isQuotaLow.value, true);
  assert.equal(access.isQuotaExhausted.value, false);

  access.updateQuotaFromResponse({ quotaRemaining: 0 });
  assert.equal(access.quotaRemaining.value, 0);
  assert.equal(access.isQuotaLow.value, false);
  assert.equal(access.isQuotaExhausted.value, true);

  // Non-numeric values are ignored safely
  access.updateQuotaFromResponse({ quotaRemaining: 'invalid', quotaLimit: null });
  assert.equal(access.quotaRemaining.value, 0);
  assert.equal(access.quotaLimit.value, 40);
});

test('invalid voiceDailyLimit values normalize to null', async () => {
  const cases = [0, -5, 3.5, '40', null, undefined];
  for (let i = 0; i < cases.length; i += 1) {
    const val = cases[i];
    const access = useVoiceAccess(`biz-limit-${i}`, {
      businessStore: { isCurrentUserManager: true },
      getConfig: async () => ({
        voiceTransactionsEnabled: true,
        voiceDailyLimit: val,
      }),
    });
    await flushAsync();
    assert.equal(access.quotaLimit.value, null, `Expected null for ${String(val)}`);
  }
});

test('switching reactive businessId ref reloads config and resets session quotaRemaining to null', async () => {
  const requestedIds = [];
  const configs = {
    'biz-a': { voiceTransactionsEnabled: true, voiceDailyLimit: 40 },
    'biz-b': { voiceTransactionsEnabled: false, voiceDailyLimit: 15 },
  };
  const businessIdRef = ref('biz-a');

  const access = useVoiceAccess(businessIdRef, {
    businessStore: { isCurrentUserManager: true },
    getConfig: async (businessId) => {
      requestedIds.push(businessId);
      return configs[businessId] || null;
    },
  });
  await flushAsync();

  assert.deepEqual(requestedIds, ['biz-a']);
  assert.equal(access.voiceEnabled.value, true);
  assert.equal(access.quotaLimit.value, 40);

  access.updateQuotaFromResponse({ quotaRemaining: 3, quotaLimit: 40 });
  assert.equal(access.quotaRemaining.value, 3);
  assert.equal(access.isQuotaLow.value, true);

  // Switch to biz-b
  businessIdRef.value = 'biz-b';
  assert.equal(access.quotaRemaining.value, null);
  assert.equal(access.isQuotaLow.value, false);
  await flushAsync();

  assert.deepEqual(requestedIds, ['biz-a', 'biz-b']);
  assert.equal(access.voiceEnabled.value, false);
  assert.equal(access.isVoiceVisible.value, false);
  assert.equal(access.quotaLimit.value, 15);
  assert.equal(access.quotaRemaining.value, null);
});

test('getter businessIdSource works reactively and only invokes getConfig with no extra reads', async () => {
  const requested = [];
  const state = ref({ id: 'biz-getter-1' });
  let unexpectedCalls = 0;

  const forbiddenDbMock = {
    doc: () => {
      unexpectedCalls += 1;
      throw new Error('Unexpected Firestore doc() call');
    },
    getDoc: () => {
      unexpectedCalls += 1;
      throw new Error('Unexpected Firestore getDoc() call');
    },
    collection: () => {
      unexpectedCalls += 1;
      throw new Error('Unexpected Firestore collection() call');
    },
  };

  const access = useVoiceAccess(() => state.value.id, {
    businessStore: { isCurrentUserManager: true },
    getConfig: async (businessId) => {
      requested.push(businessId);
      return { voiceTransactionsEnabled: true, voiceDailyLimit: 20 };
    },
    db: forbiddenDbMock,
  });
  await flushAsync();

  assert.deepEqual(requested, ['biz-getter-1']);
  assert.equal(unexpectedCalls, 0);
  assert.equal(access.isVoiceVisible.value, true);

  // Switch via getter
  state.value = { id: 'biz-getter-2' };
  await flushAsync();
  assert.deepEqual(requested, ['biz-getter-1', 'biz-getter-2']);
  assert.equal(unexpectedCalls, 0);
});

test('stale async config response does not overwrite newer businessId state', async () => {
  const resolvers = {};
  const businessIdRef = ref('biz-slow');

  const access = useVoiceAccess(businessIdRef, {
    businessStore: { isCurrentUserManager: true },
    getConfig: (businessId) =>
      new Promise((resolve) => {
        resolvers[businessId] = resolve;
      }),
  });

  // Switch to biz-fast before biz-slow resolves
  businessIdRef.value = 'biz-fast';
  resolvers['biz-fast']({ voiceTransactionsEnabled: true, voiceDailyLimit: 12 });
  await flushAsync();
  assert.equal(access.voiceEnabled.value, true);
  assert.equal(access.quotaLimit.value, 12);

  // Now biz-slow resolves late; must NOT overwrite biz-fast state
  resolvers['biz-slow']({ voiceTransactionsEnabled: false, voiceDailyLimit: 99 });
  await flushAsync();
  assert.equal(access.voiceEnabled.value, true);
  assert.equal(access.quotaLimit.value, 12);
});
