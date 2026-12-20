/**
 * @file expenseDomain.js
 * @description Lógica de dominio 100% pura para flujos de egresos (`materials`, `labor`, `overhead`, `owner_draw`).
 * Sin dependencias de Vue, Pinia, vue-router, DOM ni Firebase SDK.
 * Todos los imports internos usan rutas relativas con extensión `.js` para compatibilidad Node ESM / Vite.
 */

import { round2, addMoney, multiplyMoney } from '../../utils/mathUtils.js';
import {
  normalizePresentationFactor,
  toBaseQuantity,
  toBaseUnitCost,
  validateQuantity,
} from '../../utils/presentationMath.js';
import { getBusinessCapabilities } from '../../utils/businessCapabilities.js';
import {
  Bucket,
  classifyMaterials,
  classifyPayroll,
  suggestSplit,
  getVisiblePayLaborRoles,
} from '../../utils/expenseBucketClassifier.js';
import { calculatePaymentStatus } from '../../utils/paymentCalculator.js';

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

const EXPENSE_ACCOUNT_LABELS = {
  cash: 'Efectivo',
  bank: 'Banco',
};

/**
 * Aplica una categoría o preset de Negocio y Dueño sobre un borrador de egreso sin mutarlo.
 * @param {Object} tx
 * @param {{ category?: string|null, preset?: string|null }} options
 * @returns {Object}
 */
export function applyExpenseTypePreset(tx = {}, { category = null, preset = null } = {}) {
  if (preset === 'owner_salary') {
    return {
      ...tx,
      category: 'labor',
      subcategory: 'owner_salary',
      expensePreset: 'owner_salary',
      statementLine: null,
    };
  }

  if (preset === 'family_salary') {
    return {
      ...tx,
      category: 'labor',
      subcategory: 'family_salary',
      expensePreset: 'family_salary',
      statementLine: null,
    };
  }

  if (preset === 'owner_draw' || category === 'owner_draw') {
    return {
      ...tx,
      category: 'owner_draw',
      subcategory: 'personal_withdrawal',
      expensePreset: 'owner_draw',
      statementLine: 'owner_draw',
    };
  }

  const shouldResetPreset =
    category !== 'labor' ||
    tx?.category !== 'labor' ||
    tx?.expensePreset === 'owner_draw';

  if (shouldResetPreset) {
    return {
      ...tx,
      category,
      subcategory: null,
      expensePreset: null,
      statementLine: null,
    };
  }

  return {
    ...tx,
    category,
  };
}

/**
 * Calcula el total monetario de una lista de materiales comprados (`materialItems`).
 * @param {Array<Object>} materialItems
 * @returns {number}
 */
export function computeMaterialsTotal(materialItems = []) {
  if (!Array.isArray(materialItems) || materialItems.length === 0) {
    return 0;
  }

  return round2(
    materialItems.reduce((sum, material) => {
      const cost = parseFloat(material?.cost) || 0;
      const quantity = parseFloat(material?.quantity) || 0;
      return addMoney(sum, multiplyMoney(cost, quantity));
    }, 0)
  );
}

/**
 * Obtiene el monto total autoritativo de un borrador de egreso.
 * @param {Object} tx
 * @returns {number}
 */
export function getExpenseTotal(tx = {}) {
  if (tx?.category === 'materials' && Array.isArray(tx?.materialItems) && tx.materialItems.length > 0) {
    return computeMaterialsTotal(tx.materialItems);
  }
  return round2(Number(tx?.amount) || 0);
}

/**
 * Construye y valida una línea de compra de material/mercadería (`transaction.materialItems[]`).
 * @param {Object} input
 * @param {Object|null} [product=null]
 * @param {Object} [options={}]
 * @param {string|null} [options.businessType=null]
 * @param {() => string} [options.idGenerator]
 * @returns {{ valid: boolean, errors: string[], item: Object, quantityValidation: Object, costIncreaseAlert: Object|null }}
 */
