/**
 * @file transferAndEntityDomain.js
 * @description Lógica de dominio 100% pura para transferencias, reglas de cliente/proveedor
 * y búsqueda/indexación tokenizada de productos, gastos y entidades.
 * Sin dependencias de Vue, Pinia, vue-router, DOM ni Firebase SDK.
 */

import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';

/**
 * Normaliza texto para búsqueda: minúsculas, sin diacríticos, espacios colapsados y trimmed.
 * @param {string} [str='']
 * @returns {string}
 */
export function normalizeSearchText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tokeniza una consulta de búsqueda usando `normalizeSearchText`.
 * @param {string} [query='']
 * @returns {string[]}
 */
export function buildSearchTokens(query = '') {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .map((token) => token.trim())
    .filter(Boolean);
}

/**
 * Obtiene el saldo máximo transferible desde una cuenta origen.
 * @param {string|null} fromAccount - 'cash' | 'bank'
 * @param {Object|null} dailyBalances
 * @returns {number}
 */
export function getTransferMaxAmount(fromAccount, dailyBalances = null) {
  if (!fromAccount || !dailyBalances) return 0;
  if (dailyBalances.hasDailySummary === false) return 0;

  if (fromAccount === 'cash') {
    const cash = Number(dailyBalances.expectedFinalCash ?? dailyBalances.cash ?? 0);
    return Math.max(0, cash);
  }
  if (fromAccount === 'bank') {
    const bank = Number(dailyBalances.expectedFinalBank ?? dailyBalances.bank ?? 0);
    return Math.max(0, bank);
  }
  return 0;
}

/**
 * Resuelve cuentas origen/destino asegurando que nunca sean iguales.
 * @param {string} fromAccount
 * @param {string} toAccount
 * @returns {{ fromAccount: string, toAccount: string }}
 */
export function resolveTransferAccounts(fromAccount, toAccount) {
  if (fromAccount && fromAccount === toAccount) {
    return {
      fromAccount,
      toAccount: fromAccount === 'cash' ? 'bank' : 'cash',
    };
  }
  return { fromAccount, toAccount };
}

/**
 * Valida un borrador de transferencia interna (`cash` <-> `bank`) y el tope de saldo disponible.
 * @param {Object} tx
 * @param {Object|null} [dailyBalances=null]
 * @returns {{ valid: boolean, maxAmount: number|null, clampedAmount: number, errors: string[], errorMessage: string|null }}
 */
export function validateTransferDraft(tx = {}, dailyBalances = null) {
  const errors = [];
  const fromAccount = tx?.fromAccount || null;
  const toAccount = tx?.toAccount || null;
  const amount = Number(tx?.amount);
  const hasBalances = dailyBalances !== null && dailyBalances !== undefined;
  const maxAmount = hasBalances ? getTransferMaxAmount(fromAccount, dailyBalances) : null;

  if (!fromAccount) {
    errors.push('Debes seleccionar la cuenta origen');
  }
  if (!toAccount) {
    errors.push('Debes seleccionar la cuenta destino');
  }
  if (fromAccount && toAccount && fromAccount === toAccount) {
    errors.push('La cuenta origen y destino deben ser diferentes');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('El monto a transferir debe ser mayor a 0');
  }

  let clampedAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  if (hasBalances && fromAccount && Number.isFinite(amount) && amount > 0) {
    if (amount > maxAmount) {
      const label = fromAccount === 'cash' ? 'efectivo' : 'digital/banco';
      errors.push(`Saldo insuficiente en ${label} (Disponible: S/ ${maxAmount.toFixed(2)})`);
      clampedAmount = maxAmount;
    }
  }

  return {
    valid: errors.length === 0,
    maxAmount,
    clampedAmount,
    errors,
    errorMessage: errors[0] || null,
  };
}

/**
 * Determina si una venta/ingreso requiere cliente y dirección de entrega.
 * @param {Object} tx
 * @returns {{ required: boolean, requiresRealClient: boolean, requiresAddress: boolean, reason: 'delivery'|'credit_or_partial'|null }}
 */
