/**
 * @file transactionIdempotency.js
 * @description Helpers puros (sin Vue, Pinia, Router, DOM ni Firebase) para
 * checkpoints de ejecución e IDs deterministas en operaciones de transacción.
 */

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

const hashSegment = (value = '') => {
  const input = String(value);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
};

/**
 * Genera un identificador determinista legible y libre de caracteres especiales
 * a partir de un prefijo y segmentos clave.
 * @param {string} prefix
 * @param {...(string|number|null|undefined)} parts
 * @returns {string}
 */
export const buildDeterministicId = (prefix, ...parts) => {
  const safePrefix = String(prefix || 'id')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  const joined = parts
    .map((part) => (part === null || part === undefined ? '' : String(part)))
    .join('|');
  return `${safePrefix}_${hashSegment(joined)}`;
};

/**
 * Obtiene o crea de forma persistente una entrada dentro de un mapa de checkpoint.
 * @template T
 * @param {Record<string, T>} map
 * @param {string|number} key
 * @param {() => T} factory
 * @returns {T}
 */
export const ensureCheckpointEntry = (map, key, factory) => {
  const normalizedKey = String(key);
  if (!Object.prototype.hasOwnProperty.call(map, normalizedKey) || map[normalizedKey] == null) {
    map[normalizedKey] = factory();
  }
  return map[normalizedKey];
};

/**
 * Crea el estado de checkpoints persistente entre reintentos de una transacción.
 * Pre-genera UUIDs antes del primer intento para garantizar idempotencia total.
 * @param {Object} snapshot - Snapshot inmutable inicial de la transacción
 * @param {Object} [options]
 * @param {() => string} [options.idGenerator] - Generador de UUIDs inyectable para tests
 * @returns {Object} executionState
 */
export const createTransactionExecutionState = (snapshot = {}, options = {}) => {
  const generateId =
    typeof options.idGenerator === 'function' ? options.idGenerator : defaultIdGenerator;

  const transactionId = snapshot.uuid || generateId();

  const stockLogsByItemIndex = {};
  if (Array.isArray(snapshot.items)) {
    snapshot.items.forEach((item, index) => {
      const materialLogUuids = {};
      if (Array.isArray(item?.composition)) {
        item.composition.forEach((mat) => {
          if (mat?.productId) {
            materialLogUuids[mat.productId] = generateId();
          }
        });
      }
      stockLogsByItemIndex[String(index)] = {
        stockLogUuid: generateId(),
        stockLogDone: false,
        materialLogUuids,
        materialStockLogs: null,
        completed: false,
        result: null,
      };
    });
  }

  const packagingLogsByProductId = {};
  if (Array.isArray(snapshot.packagingItems)) {
    snapshot.packagingItems.forEach((pkg) => {
      if (pkg?.productId && !packagingLogsByProductId[pkg.productId]) {
        packagingLogsByProductId[pkg.productId] = {
          stockLogUuid: generateId(),
          completed: false,
          result: null,
        };
      }
    });
  }

  const materialPurchaseMap = {};
  if (Array.isArray(snapshot.materialItems)) {
    snapshot.materialItems.forEach((material, index) => {
      const key = String(material?.uuid || index);
      if (!materialPurchaseMap[key]) {
        materialPurchaseMap[key] = {
          stockLogUuid: generateId(),
          completed: false,
          productId: null,
          stockLogId: null,
        };
      }
    });
  }

  const isExistingExpense =
    snapshot.type === 'expense' &&
    snapshot.category !== 'materials' &&
    snapshot.oldOrNewExpense === 'old' &&
    Boolean(snapshot.expenseId);

  const expenseId = isExistingExpense ? snapshot.expenseId : generateId();

  return {
    transactionId,
    stockLogsByItemIndex,
    packagingLogsByProductId,
    materialPurchaseMap,

    expenseId,
    expenseLogId: generateId(),
    expenseWritten: false,
    expenseLogAdded: false,
    expenseMetadataUpdated: false,
    existingExpenseData: null,
    expenseStoreReset: false,

    mainTransactionWritten: false,

    commissionExpenseUuid: generateId(),
    commissionExpenseId: generateId(),
    commissionLogId: generateId(),
    commissionExpenseWritten: false,
    commissionExpenseLogAdded: false,
    commissionExpenseMetadataUpdated: false,
    commissionExpenseReady: false,
    commissionWritten: false,

    deliveryExpenseUuid: generateId(),
    deliveryExpenseId: generateId(),
    deliveryLogId: generateId(),
    deliveryExpenseWritten: false,
    deliveryExpenseLogAdded: false,
    deliveryExpenseMetadataUpdated: false,
    deliveryExpenseReady: false,
    deliveryWritten: false,
  };
};

/**
 * Ejecuta un paso remoto una sola vez por executionState.
 * Si el flag ya está en true, retorna el valor cacheado (si se indicó valueKey).
 * @param {Object} state
 * @param {string} flagKey
 * @param {() => Promise<any>} stepFn
 * @param {string} [valueKey]
 * @returns {Promise<any>}
 */
export const runIdempotentStep = async (state, flagKey, stepFn, valueKey = null) => {
  if (state[flagKey]) {
    return valueKey ? state[valueKey] : undefined;
  }

  const result = await stepFn();
  if (valueKey && result !== undefined) {
    state[valueKey] = result;
  }
  state[flagKey] = true;
  return valueKey ? state[valueKey] : result;
};
