/**
 * @file voiceUiHelpers.js
 * @description Helpers puros de presentación, copy editorial, búsqueda local y
 * construcción de parches inline para los componentes UI de Fase 4B
 * (`apps/web/src/components/voice/`).
 *
 * REGLA CRÍTICA NODE ESM:
 * CERO imports de Vue, Pinia, vue-router, DOM, Firebase SDK ni alias `@/`.
 */

import { ANONYMOUS_CLIENT_ID } from '../../types/client.js';
import {
  buildProductSearchIndex,
  searchProductsByTokens,
  searchEntitiesByTokens,
} from '../../domain/transactions/index.js';

/**
 * Chips de ejemplo en español peruano para el modo escrito rápido.
 */
export const VOICE_TEXT_EXAMPLES = Object.freeze([
  {
    label: 'Venta rápida',
    text: 'Vendí 2 ceviches por Yape',
  },
  {
    label: 'Gasto de servicio',
    text: 'Pagué 45 soles del recibo de agua con Yape',
  },
  {
    label: 'Transferencia',
    text: 'Deposité 200 soles de caja al banco',
  },
]);

/**
 * Formatea segundos como reloj `MM:SS`.
 * @param {number} seconds
 * @returns {string}
 */
export function formatVoiceDuration(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Formatea un monto en soles peruanos (`S/ 0.00`).
 * @param {number|string} amount
 * @returns {string}
 */
export function formatVoiceMoney(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `S/ ${safe.toFixed(2)}`;
}

/**
 * Etiqueta humana para cuenta/método de pago.
 * @param {string|null|undefined} account
 * @returns {string}
 */
export function formatAccountLabel(account) {
  switch (account) {
    case 'cash':
      return 'Efectivo';
    case 'yape':
      return 'Yape';
    case 'plin':
      return 'Plin';
    case 'bank':
      return 'Banco';
    case 'credit':
      return 'Crédito';
    default:
      return 'Sin definir';
  }
}

/**
 * Etiqueta humana para estado de pago.
 * @param {string|null|undefined} status
 * @returns {string}
 */
export function formatPaymentStatusLabel(status) {
  switch (status) {
    case 'completed':
    case 'paid':
      return 'Pagado';
    case 'partial':
      return 'Pago parcial';
    case 'pending':
      return 'Al crédito';
    default:
      return status ? String(status) : 'Sin definir';
  }
}

/**
 * Etiqueta humana para canal de venta.
 * @param {string|null|undefined} channel
 * @returns {string}
 */
export function formatSalesChannelLabel(channel) {
  switch (channel) {
    case 'LOCAL':
      return 'Local';
    case 'TAKEAWAY':
      return 'Para llevar';
    case 'DELIVERY':
      return 'Delivery';
    default:
      return 'Local';
  }
}

/**
 * Badge editorial (`wala-*`) para tipo de operación.
 * @param {string} type
 * @returns {{ label: string, bgClass: string, textClass: string, borderClass: string }}
 */
export function getOperationTypeBadge(type) {
  if (type === 'income') {
    return {
      label: 'Venta',
      bgClass: 'bg-wala-in-soft',
      textClass: 'text-wala-in',
      borderClass: 'border-wala-in/30',
    };
  }
  if (type === 'expense') {
    return {
      label: 'Gasto',
      bgClass: 'bg-wala-out-soft',
      textClass: 'text-wala-out',
      borderClass: 'border-wala-out/30',
    };
  }
  if (type === 'transfer') {
    return {
      label: 'Transferencia',
      bgClass: 'bg-wala-system-soft',
      textClass: 'text-wala-system',
      borderClass: 'border-wala-system/30',
    };
  }
  return {
    label: 'Operación',
    bgClass: 'bg-wala-muted',
    textClass: 'text-wala-ink-secondary',
    borderClass: 'border-wala-divider',
  };
}

/**
 * Pill editorial del semáforo de autonomía asistida (`wala-*`).
 * @param {string} readiness
 * @param {string} [saveStatus='pending']
 * @returns {{ label: string, bgClass: string, textClass: string, borderClass: string }}
 */
export function getReadinessBadge(readiness, saveStatus = 'pending') {
  if (saveStatus === 'saved') {
    return {
      label: 'Guardada',
      bgClass: 'bg-wala-in-soft',
      textClass: 'text-wala-in',
      borderClass: 'border-wala-in/30',
    };
  }
  if (saveStatus === 'failed') {
    return {
      label: 'Error al guardar',
      bgClass: 'bg-wala-out-soft',
      textClass: 'text-wala-out',
      borderClass: 'border-wala-out/30',
    };
  }
  if (readiness === 'ready') {
    return {
      label: 'Lista',
      bgClass: 'bg-wala-in-soft',
      textClass: 'text-wala-in',
      borderClass: 'border-wala-in/30',
    };
  }
  if (readiness === 'needs_input') {
    return {
      label: 'Falta un dato',
      bgClass: 'bg-wala-highlight',
      textClass: 'text-wala-ink',
      borderClass: 'border-wala-divider',
    };
  }
  return {
    label: 'Bloqueada',
    bgClass: 'bg-wala-out-soft',
    textClass: 'text-wala-out',
    borderClass: 'border-wala-out/30',
  };
}

/**
 * Copy editorial claro para operaciones fuera de v1.
 * @param {string} reason
 * @returns {{ title: string, explanation: string, badge: string }}
 */
export function getUnsupportedReasonCopy(reason) {
  if (reason === 'materials_purchase_manual_only') {
    return {
      badge: 'Flujo guiado',
      title: 'Compra de insumos',
      explanation:
        'Las compras de insumos controlan empaques y costo promedio en el flujo guiado. Ya dejamos los datos prellenados para que solo confirmes.',
    };
  }
  return {
    badge: 'Fuera de voz v1',
    title: 'Operación manual',
    explanation:
      'Esta operación aún no se guarda directamente desde voz. Puedes completarla en el registro manual con los datos detectados.',
  };
}

/**
 * Etiqueta del CTA principal del dock inferior de `VoiceBatchReview`.
 * @param {{ selectedCount?: number, saving?: boolean }} params
 * @returns {string}
 */
export function buildPrimarySaveCtaLabel({ selectedCount = 0, saving = false } = {}) {
  if (saving) return 'Guardando...';
  if (selectedCount > 1) return `Guardar ${selectedCount} registros`;
  return 'Confirmar y guardar';
}

/**
 * Agrupa déficits de saldo acumulado del lote por cuenta (`cash` / `bank`).
 * @param {Object|null} batchBalanceValidation
 * @returns {Array<{ account: string, accountLabel: string, deficit: number, maxRequired: number, minAvailable: number, message: string }>}
 */
export function buildBatchDeficitSummary(batchBalanceValidation) {
  if (
    !batchBalanceValidation ||
    batchBalanceValidation.valid !== false ||
    !Array.isArray(batchBalanceValidation.deficits)
  ) {
    return [];
  }

  const byAccount = new Map();
  for (const d of batchBalanceValidation.deficits) {
    const account = d.account === 'bank' ? 'bank' : 'cash';
    const existing = byAccount.get(account);
    if (!existing) {
      byAccount.set(account, {
        account,
        deficit: Number(d.deficit || 0),
        maxRequired: Number(d.required || 0),
        minAvailable: Number(d.available || 0),
      });
    } else {
      existing.deficit = Math.max(existing.deficit, Number(d.deficit || 0));
      existing.maxRequired = Math.max(existing.maxRequired, Number(d.required || 0));
      existing.minAvailable = Math.min(existing.minAvailable, Number(d.available || 0));
    }
  }

  return [...byAccount.values()].map((entry) => {
    const accountLabel = formatAccountLabel(entry.account);
    return {
      ...entry,
      accountLabel,
      message: `${accountLabel}: faltan ${formatVoiceMoney(entry.deficit)} (disponible ${formatVoiceMoney(entry.minAvailable)}). Desmarca o cambia la cuenta de una operación.`,
    };
  });
}

/**
 * Mensaje editorial para respuestas `200 OK` sin operaciones utilizables.
 * @param {string|null} voiceStatus
 * @returns {{ title: string, message: string } | null}
 */
export function getVoiceReviewEmptyMessage(voiceStatus) {
  if (voiceStatus === 'inaudible') {
    return {
      title: 'No pudimos escucharte bien',
      message:
        'Acércate al micrófono e intenta grabar de nuevo, o escríbelo para registrarlo más rápido.',
    };
  }
  if (voiceStatus === 'no_operations') {
    return {
      title: 'Sin movimientos detectados',
      message:
        'Escuchamos tu mensaje, pero no detectamos ninguna venta, gasto ni transferencia.',
    };
  }
  return null;
}

/**
 * Traduce una interacción sobre un control `inlineFix` al `patch` exacto esperado
 * por `applyInlinePatchAndRehydrate()`.
 *
 * @param {Object} fix
 * @param {any} value
 * @returns {Object|null}
 */
export function buildInlinePatchFromFix(fix, value) {
  if (!fix || typeof fix !== 'object') return null;

  switch (fix.type) {
    case 'payment_method': {
      if (!value) return null;
      const method = typeof value === 'string' ? value : value.value;
      const paymentType = typeof value === 'object' ? value.paymentType : undefined;
      return {
        paymentMethod: method,
        ...(paymentType ? { paymentType } : {}),
      };
    }

    case 'item_price':
    case 'margin_adjust': {
      const price = Number(value);
      if (!Number.isFinite(price) || price < 0) return null;
      return {
        itemPrice: {
          itemIndex: fix.itemIndex ?? 0,
          price,
        },
      };
    }

    case 'amount': {
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount < 0) return null;
      return { amount };
    }

    case 'product_match': {
      if (!value || typeof value !== 'object') return null;
      return {
        productMatch: {
          itemIndex: fix.itemIndex ?? 0,
          ...value,
        },
      };
    }

    case 'variant': {
      if (!value || typeof value !== 'object') return null;
      return {
        variant: {
          itemIndex: fix.itemIndex ?? 0,
          variantId: value.variantId ?? value.id ?? null,
          variantLabel: value.variantLabel ?? value.label ?? null,
          variantSku: value.variantSku ?? value.sku ?? null,
          variantStock: value.variantStock ?? value.stock ?? null,
        },
      };
    }

    case 'client': {
      if (!value || typeof value !== 'object') return null;
      return { client: value };
    }

    case 'delivery_address':
      return { deliveryAddress: String(value ?? '').trim() };

    case 'sales_channel': {
      if (!value || typeof value !== 'object') return null;
      const patch = {};
      if (value.salesChannel !== undefined) patch.salesChannel = value.salesChannel;
      if (value.deliveryPlatform !== undefined) patch.deliveryPlatform = value.deliveryPlatform;
      if (value.deliveryCost !== undefined) patch.deliveryCost = value.deliveryCost;
      if (value.isDeliveryFree !== undefined) patch.isDeliveryFree = value.isDeliveryFree;
      return patch;
    }

    case 'supplier': {
      if (!value || typeof value !== 'object') return null;
      return { supplier: value };
    }

    case 'paylabor':
      return { paylabor: typeof value === 'object' ? value?.value : value };

    case 'overhead_usage': {
      if (!value) return null;
      if (typeof value === 'string') {
        return { overheadUsage: value };
      }
      const patch = {
        overheadUsage: value.value ?? value.overheadUsage,
      };
      if (value.producePercentage !== undefined) {
        patch.producePercentage = Number(value.producePercentage);
      } else if (value.defaultProducePercentage !== undefined) {
        patch.producePercentage = Number(value.defaultProducePercentage);
      }
      return patch;
    }

    case 'transfer_direction': {
      if (!value || typeof value !== 'object') return null;
      return {
        fromAccount: value.fromAccount,
        toAccount: value.toAccount,
      };
    }

    case 'stock_confirm':
      return {
        stockConfirm: {
          itemIndex: fix.itemIndex ?? 0,
          proceedAnyway: Boolean(value),
        },
      };

    case 'low_confidence':
      return { confidenceReviewed: Boolean(value ?? true) };

    default:
      return null;
  }
}