export function buildMaterialPurchaseItem(input = {}, product = null, options = {}) {
  const errors = [];
  const generateId =
    typeof options.idGenerator === 'function' ? options.idGenerator : defaultIdGenerator;

  const oldOrNewProduct = input.oldOrNewProduct || (product ? 'old' : 'new');
  const isNew = oldOrNewProduct === 'new';

  const capabilities = getBusinessCapabilities(options.businessType);
  const defaultProductType = capabilities.enableRawMaterials ? 'RAW_MATERIAL' : 'MERCH';
  const productType = product?.type || input.productType || defaultProductType;

  const description = (input.description ?? product?.description ?? '').trim();
  const unit = input.unit || product?.unit || 'uni';
  const qty = Number(input.quantity || 0);
  const cost = Number(input.cost || 0);

  if (!description) {
    errors.push('La descripción del material es requerida');
  }
  if (!(qty > 0)) {
    errors.push('La cantidad debe ser mayor a 0');
  }
  if (!(cost > 0)) {
    errors.push('El costo debe ser mayor a 0');
  }
  if (!unit) {
    errors.push('La unidad es requerida');
  }

  const hasVariants = Boolean(input.hasVariants ?? product?.hasVariants);
  const variantId = input.variantId || null;
  if (hasVariants && !variantId) {
    errors.push('Debes seleccionar una variante');
  }

  const isCustomPackage = Boolean(input.isCustomPackage);
  const rawFactor = Number(input.conversionFactor ?? 1);
  const presentationName = isCustomPackage
    ? (input.presentationName || '').trim()
    : input.presentationName || (unit || 'uni').toUpperCase();

  if (isCustomPackage) {
    if (!presentationName || !rawFactor || rawFactor <= 0 || rawFactor === 1) {
      errors.push('El empaque personalizado requiere nombre y factor mayor a 0 y distinto de 1');
    }
  }

  const factor = normalizePresentationFactor(rawFactor || 1);
  const presentation = {
    id: input.presentationId || (isCustomPackage ? `pres_${Date.now().toString(36)}` : 'pres_base'),
    name: presentationName || 'Empaque',
    factor,
  };

  const quantityValidation =
    qty > 0
      ? validateQuantity({ qty, presentation, unit })
      : { valid: true };

  if (!quantityValidation.valid) {
    errors.push(quantityValidation.error);
  }

  const baseQuantity =
    input.baseQuantity !== undefined && input.baseQuantity !== null
      ? Number(input.baseQuantity)
      : toBaseQuantity(qty, factor);
  const baseUnitCost =
    input.baseUnitCost !== undefined && input.baseUnitCost !== null
      ? Number(input.baseUnitCost)
      : toBaseUnitCost(cost, factor);
  const totalCost = round2(qty * cost);

  const isNewPresentationOnTheFly = !isNew && Boolean(input.isNewPresentationOnTheFly || isCustomPackage);
  const presentationUsage = Array.isArray(input.presentationUsage)
    ? input.presentationUsage
    : productType === 'RAW_MATERIAL'
      ? ['buy']
      : ['buy', 'sell'];

  const productId = product?.uuid || input.selectedProductUuid || input.productId || generateId();
  const itemUuid = input.uuid || generateId();

  // Alerta de incremento de costo (>= 5%)
  const prevCost = Number(product?.cost || 0);
  let costIncreaseAlert = null;
  if (product && prevCost > 0 && baseUnitCost >= prevCost * 1.05) {
    costIncreaseAlert = {
      productId: product.uuid || productId,
      previousCost: prevCost,
      newUnitCost: baseUnitCost,
      pct: Math.round(((baseUnitCost - prevCost) / prevCost) * 100),
    };
  }

  const item = {
    uuid: itemUuid,
    productId,
    description,
    quantity: qty,
    unit,
    cost,
    totalCost,
    oldOrNewProduct,
    productType,
    variantId,
    variantLabel: input.variantLabel || null,
    variantSku: input.variantSku || null,
    presentationId: presentation.id,
    presentationName: presentation.name,
    conversionFactor: factor,
    isNewPresentationOnTheFly,
    presentationUsage,
    baseQuantity,
    baseUnitCost,
    stockLogId: null,
  };

  return {
    valid: errors.length === 0,
    errors,
    item,
    quantityValidation,
    costIncreaseAlert,
  };
}