export function isClientRequiredForIncome(tx = {}) {
  if (tx?.salesChannel === 'DELIVERY') {
    return {
      required: true,
      requiresRealClient: true,
      requiresAddress: true,
      reason: 'delivery',
    };
  }

  if (tx?.paymentStatus === 'pending' || tx?.paymentStatus === 'partial') {
    return {
      required: true,
      requiresRealClient: false,
      requiresAddress: false,
      reason: 'credit_or_partial',
    };
  }

  return {
    required: false,
    requiresRealClient: false,
    requiresAddress: false,
    reason: null,
  };
}

/**
 * Resuelve los campos de cliente para un borrador de venta sin mutarlo.
 * @param {Object} tx
 * @param {Object|null} [client=null]
 * @returns {{ clientId: string|null, clientName: string|null, clientRucOrDni: string|null, deliveryAddress: string }}
 */
export function resolveIncomeClient(tx = {}, client = null) {
  const requirement = isClientRequiredForIncome(tx);
  const existingAddress = tx?.deliveryAddress || '';

  if (client) {
    const clientId = client.uuid || client.clientId || null;
    if (clientId === ANONYMOUS_CLIENT_ID && requirement.requiresRealClient) {
      return {
        clientId: null,
        clientName: null,
        clientRucOrDni: null,
        deliveryAddress: existingAddress,
      };
    }

    return {
      clientId,
      clientName: client.name || (clientId === ANONYMOUS_CLIENT_ID ? 'Cliente Anónimo' : null),
      clientRucOrDni: client.rucOrDni || null,
      deliveryAddress: client.address || existingAddress,
    };
  }

  if (!requirement.required) {
    return {
      clientId: ANONYMOUS_CLIENT_ID,
      clientName: 'Cliente Anónimo',
      clientRucOrDni: null,
      deliveryAddress: existingAddress,
    };
  }

  return {
    clientId: null,
    clientName: null,
    clientRucOrDni: null,
    deliveryAddress: existingAddress,
  };
}

/**
 * Determina si un egreso requiere obligatoriamente un proveedor asociado.
 * Retiros personales, salario del dueño y salario familiar son opcionales fuera de `AddStock`.
 * @param {Object} tx
 * @param {Object} [context={}]
 * @param {boolean} [context.isAddStockFlow=false]
 * @param {string|null} [context.routeName=null]
 * @returns {boolean}
 */
export function isSupplierRequiredForExpense(tx = {}, context = {}) {
  if (context?.isAddStockFlow || context?.routeName === 'AddStock') {
    return true;
  }

  const isInternalOwnerOrFamily =
    tx?.category === 'owner_draw' ||
    ['owner_salary', 'family_salary', 'personal_withdrawal'].includes(tx?.subcategory);

  return !isInternalOwnerOrFamily;
}

/**
 * Etiqueta legible para movimientos internos de Dueño / Familia.
 * @param {Object} tx
 * @returns {string}
 */
export function getInternalOwnerOrFamilyLabel(tx = {}) {
  if (tx?.category === 'owner_draw' || tx?.subcategory === 'personal_withdrawal') {
    return 'Retiro personal del dueño';
  }
  if (tx?.subcategory === 'owner_salary') {
    return 'Salario del dueño';
  }
  if (tx?.subcategory === 'family_salary') {
    return 'Salario de los familiares';
  }
  return 'Negocio y Dueño';
}

/**
 * Construye un índice plano de búsqueda de productos y variantes activas.
 * Soporta modos: `'transaction'`, `'materials'`, `'production'`, `'acopio'`, `'expense_materials'`.
 * @param {Array<Object>} products
 * @param {Object} [options={}]
 * @param {'transaction'|'materials'|'production'|'acopio'|'expense_materials'} [options.mode='transaction']
 * @param {string|null} [options.excludeProductId=null]
 * @returns {Array<Object>}
 */
