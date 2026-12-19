/**
 * @file validateTransactionDraft.js
 * @description Validador puro del wizard y de borradores completos de transacciones WALA.
 * Sin dependencias de Vue, Pinia, vue-router, DOM ni Firebase SDK.
 */

import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';
import { computeIncomeTotals } from './incomeDomain.js';
import { computeMaterialsTotal } from './expenseDomain.js';
import {
  isClientRequiredForIncome,
  isSupplierRequiredForExpense,
  validateTransferDraft,
} from './transferAndEntityDomain.js';

/**
 * Calcula el total esperado de un borrador según su tipo para validaciones de pago.
 * @param {Object} draft
 * @returns {number}
 */
function resolveDraftTotal(draft = {}) {
  if (draft?.type === 'expense') {
    if (draft?.category === 'materials') {
      return Array.isArray(draft.materialItems) && draft.materialItems.length > 0
        ? computeMaterialsTotal(draft.materialItems)
        : Number(draft.amount || 0);
    }
    return Number(draft.amount || 0);
  }
  return computeIncomeTotals(draft).total;
}

/**
 * Retorna la secuencia de pasos requerida para validar un borrador según `type` e industria.
 * @param {Object} draft
 * @param {Object} [context={}]
 * @returns {string[]}
 */
export function getRequiredStepsForDraft(draft = {}, context = {}) {
  const type = draft?.type;
  if (!type) return ['Tipo de transacción'];

  if (type === 'income') {
    const isCooperativaAgricola = context?.industry === 'cooperativa_agricola';
    return isCooperativaAgricola
      ? [
          'Tipo de transacción',
          'Detalles ingreso',
          'Método de pago',
          'Adjuntar cliente',
          'Preview ingreso',
        ]
      : [
          'Tipo de transacción',
          'Detalles ingreso',
          'Canal de venta',
          'Método de pago',
          'Adjuntar cliente',
          'Preview ingreso',
        ];
  }

  if (type === 'quote') {
    return [
      'Tipo de transacción',
      'Detalles cotización',
      'Adjuntar cliente',
      'Preview cotización',
    ];
  }

  if (type === 'order') {
    const isCooperativaAgricola = context?.industry === 'cooperativa_agricola';
    return isCooperativaAgricola
      ? [
          'Tipo de transacción',
          'Detalles pedido',
          'Adjuntar cliente',
          'Preview pedido',
        ]
      : [
          'Tipo de transacción',
          'Detalles pedido',
          'Canal de venta',
          'Adjuntar cliente',
          'Preview pedido',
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
 * Valida un paso individual del flujo de transacciones.
 * Paridad exacta con `NavigationBtnBARB.vue`.
 * @param {string} stepLabel
 * @param {Object} draft
 * @param {Object} [context={}]
 * @param {boolean} [context.isAddStockFlow=false]
 * @param {string|null} [context.routeName=null]
 * @param {string|null} [context.supplierId=null] - Override opcional para flujo AddStock
 * @param {Object|null} [context.dailyBalances=null]
 * @returns {{ valid: boolean, message: string|null, missingFields: string[] }}
 */
export function validateStep(stepLabel, draft = {}, context = {}) {
  const tx = draft || {};
  const missingFields = [];

  switch (stepLabel) {
    case 'Tipo de transacción': {
      const valid = tx.type !== null && tx.type !== undefined;
      return valid
        ? { valid: true, message: null, missingFields: [] }
        : {
            valid: false,
            message: 'Debes seleccionar un tipo de transacción',
            missingFields: ['type'],
          };
    }

    case 'Tipo Egreso': {
      const valid = tx.category !== null && tx.category !== undefined;
      return valid
        ? { valid: true, message: null, missingFields: [] }
        : {
            valid: false,
            message: 'Debes seleccionar un tipo de gasto',
            missingFields: ['category'],
          };
    }

    case 'Cuenta': {
      const valid = tx.account !== null && tx.account !== undefined;
      return valid
        ? { valid: true, message: null, missingFields: [] }
        : {
            valid: false,
            message: 'Debes seleccionar un método de pago',
            missingFields: ['account'],
          };
    }

    case 'Detalles ingreso':
    case 'Detalles pedido':
    case 'Detalles cotización': {
      const valid = Array.isArray(tx.items) && tx.items.length > 0;
      return valid
        ? { valid: true, message: null, missingFields: [] }
        : {
            valid: false,
            message: 'Debes agregar al menos un producto',
            missingFields: ['items'],
          };
    }

    case 'Detalles egreso': {
      if (tx.category === 'materials') {
        if (!Array.isArray(tx.materialItems) || tx.materialItems.length === 0) {
          missingFields.push('materialItems');
        }
        const total =
          Array.isArray(tx.materialItems) && tx.materialItems.length > 0
            ? computeMaterialsTotal(tx.materialItems)
            : Number(tx.amount || 0);
        if (!(total > 0)) {
          missingFields.push('amount');
        }
        return missingFields.length === 0
          ? { valid: true, message: null, missingFields: [] }
          : {
              valid: false,
              message: 'Debes agregar al menos un material a la compra',
              missingFields,
            };
      }

      const hasDescription = Boolean(tx.description && tx.description.trim() !== '');
      const hasAmount = tx.amount !== null && tx.amount !== undefined && Number(tx.amount) > 0;
      const hasCategory = tx.category !== null && tx.category !== undefined;

      if (!hasDescription) missingFields.push('description');
      if (!hasAmount) missingFields.push('amount');
      if (!hasCategory) missingFields.push('category');

      if (!hasDescription || !hasAmount || !hasCategory) {
        let message = 'Completa la descripción, monto y categoría del gasto';
        if (tx.category === 'labor') {
          if (!hasDescription) {
            message = 'Selecciona a quién corresponde el salario y completa la descripción';
          } else if (!hasAmount) {
            message = 'Ingresa un monto mayor a 0';
          }
        }
        return { valid: false, message, missingFields };
      }

      const isNewExpense = tx.oldOrNewExpense === 'new';

      if (tx.category === 'labor') {
        const requiresPaylabor =
          isNewExpense || ['owner_salary', 'family_salary'].includes(tx.subcategory);
        if (requiresPaylabor && (tx.paylabor === null || tx.paylabor === undefined)) {
          return {
            valid: false,
            message: 'Selecciona el rol principal (atención directa, producción o administración)',
            missingFields: ['paylabor'],
          };
        }
        return { valid: true, message: null, missingFields: [] };
      }

      if (isNewExpense && tx.category === 'overhead') {
        const hasOverheadUsage = tx.overheadUsage !== null && tx.overheadUsage !== undefined;
        if (!hasOverheadUsage) {
          return {
            valid: false,
            message: 'Completa la descripción, monto y categoría del gasto',
            missingFields: ['overheadUsage'],
          };
        }
        if (tx.overheadUsage === 'MIXED') {
          const splits = Array.isArray(tx.splits) ? tx.splits : [];
          if (splits.length === 0) {
            return {
              valid: false,
              message: 'Completa la descripción, monto y categoría del gasto',
              missingFields: ['splits'],
            };
          }
          const totalSplit = splits.reduce((sum, s) => sum + (Number(s?.amount) || 0), 0);
          if (Math.abs(totalSplit - Number(tx.amount)) > 0.02) {
            return {
              valid: false,
              message: 'La suma del prorrateo debe coincidir con el monto total del gasto',
              missingFields: ['splits'],
            };
          }
        }
        return { valid: true, message: null, missingFields: [] };
      }

      return { valid: true, message: null, missingFields: [] };
    }

    case 'Detalles transferencia': {
      const result = validateTransferDraft(tx, context?.dailyBalances ?? null);
      if (result.valid) {
        return { valid: true, message: null, missingFields: [] };
      }
      if (!tx.fromAccount) missingFields.push('fromAccount');
      if (!tx.toAccount) missingFields.push('toAccount');
      if (tx.fromAccount && tx.toAccount && tx.fromAccount === tx.toAccount) {
        missingFields.push('toAccount');
      }
      if (!(Number(tx.amount) > 0)) missingFields.push('amount');
      if (context?.dailyBalances && result.maxAmount !== null && Number(tx.amount) > result.maxAmount) {
        missingFields.push('amount');
      }

      return {
        valid: false,
        message:
          missingFields.length > 0 && context?.dailyBalances && Number(tx.amount) > (result.maxAmount ?? Infinity)
            ? result.errorMessage
            : 'Completa cuenta origen, destino y monto de transferencia',
        missingFields: [...new Set(missingFields)],
      };
    }

    case 'Canal de venta': {
      if (tx.salesChannel === 'DELIVERY') {
        const hasPlatform = tx.deliveryPlatform !== null && tx.deliveryPlatform !== undefined;
        const hasCommission =
          tx.platformCommissionPct !== null &&
          tx.platformCommissionPct !== undefined &&
          Number(tx.platformCommissionPct) >= 0;

        if (!hasPlatform) missingFields.push('deliveryPlatform');
        if (!hasCommission) missingFields.push('platformCommissionPct');

        return missingFields.length === 0
          ? { valid: true, message: null, missingFields: [] }
          : {
              valid: false,
              message: 'Selecciona una plataforma de delivery y configura la comisión',
              missingFields,
            };
      }
      return { valid: true, message: null, missingFields: [] };
    }

    case 'Método de pago': {
      const paymentStatus = tx.paymentStatus;
      const hasAccount = tx.account !== null && tx.account !== undefined;
      const hasPayments = Array.isArray(tx.payments) && tx.payments.length > 0;

      if (paymentStatus === 'completed') {
        return hasAccount || hasPayments
          ? { valid: true, message: null, missingFields: [] }
          : {
              valid: false,
              message: 'Selecciona un método de pago y tipo válido',
              missingFields: ['account'],
            };
      }

      if (paymentStatus === 'pending' || paymentStatus === 'partial') {
        const totalPaid = Number(tx.totalPaid || 0);
        const total = resolveDraftTotal(tx);
        const valid = hasPayments && totalPaid >= 0 && totalPaid < total;
        if (!hasPayments) missingFields.push('payments');
        if (!(totalPaid >= 0 && totalPaid < total)) missingFields.push('totalPaid');
        return valid
          ? { valid: true, message: null, missingFields: [] }
          : {
              valid: false,
              message: 'Selecciona un método de pago y tipo válido',
              missingFields,
            };
      }

      return {
        valid: false,
        message: 'Selecciona un método de pago y tipo válido',
        missingFields: ['paymentStatus'],
      };
    }

    case 'Adjuntar cliente': {
      const requirement = isClientRequiredForIncome(tx);
      const hasRealClient = Boolean(tx.clientId && tx.clientId !== ANONYMOUS_CLIENT_ID);
      const hasClient = Boolean(tx.clientId);

      if (requirement.reason === 'delivery') {
        const hasAddress = Boolean(tx.deliveryAddress && tx.deliveryAddress.trim() !== '');
        if (!hasRealClient) {
          return {
            valid: false,
            message: 'Para delivery debes seleccionar un cliente registrado (no anónimo)',
            missingFields: hasAddress ? ['clientId'] : ['clientId', 'deliveryAddress'],
          };
        }
        if (!hasAddress) {
          return {
            valid: false,
            message: 'Para delivery debes ingresar una dirección de envío',
            missingFields: ['deliveryAddress'],
          };
        }
        return { valid: true, message: null, missingFields: [] };
      }

      if (requirement.reason === 'credit_or_partial') {
        return hasClient
          ? { valid: true, message: null, missingFields: [] }
          : {
              valid: false,
              message: 'Debes seleccionar un cliente para continuar con un pago parcial',
              missingFields: ['clientId'],
            };
      }

      return { valid: true, message: null, missingFields: [] };
    }

    case 'Adjuntar proveedor': {
      const supplierRequired = isSupplierRequiredForExpense(tx, context);
      if (!supplierRequired) {
        return { valid: true, message: null, missingFields: [] };
      }

      const supplierId =
        context?.isAddStockFlow || context?.routeName === 'AddStock'
          ? context?.supplierId
          : tx.supplierId;
      const hasSupplier = supplierId !== null && supplierId !== undefined;

      return hasSupplier
        ? { valid: true, message: null, missingFields: [] }
        : {
            valid: false,
            message: 'Debes seleccionar un proveedor para continuar',
            missingFields: ['supplierId'],
          };
    }

    case 'Preview ingreso':
    case 'Preview pedido':
    case 'Preview cotización':
    case 'Preview egreso':
    case 'Preview transferencia':
      return { valid: true, message: null, missingFields: [] };

    case 'Decisión de pago':
      return {
        valid: false,
        message: 'Debes seleccionar una opción para continuar',
        missingFields: ['paymentDecision'],
      };

    default:
      return { valid: true, message: null, missingFields: [] };
  }
}

/**
 * Valida un borrador completo de transacción sin depender de Pinia, Vue ni DOM.
 * @param {Object} draft
 * @param {Object} [context={}]
 * @returns {{
 *   valid: boolean,
 *   missingFields: string[],
 *   errorsByStep: Record<string, string>,
 *   nextRequiredStep: string|null,
 *   summaryMessage: string|null
 * }}
 */
export function validateTransactionDraft(draft = {}, context = {}) {
  const steps = getRequiredStepsForDraft(draft, context);
  const errorsByStep = {};
  const missingFieldsSet = new Set();
  let nextRequiredStep = null;

  for (const stepLabel of steps) {
    const result = validateStep(stepLabel, draft, context);
    if (!result.valid) {
      errorsByStep[stepLabel] = result.message || 'Completa los campos requeridos';
      for (const field of result.missingFields) {
        missingFieldsSet.add(field);
      }
      if (!nextRequiredStep) {
        nextRequiredStep = stepLabel;
      }
    }
  }

  const valid = nextRequiredStep === null;
  const missingFields = [...missingFieldsSet];
  const summaryMessage = valid ? null : errorsByStep[nextRequiredStep];

  return {
    valid,
    missingFields,
    errorsByStep,
    nextRequiredStep,
    summaryMessage,
  };
}