/**
 * Configura el bucket de un egreso de materiales según el tipo de negocio.
 * @param {Object} tx
 * @param {string|null} businessType
 * @returns {Object}
 */
export function configureMaterialsExpense(tx = {}, businessType = null) {
  return {
    ...tx,
    category: 'materials',
    bucket: classifyMaterials(businessType),
  };
}

/**
 * Configura un gasto de nómina (`labor`) incluyendo destinatario (owner/family/other) y rol `paylabor`.
 * @param {Object} tx
 * @param {Object} [input={}]
 * @param {string|null} [businessType=null]
 * @returns {Object}
 */
export function configureLaborExpense(tx = {}, input = {}, businessType = null) {
  const recipient = input.recipient || null;
  const previousRecipient = input.previousRecipient || null;
  const prevSubcategory = tx?.subcategory || null;
  const prevPreset = tx?.expensePreset || null;

  const visibleRoles = getVisiblePayLaborRoles(businessType) || {};
  const visibleKeys = Object.keys(visibleRoles).filter((key) => Boolean(visibleRoles[key]));
  const autoSingleRole =
    visibleKeys.length === 1 && visibleKeys[0] === 'ADMIN_SUPPORT' ? 'ADMIN_SUPPORT' : null;

  let next = {
    ...tx,
    category: 'labor',
  };

  if (recipient) {
    next.expenseId = null;
  }

  if (recipient === 'owner_salary') {
    const currentDesc = (input.description ?? tx?.description ?? '').trim();
    const isOtherTypeDesc =
      previousRecipient === 'family_salary' ||
      previousRecipient === 'other' ||
      (!previousRecipient &&
        prevSubcategory !== 'owner_salary' &&
        prevPreset !== 'owner_salary') ||
      !currentDesc ||
      currentDesc === 'Salario de los familiares' ||
      currentDesc === 'Salario a familiares' ||
      currentDesc.startsWith('Salario familiar:') ||
      currentDesc.startsWith('Retiro personal');

    next = {
      ...next,
      subcategory: 'owner_salary',
      expensePreset: 'owner_salary',
      statementLine: null,
      oldOrNewExpense: 'new',
      description: isOtherTypeDesc ? 'Salario del dueño' : currentDesc,
    };

    const currentAmount = Number(input.amount ?? tx?.amount ?? 0);
    const ownerSalaryAmount = Number(input.ownerSalaryAmount || 0);
    if (!(currentAmount > 0) && ownerSalaryAmount > 0) {
      next.amount = ownerSalaryAmount;
    } else if (input.amount !== undefined) {
      next.amount = input.amount;
    }
  } else if (recipient === 'family_salary') {
    const familyMemberName = (input.familyMemberName || '').trim();
    next = {
      ...next,
      subcategory: 'family_salary',
      expensePreset: 'family_salary',
      statementLine: null,
      oldOrNewExpense: 'new',
      description: familyMemberName
        ? `Salario familiar: ${familyMemberName}`
        : input.description !== undefined
          ? input.description
          : 'Salario de los familiares',
    };
    if (input.amount !== undefined) {
      next.amount = input.amount;
    }
  } else if (recipient === 'other') {
    const currentDesc = (input.description ?? tx?.description ?? '').trim();
    const cameFromSalaryPreset =
      previousRecipient === 'owner_salary' ||
      previousRecipient === 'family_salary' ||
      prevSubcategory === 'owner_salary' ||
      prevSubcategory === 'family_salary' ||
      prevPreset === 'owner_salary' ||
      prevPreset === 'family_salary' ||
      currentDesc === 'Salario del dueño' ||
      currentDesc === 'Salario de los familiares' ||
      currentDesc === 'Salario a familiares' ||
      currentDesc.startsWith('Salario familiar:');

    next = {
      ...next,
      subcategory: null,
      expensePreset: null,
      statementLine: null,
    };

    if (cameFromSalaryPreset) {
      next.description = '';
      next.oldOrNewExpense = null;
    } else if (input.description !== undefined) {
      next.description = input.description;
    }
    if (input.amount !== undefined) {
      next.amount = input.amount;
    }
  } else {
    if (input.description !== undefined) next.description = input.description;
    if (input.amount !== undefined) next.amount = input.amount;
  }

  const chosenRole =
    input.paylabor !== undefined
      ? input.paylabor
      : next.paylabor || autoSingleRole || null;

  if (chosenRole) {
    next.paylabor = chosenRole;
    next.bucket = classifyPayroll(businessType, chosenRole);
    next.splits = null;
  }

  return next;
}