export function buildProductSearchIndex(products = [], options = {}) {
  if (!Array.isArray(products)) return [];
  const mode = options.mode || 'transaction';
  const excludeProductId = options.excludeProductId || null;

  let filteredItems = products;
  if (mode === 'transaction') {
    filteredItems = products.filter((p) => p.type !== 'RAW_MATERIAL');
  } else if (mode === 'materials' || mode === 'expense_materials') {
    filteredItems = products.filter((p) => p.trackStock === true);
  } else if (mode === 'production') {
    filteredItems = products.filter(
      (p) => p.composition && p.composition.length > 0 && p.trackStock === true
    );
  } else if (mode === 'acopio') {
    filteredItems = products.filter(
      (p) => (p.type === 'RAW_MATERIAL' || p.type === 'MERCH') && p.trackStock === true
    );
  }

  if (excludeProductId) {
    filteredItems = filteredItems.filter((p) => p.uuid !== excludeProductId);
  }

  const expandVariants =
    mode === 'transaction' || mode === 'production' || mode === 'expense_materials';

  const flatIndex = [];
  for (const p of filteredItems) {
    const productDescription_lc = normalizeSearchText(p.description || '');
    const baseItem = {
      productId: p.uuid,
      productDescription: p.description,
      productDescription_lc,
      productPrice: p.price,
      productCost: p.cost,
      productUnit: p.unit || 'uni',
      productStock: p.stock ?? 0,
      trackStock: p.trackStock ?? false,
      productTrackStock: p.trackStock ?? false,
      type: p.type || 'MERCH',
      hasVariants: Boolean(p.hasVariants),
      composition: p.composition ?? null,
    };

    const variants = Array.isArray(p.variantCombos)
      ? p.variantCombos.filter((variant) => variant?.isActive !== false)
      : [];

    if (expandVariants && baseItem.hasVariants && variants.length > 0) {
      for (const variant of variants) {
        const variantLabel = String(variant?.label || '').trim();
        const variantLabel_lc = normalizeSearchText(variantLabel);
        flatIndex.push({
          ...baseItem,
          searchText_lc: normalizeSearchText(`${baseItem.productDescription} ${variantLabel}`),
          variantId: variant?.id || null,
          variantLabel,
          variantLabel_lc,
          variantSku: variant?.sku || null,
          variantStock: Number(variant?.stock || 0),
        });
      }
      continue;
    }

    flatIndex.push({
      ...baseItem,
      searchText_lc: productDescription_lc,
      variantId: null,
      variantLabel: null,
      variantLabel_lc: '',
      variantSku: null,
      variantStock: null,
    });
  }

  return flatIndex;
}

/**
 * Busca productos por tokens sobre un índice creado con `buildProductSearchIndex`.
 * @param {Array<Object>} index
 * @param {string} [query='']
 * @param {Object} [options={}]
 * @param {number} [options.limit]
 * @param {boolean} [options.includeNewFallback]
 * @param {string} [options.newItemPrefix]
 * @param {'transaction'|'materials'|'production'|'acopio'|'expense_materials'} [options.mode='transaction']
 * @param {boolean} [options.sortResults=true]
 * @returns {Array<Object>}
 */
export function searchProductsByTokens(index = [], query = '', options = {}) {
  if (!Array.isArray(index)) return [];
  const mode = options.mode || 'transaction';
  const q = normalizeSearchText(query || '');
  const tokens = buildSearchTokens(query || '');
  const limit =
    options.limit ?? (mode === 'materials' || mode === 'production' ? 8 : 5);
  const includeNewFallback =
    options.includeNewFallback ?? (mode !== 'materials' && mode !== 'production');
  const newItemPrefix =
    options.newItemPrefix ??
    (mode === 'expense_materials'
      ? 'Registrar nuevo material/insumo: '
      : 'Registrar nuevo producto: ');
  const sortResults = options.sortResults ?? true;

  let results = q
    ? index.filter((entry) => {
        if (!tokens.length) return true;
        return tokens.every((token) => (entry.searchText_lc || '').includes(token));
      })
    : index;

  if (q && sortResults) {
    results = [...results].sort((a, b) => {
      const aDescriptionMatch = tokens.every((token) =>
        (a.productDescription_lc || '').includes(token)
      )
        ? 1
        : 0;
      const bDescriptionMatch = tokens.every((token) =>
        (b.productDescription_lc || '').includes(token)
      )
        ? 1
        : 0;

      if (aDescriptionMatch !== bDescriptionMatch) {
        return bDescriptionMatch - aDescriptionMatch;
      }

      const aStarts = (a.productDescription_lc || '').startsWith(q) ? 1 : 0;
      const bStarts = (b.productDescription_lc || '').startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) {
        return bStarts - aStarts;
      }

      return (a.productDescription || '').localeCompare(b.productDescription || '');
    });
  }

  if (results.length > 0) {
    return results.slice(0, limit);
  }

  if (includeNewFallback) {
    return [
      {
        productDescription: `${newItemPrefix}${query}`,
        isNewProduct: true,
      },
    ];
  }

  return [];
}

