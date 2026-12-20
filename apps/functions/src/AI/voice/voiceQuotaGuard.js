/* eslint-disable */

/**
 * Guardas de autenticacion, permisos, feature flag y cuota diaria
 * para el Motor de Transacciones por Voz de WALA (Etapa 2A).
 *
 * No inicializa Firestore al importar el modulo (usa getters perezosos)
 * para permitir pruebas unitarias offline sin credenciales de Firebase.
 */

const { HttpsError } = require('firebase-functions/v2/https');
const { todayStr, DEFAULT_TZ } = require('../../Helpers/time');

const FALLBACK_DEFAULT_DAILY_LIMIT = 40;
const MANAGER_ROLES = Object.freeze([
  'gerente',
  'admin',
  'owner',
  'business_owner',
  'dueño',
]);

function getDefaultDb() {
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

function getFieldValue(FieldValueImpl) {
  if (FieldValueImpl) return FieldValueImpl;
  return require('firebase-admin/firestore').FieldValue;
}

function getDefaultDailyLimit() {
  try {
    const aiConfig = require('../../Helpers/aiConfig');
    const configured = aiConfig && aiConfig.VOICE_LIMITS
      ? aiConfig.VOICE_LIMITS.defaultDailyLimit
      : undefined;
    if (Number.isInteger(configured) && configured > 0) {
      return configured;
    }
  } catch (_err) {
    // Fallback seguro si aiConfig no esta disponible o esta en carga parcial.
  }
  return FALLBACK_DEFAULT_DAILY_LIMIT;
}

/**
 * Valida autenticacion y pertenencia/permisos del usuario en el negocio,
 * replicando exactamente los 5 fallbacks de `Transaction/deleteSale.js`.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.uid
 * @param {string} params.businessId
 * @returns {Promise<{ membership: Object, businessData: Object, timezone: string }>}
 */
async function assertVoiceBusinessPermission({ db, uid, businessId } = {}) {
  if (!uid) {
    throw new HttpsError(
      'unauthenticated',
      'Debes iniciar sesión para usar el registro por voz.'
    );
  }
  if (!businessId || typeof businessId !== 'string' || !businessId.trim()) {
    throw new HttpsError(
      'invalid-argument',
      'El identificador del negocio (businessId) es obligatorio.'
    );
  }

  const firestore = db || getDefaultDb();
  let membership = null;

  // 1. Intentar lectura directa por document ID
  const directSnap = await firestore.doc(`users/${uid}/businesses/${businessId}`).get();
  if (directSnap.exists) {
    membership = directSnap.data() || {};
  }

  // 2. Si no existe, buscar por campo businessId dentro de la subcoleccion
  if (!membership) {
    const querySnap = await firestore
      .collection(`users/${uid}/businesses`)
      .where('businessId', '==', businessId)
      .limit(1)
      .get();
    if (!querySnap.empty) {
      membership = querySnap.docs[0].data() || {};
    }
  }

  // 3. Fallback: Verificar si el usuario es el dueno o colaborador en `businesses/{businessId}`
  const bizSnap = await firestore.doc(`businesses/${businessId}`).get();
  const bizData = bizSnap.exists ? bizSnap.data() || {} : {};
  const isOwner =
    bizData.owner === uid ||
    bizData.gerenteId === uid ||
    bizData.userId === uid ||
    bizData.createdBy === uid;
  const isCollaborator =
    Array.isArray(bizData.collaborators) && bizData.collaborators.includes(uid);

  // 4. Si aun no hay membresia pero es owner del negocio
  if (!membership && isOwner) {
    membership = {
      businessId,
      rol: 'gerente',
      activo: true,
      permissions: { admin: true, crearMovimientos: true },
    };
  }

  // 5. Fallback adicional: verificar perfil del usuario `users/{uid}`
  if (!membership) {
    const userDocSnap = await firestore.doc(`users/${uid}`).get();
    if (userDocSnap.exists) {
      const uData = userDocSnap.data() || {};
      if (uData.businessId === businessId || isCollaborator) {
        membership = {
          businessId,
          rol: uData.rol || 'empleado',
          activo: uData.activo !== false,
          permissions: uData.permissions || {},
        };
      }
    }
  }

  if (!membership) {
    throw new HttpsError('permission-denied', 'No tienes acceso a este negocio.');
  }

  if (membership.activo === false) {
    throw new HttpsError(
      'permission-denied',
      'Tu acceso a este negocio no se encuentra activo.'
    );
  }

  const roleStr = String(membership.rol || '').toLowerCase();
  const isManager =
    isOwner ||
    MANAGER_ROLES.includes(roleStr) ||
    membership.permissions?.admin === true;

  const canCreateMovements = membership.permissions?.crearMovimientos !== false;

  if (!isManager && !canCreateMovements) {
    throw new HttpsError(
      'permission-denied',
      'No tienes permisos para crear movimientos financieros en este negocio.'
    );
  }

  const timezone = bizData.settings?.timezone || bizData.timezone || DEFAULT_TZ;

  return {
    membership,
    businessData: bizData,
    timezone,
  };
}

/**
 * Lee la configuracion del feature flag y limite diario de voz en
 * `businesses/{businessId}/settings/config`.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.businessId
 * @returns {Promise<{ enabled: boolean, dailyLimit: number, configData: Object }>}
 */
async function readVoiceFeatureConfig({ db, businessId } = {}) {
  if (!businessId || typeof businessId !== 'string' || !businessId.trim()) {
    throw new HttpsError(
      'invalid-argument',
      'El identificador del negocio (businessId) es obligatorio.'
    );
  }

  const firestore = db || getDefaultDb();
  const configSnap = await firestore.doc(`businesses/${businessId}/settings/config`).get();
  const configData = configSnap.exists ? configSnap.data() || {} : {};
  const enabled = configData.voiceTransactionsEnabled === true;

  const rawLimit = configData.voiceDailyLimit;
  const dailyLimit =
    Number.isInteger(rawLimit) && rawLimit > 0 ? rawLimit : getDefaultDailyLimit();

  return {
    enabled,
    dailyLimit,
    configData,
  };
}

/**
 * Reserva atomicamente 1 unidad de cuota diaria en
 * `businesses/{businessId}/voiceUsage/{dayKey}`.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.businessId
 * @param {string} params.dayKey
 * @param {number} params.dailyLimit
 * @param {string} [params.uid]
 * @param {Object} [params.FieldValueImpl]
 * @returns {Promise<{ dayKey: string, dailyLimit: number, used: number, quotaRemaining: number }>}
 */
async function reserveVoiceQuota({
  db,
  businessId,
  dayKey,
  dailyLimit,
  uid,
  FieldValueImpl,
} = {}) {
  const firestore = db || getDefaultDb();
  const fv = getFieldValue(FieldValueImpl);
  const resolvedLimit =
    Number.isInteger(dailyLimit) && dailyLimit > 0 ? dailyLimit : getDefaultDailyLimit();
  const usageRef = firestore.doc(`businesses/${businessId}/voiceUsage/${dayKey}`);

  return firestore.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() || {} : {};
    const parsedCount = Number(data.count || 0);
    const currentCount = Number.isFinite(parsedCount) ? Math.max(0, parsedCount) : 0;

    if (currentCount >= resolvedLimit) {
      throw new HttpsError(
        'resource-exhausted',
        `Has alcanzado el límite diario de ${resolvedLimit} registros por voz.`,
        {
          dayKey,
          dailyLimit: resolvedLimit,
          used: currentCount,
          quotaRemaining: 0,
        }
      );
    }

    const newCount = currentCount + 1;
    tx.set(
      usageRef,
      {
        count: newCount,
        dayKey,
        dailyLimit: resolvedLimit,
        lastUid: uid || null,
        updatedAt: fv.serverTimestamp(),
      },
      { merge: true }
    );

    return {
      dayKey,
      dailyLimit: resolvedLimit,
      used: newCount,
      quotaRemaining: Math.max(0, resolvedLimit - newCount),
    };
  });
}