/**
 * Configura un gasto general (`overhead`) y sus splits si `overheadUsage === 'MIXED'`.
 * @param {Object} tx
 * @param {Object} [input={}]
 * @param {string|null} [businessType=null]
 * @returns {Object}
 */
export function configureOverheadExpense(tx = {}, input = {}, businessType = null) {
  const description = input.description !== undefined ? input.description : tx?.description || '';
  const amount =
    input.amount !== undefined
      ? Number(input.amount) || 0
      : Number(tx?.amount) || 0;
  const overheadUsage =
    input.overheadUsage !== undefined ? input.overheadUsage : tx?.overheadUsage || null;

  const base = {
    ...tx,
    category: 'overhead',
    description,
    amount,
    overheadUsage,
  };

  if (overheadUsage === 'PRODUCE') {
    return {
      ...base,
      bucket: Bucket.MANUFACTURING_OH,
      splits: null,
    };
  }

  if (overheadUsage === 'ADMIN') {
    return {
      ...base,
      bucket: Bucket.OVERHEAD,
      splits: null,
    };
  }

  if (overheadUsage === 'MIXED') {
    if (Array.isArray(input.splits) && input.splits.length > 0) {
      return {
        ...base,
        bucket: null,
        splits: input.splits.map((s) => ({ ...s })),
      };
    }

    let producePct;
    let adminPct;
    let produceAmt;
    let adminAmt;

    if (input.produceAmount !== undefined && input.produceAmount !== null) {
      const clamped = Math.min(Math.max(Number(input.produceAmount) || 0, 0), amount);
      produceAmt = round2(clamped);
      adminAmt = round2(amount - produceAmt);
      producePct = amount > 0 ? produceAmt / amount : 0;
      adminPct = amount > 0 ? 1 - producePct : 0;
    } else if (input.adminAmount !== undefined && input.adminAmount !== null) {
      const clamped = Math.min(Math.max(Number(input.adminAmount) || 0, 0), amount);
      adminAmt = round2(clamped);
      produceAmt = round2(amount - adminAmt);
      adminPct = amount > 0 ? adminAmt / amount : 0;
      producePct = amount > 0 ? 1 - adminPct : 0;
    } else if (input.producePercentage !== undefined && input.producePercentage !== null) {
      producePct = Math.min(Math.max(Number(input.producePercentage) || 0, 0), 1);
      adminPct = 1 - producePct;
      produceAmt = round2(amount * producePct);
      adminAmt = round2(amount - produceAmt);
    } else {
      const suggested = suggestSplit(businessType, description);
      producePct = suggested.produce;
      adminPct = suggested.admin;
      produceAmt = round2(amount * producePct);
      adminAmt = round2(amount - produceAmt);
    }

    return {
      ...base,
      bucket: null,
      splits:
        amount > 0
          ? [
              { bucket: Bucket.MANUFACTURING_OH, amount: produceAmt, percentage: producePct },
              { bucket: Bucket.OVERHEAD, amount: adminAmt, percentage: adminPct },
            ]
          : [],
    };
  }

  return base;
}

