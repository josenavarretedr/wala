/* eslint-disable */

/**
 * Constructor puro y determinista del contexto compacto del negocio
 * para el Motor de Transacciones por Voz de WALA (Etapa 1A).
 *
 * Sin dependencias externas ni imports de Firebase/web.
 */

const DEFAULT_CONTEXT_LIMITS = Object.freeze({
  targetMaxTokens: 3500,
  targetMaxChars: 14000,
  hardMaxTokens: 5000,
  hardMaxChars: 20000,
  maxProducts: 120,
  maxVariantsPerProduct: 12,
  maxClients: 80,
  maxClientAddressChars: 60,
  maxSuppliers: 60,
  maxExpenses: 60,
});

// Sincronizado con apps/web/src/domain/transactions/incomeDomain.js
const DEFAULT_DELIVERY_PLATFORMS = Object.freeze([
  Object.freeze({ id: 'rappi', name: 'Rappi', defaultCommission: 30, enabled: true }),
  Object.freeze({ id: 'pedidosya', name: 'PedidosYa', defaultCommission: 25, enabled: true }),
  Object.freeze({ id: 'ubereats', name: 'Uber Eats', defaultCommission: 30, enabled: true }),
  Object.freeze({ id: 'glovo', name: 'Glovo', defaultCommission: 28, enabled: true }),
  Object.freeze({ id: 'whatsapp', name: 'WhatsApp Directo', defaultCommission: 0, enabled: true }),
]);

const ALLOWED_EXPENSE_CATEGORIES = Object.freeze(['overhead', 'labor']);
const ANONYMOUS_CLIENT_ID = 'anonymous-client';
const SECONDS_VS_MS_THRESHOLD = 1e11;

/**
 * Estima tokens usando la heuristica conservadora de 1 token ~= 4 caracteres.
 * @param {string} text
 * @returns {number}
 */
function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

/**
 * Convierte cualquier representacion de fecha/timestamp a milisegundos epoch.
 * Soporta Firestore Timestamp (`toMillis()`, `{ seconds, nanoseconds }`, `{ _seconds, _nanoseconds }`),
 * instancias `Date`, strings ISO/numericos y numeros (segundos o milisegundos).
 * @param {*} value
 * @returns {number}
 */
function toTimestampMs(value) {
  if (value === null || value === undefined) return 0;

  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      try {
        const ms = Number(value.toMillis());
        return Number.isFinite(ms) ? ms : 0;
      } catch (_err) {
        return 0;
      }
    }

    if (value instanceof Date) {
      const ms = value.getTime();
      return Number.isFinite(ms) ? ms : 0;
    }

    if (value.seconds !== undefined || value._seconds !== undefined) {
      const sec = Number(value.seconds ?? value._seconds ?? 0);
      const ns = Number(value.nanoseconds ?? value._nanoseconds ?? 0);
      if (!Number.isFinite(sec) || !Number.isFinite(ns)) return 0;
      return sec * 1000 + Math.floor(ns / 1e6);
    }

    return 0;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    if (Math.abs(value) > 0 && Math.abs(value) < SECONDS_VS_MS_THRESHOLD) {
      return value * 1000;
    }
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (!Number.isFinite(numeric)) return 0;
      if (Math.abs(numeric) > 0 && Math.abs(numeric) < SECONDS_VS_MS_THRESHOLD) {
        return numeric * 1000;
      }
      return numeric;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