/**
 * Ejecuta la validacion completa de permisos, feature flag y consumo
 * atomico de cuota diaria antes de invocar al proveedor de IA.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.uid
 * @param {string} params.businessId
 * @param {Function} [params.todayStrFn]
 * @param {Object} [params.FieldValueImpl]
 * @returns {Promise<Object>}
 */
async function checkAndConsumeVoiceQuota({
  db,
  uid,
  businessId,
  todayStrFn,
  FieldValueImpl,
} = {}) {
  const { membership, businessData, timezone } = await assertVoiceBusinessPermission({
    db,
    uid,
    businessId,
  });

  const { enabled, dailyLimit, configData } = await readVoiceFeatureConfig({
    db,
    businessId,
  });

  if (!enabled) {
    throw new HttpsError(
      'failed-precondition',
      'El registro de transacciones por voz no está habilitado para este negocio.'
    );
  }

  const dayKeyResolver = typeof todayStrFn === 'function' ? todayStrFn : todayStr;
  const dayKey = dayKeyResolver(timezone);

  const quota = await reserveVoiceQuota({
    db,
    businessId,
    dayKey,
    dailyLimit,
    uid,
    FieldValueImpl,
  });

  return {
    membership,
    businessData,
    configData,
    timezone,
    dayKey: quota.dayKey,
    dailyLimit: quota.dailyLimit,
    used: quota.used,
    quotaRemaining: quota.quotaRemaining,
  };
}

/**
 * Reembolsa de forma segura 1 unidad de cuota diaria ante fallos
 * recuperables del proveedor (timeout, 5xx, red, 429).
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.businessId
 * @param {string} params.dayKey
 * @param {Object} [params.FieldValueImpl]
 * @returns {Promise<{ refunded: boolean, error?: string }>}
 */
async function refundVoiceQuota({ db, businessId, dayKey, FieldValueImpl } = {}) {
  try {
    if (!businessId || !dayKey) {
      return { refunded: false, error: 'Missing businessId or dayKey' };
    }
    const firestore = db || getDefaultDb();
    const fv = getFieldValue(FieldValueImpl);
    const usageRef = firestore.doc(`businesses/${businessId}/voiceUsage/${dayKey}`);

    await usageRef.set(
      {
        count: fv.increment(-1),
        refundedCount: fv.increment(1),
        updatedAt: fv.serverTimestamp(),
      },
      { merge: true }
    );

    return { refunded: true };
  } catch (err) {
    return {
      refunded: false,
      error: err && err.message ? err.message : String(err),
    };
  }
}

module.exports = {
  assertVoiceBusinessPermission,
  readVoiceFeatureConfig,
  reserveVoiceQuota,
  checkAndConsumeVoiceQuota,
  refundVoiceQuota,
};