/**
 * Configura un retiro personal del dueño (`owner_draw`).
 * @param {Object} tx
 * @param {Object} [input={}]
 * @returns {Object}
 */
export function configureOwnerDrawExpense(tx = {}, input = {}) {
  const cleanReason = (input.withdrawalReason || '').trim();
  const description = cleanReason
    ? `Retiro personal: ${cleanReason}`
    : (input.description || tx?.description || 'Retiro personal del dueño').trim();

  const next = {
    ...tx,
    category: 'owner_draw',
    subcategory: 'personal_withdrawal',
    expensePreset: 'owner_draw',
    statementLine: 'owner_draw',
    oldOrNewExpense: 'new',
    description: description || 'Retiro personal del dueño',
    bucket: null,
    paylabor: null,
    overheadUsage: null,
    splits: null,
  };

  if (input.amount !== undefined) {
    next.amount = Number(input.amount) || 0;
  }

  return next;
}

/**
 * Aplica la plantilla/clasificación de un gasto existente seleccionado en búsqueda sobre el borrador.
 * @param {Object} tx
 * @param {Object} existingExpense
 * @param {Object} [options={}]
 * @param {string|null} [options.businessType=null]
 * @returns {Object}
 */
export function applyExpenseTemplate(tx = {}, existingExpense = {}, options = {}) {
  const oldOrNewExpense = existingExpense.oldOrNewExpense || (existingExpense.selectedExpenseId || existingExpense.uuid ? 'old' : 'new');

  let next = {
    ...tx,
    description: existingExpense.description ?? tx?.description ?? '',
    expenseId: existingExpense.selectedExpenseId ?? existingExpense.uuid ?? null,
    oldOrNewExpense,
  };

  if (existingExpense.category) {
    next.category = existingExpense.category;
  }
  if (existingExpense.subcategory) {
    next.subcategory = existingExpense.subcategory;
  }
  if (existingExpense.subsubcategory) {
    next.subsubcategory = existingExpense.subsubcategory;
  }

  if (existingExpense.paylabor) {
    next.paylabor = existingExpense.paylabor;
  } else if (next.category === 'labor' && oldOrNewExpense === 'new') {
    const visibleRoles = getVisiblePayLaborRoles(options.businessType) || {};
    const visibleKeys = Object.keys(visibleRoles).filter((key) => Boolean(visibleRoles[key]));
    if (visibleKeys.length === 1 && visibleKeys[0] === 'ADMIN_SUPPORT') {
      next.paylabor = 'ADMIN_SUPPORT';
      next.bucket = classifyPayroll(options.businessType, 'ADMIN_SUPPORT');
      next.splits = null;
    }
  }

  if (existingExpense.overheadUsage) {
    next.overheadUsage = existingExpense.overheadUsage;
  }
  if (existingExpense.statementLine) {
    next.statementLine = existingExpense.statementLine;
  }
  if (existingExpense.bucket) {
    next.bucket = existingExpense.bucket;
  }
  if (existingExpense.splits) {
    next.splits = existingExpense.splits;
  }

  return next;
}

/**
 * Resuelve y valida el método de pago de un egreso contra los saldos disponibles.
 * Permite devengado / crédito total incluso con saldo 0.
 * @param {number} totalAmount
 * @param {Object} paymentInput
 * @param {string} paymentInput.method - 'cash' | 'bank'
 * @param {'complete'|'partial'|'credit'} [paymentInput.paymentType='complete']
 * @param {number} [paymentInput.partialAmount=0]
 * @param {boolean} [paymentInput.autoAdjust=false]
 * @param {string} [paymentInput.userId='unknown']
 * @param {string|null} [paymentInput.paymentUuid=null]
 * @param {Object|null} [paymentInput.paymentDate=null]
 * @param {Object|null} [dailyBalances=null]
 * @returns {Object}
 */