/**
 * Comparador de strings independiente del locale para ordenamiento determinista.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareStrings(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  const la = sa.toLowerCase();
  const lb = sb.toLowerCase();
  if (la < lb) return -1;
  if (la > lb) return 1;
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

function resolvePositiveInt(value, fallback) {
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) {
    return Math.floor(num);
  }
  return fallback;
}

function resolveNonNegativeInt(value, fallback) {
  const num = Number(value);
  if (Number.isFinite(num) && num >= 0) {
    return Math.floor(num);
  }
  return fallback;
}

function toCleanNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(num * 10000) / 10000;
}

function toOptionalString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getEntityId(entry) {
  if (!entry || typeof entry !== 'object') return '';
  return String(entry.id ?? entry.uuid ?? '').trim();
}

function projectPlatforms(config) {
  const source =
    Array.isArray(config?.deliveryPlatforms) && config.deliveryPlatforms.length > 0
      ? config.deliveryPlatforms
      : DEFAULT_DELIVERY_PLATFORMS;

  return source
    .filter((platform) => platform && typeof platform === 'object' && platform.enabled !== false)
    .map((platform) => {
      const id = String(platform.id ?? '').trim();
      const name = String(platform.name ?? id).trim();
      const pct = toCleanNumber(
        platform.defaultCommission ?? platform.commissionPct ?? platform.pct,
        0
      );
      return { id, name, pct };
    })
    .filter((platform) => platform.id.length > 0 || platform.name.length > 0);
}

function projectBiz(business, config, businessProfile) {
  const biz = {};

  const name = toOptionalString(
    businessProfile?.businessName ?? business?.name ?? business?.businessName
  );
  if (name !== null) biz.name = name;

  const type = toOptionalString(
    business?.businessType ?? business?.type ?? businessProfile?.businessType
  );
  if (type !== null) biz.type = type;

  const industry = toOptionalString(business?.industry ?? businessProfile?.industry);
  if (industry !== null) biz.industry = industry;

  const rawOwnerSalary =
    businessProfile?.ownerSalaryAmount ?? business?.ownerSalaryAmount ?? business?.ownerSalary;
  if (rawOwnerSalary !== null && rawOwnerSalary !== undefined && rawOwnerSalary !== '') {
    const ownerSalary = Number(rawOwnerSalary);
    if (Number.isFinite(ownerSalary)) {
      biz.ownerSalary = Math.round(ownerSalary * 10000) / 10000;
    }
  }

  biz.platforms = projectPlatforms(config);
  return biz;
}

function projectPresentations(product) {
  if (!Array.isArray(product?.presentations)) return null;

  const activeSellPresentations = product.presentations.filter(
    (pres) =>
      pres &&
      typeof pres === 'object' &&
      pres.isActive !== false &&
      (!Array.isArray(pres.usage) || pres.usage.includes('sell'))
  );

  if (activeSellPresentations.length === 0) return null;

  if (activeSellPresentations.length === 1) {
    const only = activeSellPresentations[0];
    const factor = Number(only.factor ?? 1);
    const isBaseOrUnit = only.isBase === true || (Number.isFinite(factor) && factor === 1);
    if (isBaseOrUnit && only.allowSellByAmount !== true) {
      return null;
    }
  }

  const basePrice = toCleanNumber(product.price, 0);
  const projected = activeSellPresentations.map((pres) => {
    const factor = toCleanNumber(pres.factor, 1);
    const item = {
      id: String(pres.id ?? '').trim(),
      n: String(pres.name ?? pres.label ?? '').trim(),
      f: factor > 0 ? factor : 1,
      p: toCleanNumber(pres.price ?? basePrice, 0),
    };
    if (pres.allowSellByAmount === true) {
      item.sba = true;
    }
    return item;
  });

  return projected.length > 0 ? projected : null;
}

function projectVariants(product, maxVariantsPerProduct) {
  const rawVariants = Array.isArray(product?.variantCombos)
    ? product.variantCombos
    : Array.isArray(product?.variants)
      ? product.variants
      : null;

  if (!rawVariants || rawVariants.length === 0 || maxVariantsPerProduct <= 0) {
    return null;
  }

  const projected = rawVariants
    .filter((variant) => variant && typeof variant === 'object' && variant.isActive !== false)
    .slice(0, maxVariantsPerProduct)
    .map((variant) => ({
      id: String(variant.id ?? '').trim(),
      l: String(variant.label ?? variant.l ?? variant.name ?? '').trim(),
    }));

  return projected.length > 0 ? projected : null;
}

function projectProduct(product, maxVariantsPerProduct) {
  const id = getEntityId(product);
  const n = String(product.description ?? product.name ?? '').trim();
  const item = {
    id,
    n,
    p: toCleanNumber(product.price, 0),
    u: toOptionalString(product.unit) || 'uni',
    t: toOptionalString(product.type) || 'MERCH',
  };

  const pr = projectPresentations(product);
  if (pr) item.pr = pr;

  const v = projectVariants(product, maxVariantsPerProduct);
  if (v) item.v = v;

  return item;
}

function projectClient(client, maxClientAddressChars) {
  const item = {
    id: getEntityId(client),
    n: String(client.name ?? '').trim(),
  };

  const address = toOptionalString(client.address);
  if (address !== null && maxClientAddressChars > 0) {
    const truncated = address.slice(0, maxClientAddressChars).trim();
    if (truncated.length > 0) {
      item.a = truncated;
    }
  }

  return item;
}

function projectSupplier(supplier) {
  return {
    id: getEntityId(supplier),
    n: String(supplier.name ?? '').trim(),
  };
}

function projectExpense(expense) {
  const item = {
    id: getEntityId(expense),
    n: String(expense.description ?? expense.name ?? '').trim(),
    c: String(expense.category).trim(),
  };

  const sub = toOptionalString(expense.subcategory);
  if (sub !== null) item.sub = sub;

  const ou = toOptionalString(expense.overheadUsage);
  if (ou !== null) item.ou = ou;

  const pl = toOptionalString(expense.paylabor);
  if (pl !== null) item.pl = pl;

  return item;
}

function sortProducts(list) {
  return [...list].sort((a, b) => {
    const lastSaleDiff =
      toTimestampMs(b.lastSaleAt ?? b.metadata?.lastSaleAt) -
      toTimestampMs(a.lastSaleAt ?? a.metadata?.lastSaleAt);
    if (lastSaleDiff !== 0) return lastSaleDiff;

    const updatedDiff = toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
    if (updatedDiff !== 0) return updatedDiff;

    const nameDiff = compareStrings(a.description ?? a.name, b.description ?? b.name);
    if (nameDiff !== 0) return nameDiff;

    return compareStrings(getEntityId(a), getEntityId(b));
  });
}

function sortClients(list) {
  return [...list].sort((a, b) => {
    const lastPurchaseDiff = toTimestampMs(b.lastPurchase) - toTimestampMs(a.lastPurchase);
    if (lastPurchaseDiff !== 0) return lastPurchaseDiff;

    const countDiff = toCleanNumber(b.transactionCount, 0) - toCleanNumber(a.transactionCount, 0);
    if (countDiff !== 0) return countDiff;

    const nameDiff = compareStrings(a.name, b.name);
    if (nameDiff !== 0) return nameDiff;

    return compareStrings(getEntityId(a), getEntityId(b));
  });
}

function sortSuppliers(list) {
  return [...list].sort((a, b) => {
    const lastExpenseDiff = toTimestampMs(b.lastExpense) - toTimestampMs(a.lastExpense);
    if (lastExpenseDiff !== 0) return lastExpenseDiff;

    const countDiff = toCleanNumber(b.transactionCount, 0) - toCleanNumber(a.transactionCount, 0);
    if (countDiff !== 0) return countDiff;

    const nameDiff = compareStrings(a.name, b.name);
    if (nameDiff !== 0) return nameDiff;

    return compareStrings(getEntityId(a), getEntityId(b));
  });
}

function sortExpenses(list) {
  return [...list].sort((a, b) => {
    const lastUsedDiff =
      toTimestampMs(b.metadata?.lastUsedAt) - toTimestampMs(a.metadata?.lastUsedAt);
    if (lastUsedDiff !== 0) return lastUsedDiff;

    const occDiff =
      toCleanNumber(b.metadata?.occurrences, 0) - toCleanNumber(a.metadata?.occurrences, 0);
    if (occDiff !== 0) return occDiff;

    const nameDiff = compareStrings(a.description ?? a.name, b.description ?? b.name);
    if (nameDiff !== 0) return nameDiff;

    return compareStrings(getEntityId(a), getEntityId(b));
  });
}

/**
 * Construye el contexto compacto del negocio para enviar a Gemini,
 * aplicando filtrado, ordenamiento determinista y degradacion progresiva
 * para respetar el presupuesto de caracteres/tokens.
 *
 * @param {Object} [params={}]
 * @param {Object|null} [params.business]
 * @param {Object|null} [params.config]
 * @param {Object|null} [params.businessProfile]
 * @param {Array<Object>} [params.products]
 * @param {Array<Object>} [params.clients]
 * @param {Array<Object>} [params.suppliers]
 * @param {Array<Object>} [params.expenses]
 * @param {Object} [params.options]
 * @returns {{ contextText: string, contextObject: Object, stats: Object }}
 */