/**
 * Construye el índice de búsqueda de gastos recurrentes/previos.
 * @param {Array<Object>} expenses
 * @param {Object} [options={}]
 * @param {string|null} [options.category=null]
 * @param {string[]} [options.excludeSubcategories=[]]
 * @returns {Array<Object>}
 */
export function buildExpenseSearchIndex(expenses = [], options = {}) {
  if (!Array.isArray(expenses)) return [];
  const category = options.category || null;
  const excludeSubcategories = Array.isArray(options.excludeSubcategories)
    ? options.excludeSubcategories
    : [];

  let filtered = expenses;
  if (category) {
    filtered = filtered.filter((e) => e.category === category);
  }
  if (excludeSubcategories.length > 0) {
    filtered = filtered.filter((e) => !excludeSubcategories.includes(e.subcategory));
  }

  return filtered.map((e) => {
    const descNormalized = normalizeSearchText(e.description || '');
    return {
      expenseId: e.uuid,
      expenseDescription: e.description,
      expenseDescription_lc: descNormalized,
      searchText_lc: descNormalized,
      expenseCategory: e.category,
      expenseSubcategory: e.subcategory,
      expenseSubsubcategory: e.subsubcategory || null,
      paylabor: e.paylabor || null,
      overheadUsage: e.overheadUsage || null,
      statementLine: e.statementLine || null,
      bucket: e.bucket || null,
      splits: e.splits || null,
      lastUsedAt: e.metadata?.lastUsedAt,
      totalSpent: e.metadata?.totalSpent || 0,
      occurrences: e.metadata?.occurrences || 0,
    };
  });
}

/**
 * Busca gastos por tokens sobre un índice creado con `buildExpenseSearchIndex`.
 * @param {Array<Object>} index
 * @param {string} [query='']
 * @param {Object} [options={}]
 * @param {number} [options.limit=5]
 * @param {boolean} [options.includeNewFallback=true]
 * @param {string} [options.newItemPrefix='Registrar nuevo gasto: ']
 * @returns {Array<Object>}
 */
export function searchExpensesByTokens(index = [], query = '', options = {}) {
  if (!Array.isArray(index)) return [];
  const tokens = buildSearchTokens(query || '');
  const limit = options.limit ?? 5;
  const includeNewFallback = options.includeNewFallback ?? true;
  const newItemPrefix = options.newItemPrefix ?? 'Registrar nuevo gasto: ';

  const filtered = tokens.length
    ? index.filter((entry) => {
        const text = entry.searchText_lc || entry.expenseDescription_lc || '';
        return tokens.every((token) => text.includes(token));
      })
    : index;

  if (filtered.length > 0) {
    return filtered.slice(0, limit);
  }

  if (includeNewFallback) {
    return [
      {
        expenseDescription: `${newItemPrefix}${query}`,
        isNewExpense: true,
      },
    ];
  }

  return [];
}

/**
 * Búsqueda pura por tokens sobre cualquier lista de entidades (clientes, proveedores, etc.).
 * @param {Array<Object>} entities
 * @param {string} [query='']
 * @param {string[]} [fields=['name', 'phone', 'rucOrDni']]
 * @returns {Array<Object>}
 */
export function searchEntitiesByTokens(
  entities = [],
  query = '',
  fields = ['name', 'phone', 'rucOrDni']
) {
  if (!Array.isArray(entities)) return [];
  const tokens = buildSearchTokens(query || '');
  if (!tokens.length) return entities;

  return entities.filter((entity) => {
    if (!entity) return false;
    const haystack = normalizeSearchText(
      fields
        .map((field) => (entity[field] !== null && entity[field] !== undefined ? String(entity[field]) : ''))
        .join(' ')
    );
    return tokens.every((token) => haystack.includes(token));
  });
}