export function resolveExpensePayment(totalAmount, paymentInput = {}, dailyBalances = null) {
  const total = round2(Number(totalAmount) || 0);
  const method = paymentInput?.method || null;
  let paymentType = paymentInput?.paymentType || 'complete';
  let partialAmount = round2(Number(paymentInput?.partialAmount) || 0);

  const cashBalance = Number(dailyBalances?.cash ?? dailyBalances?.expectedFinalCash ?? 0);
  const bankBalance = Number(dailyBalances?.bank ?? dailyBalances?.expectedFinalBank ?? 0);
  const activeBalance =
    method === 'cash' ? cashBalance : method === 'bank' ? bankBalance : 0;
  const hasAnyValidAccount = cashBalance > 0 || bankBalance > 0;
  const canPayComplete = method ? activeBalance >= total : true;

  let error = null;
  let autoAdjustedToPartial = false;
  let autoSwitchedToComplete = false;

  if (!method) {
    error = 'Debes seleccionar un método de pago';
  } else {
    if (paymentInput?.autoAdjust && paymentType === 'complete' && activeBalance < total) {
      paymentType = 'partial';
      partialAmount = Math.max(0, round2(activeBalance));
      autoAdjustedToPartial = true;
    }

    const currentPaid = paymentType === 'complete' ? total : partialAmount;

    if (paymentType === 'partial') {
      if (currentPaid <= 0) {
        error = 'El abono inicial debe ser mayor a 0';
      } else if (currentPaid >= total) {
        paymentType = 'complete';
        partialAmount = 0;
        autoSwitchedToComplete = true;
      }
    }

    const effectivePaid =
      paymentType === 'complete' ? total : paymentType === 'credit' ? 0 : partialAmount;

    if (!error && paymentType !== 'credit' && dailyBalances !== null && effectivePaid > activeBalance) {
      const label = EXPENSE_ACCOUNT_LABELS[method] || method;
      error = `Saldo insuficiente en ${label} (Disponible: S/ ${activeBalance.toFixed(2)})`;
    }
  }

  const isPartial = paymentType === 'partial' || paymentType === 'credit';
  const paid =
    paymentType === 'partial'
      ? partialAmount
      : paymentType === 'credit'
        ? 0
        : total;
  const balance =
    paymentType === 'credit'
      ? total
      : paymentType === 'partial'
        ? round2(Math.max(total - paid, 0))
        : 0;

  let paymentPatch = null;
  if (method && !error) {
    if (isPartial) {
      const payments = [
        {
          uuid: paymentInput?.paymentUuid || defaultIdGenerator(),
          amount: paid,
          isInitial: true,
          date: paymentInput?.paymentDate || new Date(),
          account: method,
          notes: paid === 0 ? 'Crédito total (sin abono)' : 'Pago inicial',
          registeredBy: paymentInput?.userId || 'unknown',
        },
      ];
      const statusFields = calculatePaymentStatus({
        total,
        payments,
      });
      paymentPatch = {
        account: method,
        amount: total,
        payments,
        paymentStatus: statusFields.paymentStatus,
        totalPaid: statusFields.totalPaid,
        balance: statusFields.balance,
      };
    } else {
      paymentPatch = {
        account: method,
        amount: total,
        payments: [],
        paymentStatus: 'completed',
        totalPaid: total,
        balance: 0,
      };
    }
  }

  return {
    valid: Boolean(method) && !error,
    error,
    method,
    paymentType,
    isPartial,
    paid,
    balance,
    total,
    activeBalance,
    hasAnyValidAccount,
    canPayComplete,
    autoAdjustedToPartial,
    autoSwitchedToComplete,
    paymentPatch,
  };
}