function buildVoiceBusinessContext({
  business = null,
  config = null,
  businessProfile = null,
  products = [],
  clients = [],
  suppliers = [],
  expenses = [],
  options = {},
} = {}) {
  const opts = options && typeof options === 'object' ? options : {};

  const targetMaxChars = resolvePositiveInt(
    opts.targetMaxChars ?? opts.maxChars,
    DEFAULT_CONTEXT_LIMITS.targetMaxChars
  );
  const hardMaxChars = resolvePositiveInt(
    opts.hardMaxChars,
    Math.max(DEFAULT_CONTEXT_LIMITS.hardMaxChars, targetMaxChars)
  );
  const maxProducts = resolveNonNegativeInt(
    opts.maxProducts,
    DEFAULT_CONTEXT_LIMITS.maxProducts
  );
  const maxVariantsPerProduct = resolveNonNegativeInt(
    opts.maxVariantsPerProduct,
    DEFAULT_CONTEXT_LIMITS.maxVariantsPerProduct
  );
  const maxClients = resolveNonNegativeInt(
    opts.maxClients,
    DEFAULT_CONTEXT_LIMITS.maxClients
  );
  const maxClientAddressChars = resolveNonNegativeInt(
    opts.maxClientAddressChars,
    DEFAULT_CONTEXT_LIMITS.maxClientAddressChars
  );
  const maxSuppliers = resolveNonNegativeInt(
    opts.maxSuppliers,
    DEFAULT_CONTEXT_LIMITS.maxSuppliers
  );
  const maxExpenses = resolveNonNegativeInt(
    opts.maxExpenses,
    DEFAULT_CONTEXT_LIMITS.maxExpenses
  );

  // 1. Filtrado puro (sin mutar entradas)
  const rawProducts = Array.isArray(products) ? products : [];
  const filteredProducts = rawProducts.filter(
    (product) =>
      product &&
      typeof product === 'object' &&
      product.type !== 'RAW_MATERIAL' &&
      product.isActive !== false
  );

  const rawClients = Array.isArray(clients) ? clients : [];
  const filteredClients = rawClients.filter(
    (client) =>
      client &&
      typeof client === 'object' &&
      client.id !== ANONYMOUS_CLIENT_ID &&
      client.uuid !== ANONYMOUS_CLIENT_ID
  );

  const rawSuppliers = Array.isArray(suppliers) ? suppliers : [];
  const filteredSuppliers = rawSuppliers.filter((supplier) => {
    if (!supplier || typeof supplier !== 'object') return false;
    if (supplier.isActive === false) return false;
    const id = getEntityId(supplier);
    const name = toOptionalString(supplier.name);
    return id.length > 0 && name !== null;
  });

  const rawExpenses = Array.isArray(expenses) ? expenses : [];
  const filteredExpenses = rawExpenses.filter(
    (expense) =>
      expense &&
      typeof expense === 'object' &&
      ALLOWED_EXPENSE_CATEGORIES.includes(expense.category)
  );

  // 2. Ordenamiento determinista + limites base + proyeccion compacta
  const biz = projectBiz(business, config, businessProfile);
  let currentProducts = sortProducts(filteredProducts)
    .slice(0, maxProducts)
    .map((product) => projectProduct(product, maxVariantsPerProduct));
  let currentClients = sortClients(filteredClients)
    .slice(0, maxClients)
    .map((client) => projectClient(client, maxClientAddressChars));
  let currentSuppliers = sortSuppliers(filteredSuppliers)
    .slice(0, maxSuppliers)
    .map((supplier) => projectSupplier(supplier));
  let currentExpenses = sortExpenses(filteredExpenses)
    .slice(0, maxExpenses)
    .map((expense) => projectExpense(expense));

  const truncatedSteps = [];
  let contextObject = {
    biz,
    products: currentProducts,
    clients: currentClients,
    suppliers: currentSuppliers,
    expenses: currentExpenses,
  };
  let contextText = JSON.stringify(contextObject);

  const rebuild = () => {
    contextObject = {
      biz,
      products: currentProducts,
      clients: currentClients,
      suppliers: currentSuppliers,
      expenses: currentExpenses,
    };
    contextText = JSON.stringify(contextObject);
  };

  // 3. Degradacion progresiva determinista si excede targetMaxChars
  if (contextText.length > targetMaxChars) {
    // Paso 1: eliminar direccion de clientes
    const hasAddresses = currentClients.some((c) => Object.prototype.hasOwnProperty.call(c, 'a'));
    if (hasAddresses) {
      currentClients = currentClients.map((c) => ({ id: c.id, n: c.n }));
      truncatedSteps.push('strip_client_addresses');
      rebuild();
    }
  }

  if (contextText.length > targetMaxChars) {
    // Paso 2: recortar clientes y proveedores a 40 cada uno
    if (currentClients.length > 40 || currentSuppliers.length > 40) {
      currentClients = currentClients.slice(0, 40);
      currentSuppliers = currentSuppliers.slice(0, 40);
      truncatedSteps.push('trim_clients_suppliers_40');
      rebuild();
    }
  }

  if (contextText.length > targetMaxChars) {
    // Paso 3: recortar gastos a 30
    if (currentExpenses.length > 30) {
      currentExpenses = currentExpenses.slice(0, 30);
      truncatedSteps.push('trim_expenses_30');
      rebuild();
    }
  }

  // Paso 4: recortar productos por tramos 100 -> 80 -> 60 -> 40
  for (const productCap of [100, 80, 60, 40]) {
    if (contextText.length <= targetMaxChars) break;
    if (currentProducts.length > productCap) {
      currentProducts = currentProducts.slice(0, productCap);
      truncatedSteps.push(`trim_products_${productCap}`);
      rebuild();
    }
  }

  // Paso 5: salvaguarda si sigue excediendo el presupuesto
  if (contextText.length > targetMaxChars && currentProducts.length > 20) {
    currentProducts = currentProducts.slice(0, 20);
    truncatedSteps.push('trim_products_20');
    rebuild();
  }

  if (contextText.length > targetMaxChars) {
    let didTrimMinimal = false;
    while (contextText.length > targetMaxChars) {
      const lists = [
        { key: 'products', arr: currentProducts },
        { key: 'clients', arr: currentClients },
        { key: 'suppliers', arr: currentSuppliers },
        { key: 'expenses', arr: currentExpenses },
      ].filter((entry) => entry.arr.length > 0);

      if (lists.length === 0) break;

      lists.sort((a, b) => b.arr.length - a.arr.length);
      const target = lists[0];
      const nextLen = Math.floor(target.arr.length / 2);

      if (target.key === 'products') currentProducts = currentProducts.slice(0, nextLen);
      else if (target.key === 'clients') currentClients = currentClients.slice(0, nextLen);
      else if (target.key === 'suppliers') currentSuppliers = currentSuppliers.slice(0, nextLen);
      else if (target.key === 'expenses') currentExpenses = currentExpenses.slice(0, nextLen);

      didTrimMinimal = true;
      rebuild();
    }
    if (didTrimMinimal) {
      truncatedSteps.push('trim_all_minimal');
    }
  }

  const stats = {
    productsTotal: filteredProducts.length,
    productsIncluded: currentProducts.length,
    clientsTotal: filteredClients.length,
    clientsIncluded: currentClients.length,
    suppliersTotal: filteredSuppliers.length,
    suppliersIncluded: currentSuppliers.length,
    expensesTotal: filteredExpenses.length,
    expensesIncluded: currentExpenses.length,
    contextChars: contextText.length,
    estimatedContextTokens: estimateTokens(contextText),
    targetMaxChars,
    hardMaxChars,
    truncated: truncatedSteps.length > 0,
    truncatedSteps,
  };

  return { contextText, contextObject, stats };
}

module.exports = {
  DEFAULT_CONTEXT_LIMITS,
  DEFAULT_DELIVERY_PLATFORMS,
  estimateTokens,
  buildVoiceBusinessContext,
};
