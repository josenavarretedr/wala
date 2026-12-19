import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICE_TEXT_EXAMPLES,
  formatVoiceDuration,
  formatVoiceMoney,
  formatAccountLabel,
  formatPaymentStatusLabel,
  formatSalesChannelLabel,
  getOperationTypeBadge,
  getReadinessBadge,
  getUnsupportedReasonCopy,
  buildPrimarySaveCtaLabel,
  buildBatchDeficitSummary,
  getVoiceReviewEmptyMessage,
  buildInlinePatchFromFix,
  filterLocalCatalogMatches,
} from './voiceUiHelpers.js';
import {
  evaluateVoiceDraftItem,
  applyInlinePatchAndRehydrate,
} from './voicePreviewHydrator.js';

test('formatting helpers produce consistent Peruvian editorial strings', () => {
  assert.equal(VOICE_TEXT_EXAMPLES.length, 3);
  assert.equal(formatVoiceDuration(0), '00:00');
  assert.equal(formatVoiceDuration(59.9), '00:59');
  assert.equal(formatVoiceDuration(60), '01:00');
  assert.equal(formatVoiceMoney(23.5), 'S/ 23.50');
  assert.equal(formatVoiceMoney('bad'), 'S/ 0.00');
  assert.equal(formatAccountLabel('yape'), 'Yape');
  assert.equal(formatAccountLabel('cash'), 'Efectivo');
  assert.equal(formatPaymentStatusLabel('completed'), 'Pagado');
  assert.equal(formatPaymentStatusLabel('pending'), 'Al crédito');
  assert.equal(formatSalesChannelLabel('DELIVERY'), 'Delivery');
});

test('badges and unsupported copy use WALA design tokens only (no hardcoded colors)', () => {
  for (const type of ['income', 'expense', 'transfer', 'other']) {
    const badge = getOperationTypeBadge(type);
    assert.ok(badge.bgClass.includes('wala-'));
    assert.ok(badge.textClass.includes('wala-'));
  }
  for (const r of ['ready', 'needs_input', 'blocked']) {
    const badge = getReadinessBadge(r);
    assert.ok(badge.bgClass.includes('wala-'));
    assert.ok(badge.textClass.includes('wala-'));
  }
  assert.equal(getReadinessBadge('ready', 'saved').label, 'Guardada');
  assert.equal(getReadinessBadge('ready', 'failed').label, 'Error al guardar');

  const mat = getUnsupportedReasonCopy('materials_purchase_manual_only');
  assert.match(mat.explanation, /empaques|costo promedio/i);
  const other = getUnsupportedReasonCopy('unsupported_operation_type');
  assert.match(other.title, /manual/i);
});

test('CTA label, empty messages, and batch deficit summary', () => {
  assert.equal(buildPrimarySaveCtaLabel({ selectedCount: 1 }), 'Confirmar y guardar');
  assert.equal(buildPrimarySaveCtaLabel({ selectedCount: 3 }), 'Guardar 3 registros');
  assert.equal(buildPrimarySaveCtaLabel({ selectedCount: 2, saving: true }), 'Guardando...');

  assert.match(getVoiceReviewEmptyMessage('inaudible').title, /escucharte/i);
  assert.match(getVoiceReviewEmptyMessage('no_operations').title, /Sin movimientos/i);
  assert.equal(getVoiceReviewEmptyMessage('ok'), null);

  const summary = buildBatchDeficitSummary({
    valid: false,
    deficits: [
      { account: 'cash', required: 120, available: 100, deficit: 20 },
      { account: 'cash', required: 50, available: 0, deficit: 50 },
      { account: 'bank', required: 80, available: 30, deficit: 50 },
    ],
  });
  assert.equal(summary.length, 2);
  assert.equal(summary[0].account, 'cash');
  assert.equal(summary[0].deficit, 50);
  assert.match(summary[0].message, /Efectivo/);
  assert.match(summary[1].message, /Banco/);
});

test('buildInlinePatchFromFix integrates directly with applyInlinePatchAndRehydrate (needs_input -> ready)', () => {
  const productsById = new Map([
    [
      'prod-1',
      {
        uuid: 'prod-1',
        description: 'CEVICHE MERO',
        type: 'PRODUCT',
        unit: 'uni',
        price: 25,
        cost: 10,
        trackStock: false,
      },
    ],
  ]);

  const draft = evaluateVoiceDraftItem(
    {
      type: 'income',
      items: [{ oldOrNewProduct: 'old', selectedProductUuid: 'prod-1', quantity: 1 }],
      salesChannel: 'LOCAL',
      paymentInput: { method: null, paymentType: 'complete' },
    },
    {
      operationIndex: 0,
      ambiguities: [{ code: 'MISSING_PAYMENT_METHOD', field: 'payment.method', message: '¿Cómo pagó?' }],
    },
    { productsById }
  );

  assert.equal(draft.readiness, 'needs_input');
  const payFix = draft.inlineFixes.find((f) => f.type === 'payment_method');
  assert.ok(payFix);

  const patch = buildInlinePatchFromFix(payFix, payFix.options.find((o) => o.value === 'yape'));
  assert.deepEqual(patch, { paymentMethod: 'yape' });

  const updated = applyInlinePatchAndRehydrate(draft, patch, { productsById });
  assert.equal(updated.readiness, 'ready');
  assert.equal(updated.hydratedPayload.account, 'yape');
});

test('filterLocalCatalogMatches searches products and excludes anonymous client when requested', () => {
  const products = new Map([
    ['p1', { uuid: 'p1', description: 'CEVICHE MERO', type: 'PRODUCT', price: 25, unit: 'uni' }],
    ['p2', { uuid: 'p2', description: 'ARROZ CON MARISCOS', type: 'PRODUCT', price: 30, unit: 'uni' }],
  ]);
  const prodHits = filterLocalCatalogMatches(products, 'ceviche', { kind: 'product' });
  assert.equal(prodHits.length, 1);
  assert.equal(prodHits[0].productId, 'p1');

  const clients = new Map([
    ['anonymous-client', { id: 'anonymous-client', name: 'Cliente Anónimo' }],
    ['c1', { id: 'c1', name: 'Rosa Pérez', phone: '999888777', address: 'Av. Larco 123' }],
  ]);
  const cliHits = filterLocalCatalogMatches(clients, 'rosa', { kind: 'client', excludeAnonymous: true });
  assert.equal(cliHits.length, 1);
  assert.equal(cliHits[0].id, 'c1');
  const anonHits = filterLocalCatalogMatches(clients, 'anonimo', { kind: 'client', excludeAnonymous: true });
  assert.equal(anonHits.length, 0);
});