function normalizeCollectionArray(collection) {
  if (!collection) return [];
  if (collection instanceof Map) {
    return [...collection.entries()].map(([key, val]) => ({
      ...val,
      id: val?.id || val?.uuid || key,
      uuid: val?.uuid || val?.id || key,
    }));
  }
  if (Array.isArray(collection)) {
    return collection.map((val) => ({
      ...val,
      id: val?.id || val?.uuid,
      uuid: val?.uuid || val?.id,
    }));
  }
  if (typeof collection === 'object') {
    return Object.entries(collection).map(([key, val]) => ({
      ...val,
      id: val?.id || val?.uuid || key,
      uuid: val?.uuid || val?.id || key,
    }));
  }
  return [];
}

/**
 * Busca coincidencias locales en catálogo usando los buscadores puros de Fase 0
 * para los selectores rápidos inline de producto/cliente/proveedor.
 *
 * @param {Map|Array|Object} collection
 * @param {string} query
 * @param {{ kind: 'product'|'client'|'supplier', excludeAnonymous?: boolean, limit?: number }} options
 * @returns {Array<Object>}
 */
export function filterLocalCatalogMatches(
  collection,
  query,
  { kind = 'product', excludeAnonymous = false, limit = 5 } = {}
) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  const items = normalizeCollectionArray(collection);
  if (items.length === 0 || !cleanQuery) {
    return [];
  }

  if (kind === 'product') {
    const index = buildProductSearchIndex(items, { mode: 'transaction' });
    const matches = searchProductsByTokens(index, cleanQuery, {
      limit,
      includeNewFallback: false,
    });
    return matches.map((entry) => ({
      productId: entry.productId,
      description: entry.productDescription,
      price: entry.productPrice ?? 0,
      unit: entry.productUnit || 'uni',
      type: entry.type || 'MERCH',
      stock: entry.productStock ?? 0,
      trackStock: Boolean(entry.trackStock),
      hasVariants: Boolean(entry.hasVariants),
      variantId: entry.variantId || null,
      variantLabel: entry.variantLabel || null,
      variantSku: entry.variantSku || null,
      variantStock: entry.variantStock ?? null,
    }));
  }

  const pool =
    kind === 'client' && excludeAnonymous
      ? items.filter((c) => (c.id || c.uuid) !== ANONYMOUS_CLIENT_ID)
      : items;
  const fields =
    kind === 'client' ? ['name', 'phone', 'rucOrDni'] : ['name', 'phone', 'rucOrDni'];
  const matches = searchEntitiesByTokens(pool, cleanQuery, fields);
  return matches.slice(0, limit).map((entity) => ({
    id: entity.id || entity.uuid,
    name: entity.name || '',
    phone: entity.phone || null,
    rucOrDni: entity.rucOrDni || null,
    ...(kind === 'client' ? { address: entity.address || null } : {}),
  }));
}
