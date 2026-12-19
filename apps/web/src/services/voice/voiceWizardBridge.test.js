import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WIZARD_STEP_LABEL_MAP,
  getWizardStepsForType,
  resolveWizardStepIndex,
  buildManualWizardStateFromDraft,
  buildManualWizardStateFromUnsupported,
  applyWizardStateToStores,
} from './voiceWizardBridge.js';

test('getWizardStepsForType and resolveWizardStepIndex map Detalles ingreso -> Detalles pedido and respect cooperativa_agricola', () => {
  assert.equal(WIZARD_STEP_LABEL_MAP['Detalles ingreso'], 'Detalles pedido');

  const standardIncomeSteps = getWizardStepsForType('income');
  assert.deepEqual(standardIncomeSteps, [
    'Tipo de transacción',
    'Detalles pedido',
    'Canal de venta',
    'Método de pago',
    'Adjuntar cliente',
    'Preview ingreso',
  ]);
  assert.equal(resolveWizardStepIndex('Detalles ingreso', standardIncomeSteps), 1);

  const coopIncomeSteps = getWizardStepsForType('income', {
    industry: 'cooperativa_agricola',
  });
  assert.deepEqual(coopIncomeSteps, [
    'Tipo de transacción',
    'Detalles pedido',
    'Método de pago',
    'Adjuntar cliente',
    'Preview ingreso',
  ]);
  assert.equal(resolveWizardStepIndex('Preview ingreso', coopIncomeSteps), 4);
});

test('buildManualWizardStateFromDraft routes invalid income to Detalles pedido and valid delivery income to Preview ingreso', () => {
  const invalidDraft = {
    type: 'income',
    rawPayload: {
      type: 'income',
      items: [],
      salesChannel: 'LOCAL',
      paymentInput: { method: 'yape', paymentType: 'complete' },
    },
    hydratedPayload: {
      uuid: 'temp-123',
      type: 'income',
      items: [],
      salesChannel: 'LOCAL',
      deliveryAddress: null,
      account: null,
      paymentInput: { method: 'yape' }, // transient, must be stripped
    },
    validation: {
      valid: false,
      nextRequiredStep: 'Detalles ingreso',
    },
  };

  const invalidState = buildManualWizardStateFromDraft(invalidDraft, {
    businessId: 'biz-peru',
  });
  assert.equal(invalidState.type, 'income');
  assert.equal(invalidState.targetStepLabel, 'Detalles pedido');
  assert.equal(invalidState.targetStepIndex, 1);
  assert.equal(invalidState.transactionPatch.uuid, null);
  assert.equal(invalidState.transactionPatch.account, 'yape');
  assert.equal(invalidState.transactionPatch.deliveryAddress, '');
  assert.equal('paymentInput' in invalidState.transactionPatch, false);
  assert.deepEqual(invalidState.route, {
    name: 'BasicAccountingRecordsBook',
    params: { businessId: 'biz-peru' },
    query: { fromVoice: '1' },
  });

  const validDeliveryDraft = {
    type: 'income',
    hydratedPayload: {
      uuid: 'temp-456',
      type: 'income',
      items: [{ description: 'CEVICHE', quantity: 2, price: 25 }],
      salesChannel: 'DELIVERY',
      deliveryPlatform: 'whatsapp',
      deliveryCost: 6,
      isDeliveryFree: false,
      deliveryAddress: 'Av. Larco 450',
      clientId: 'cli-1',
      clientName: 'Rosa',
      account: 'yape',
    },
    validation: { valid: true, nextRequiredStep: null },
    stockIssues: [],
    unresolvedAmbiguities: [],
  };

  const validState = buildManualWizardStateFromDraft(validDeliveryDraft, {
    businessId: 'biz-peru',
  });
  assert.equal(validState.targetStepLabel, 'Preview ingreso');
  assert.equal(validState.targetStepIndex, 5);
  assert.equal(validState.transactionPatch.salesChannel, 'DELIVERY');
});

test('applyWizardStateToStores calls defineDynamicSteps BEFORE copying salesChannel', () => {
  const callOrder = [];
  const transactionStore = {
    transactionToAdd: { value: {} },
    resetTransactionToAdd() {
      callOrder.push('reset');
      this.transactionToAdd.value = { salesChannel: 'LOCAL', type: null };
    },
  };
  const flowStore = {
    steps: [],
    currentStep: 0,
    defineDynamicSteps(type) {
      callOrder.push(`define:${type}`);
      // Mirrors real transactionFlowStore overwriting salesChannel = 'LOCAL'
      transactionStore.transactionToAdd.value.salesChannel = 'LOCAL';
      this.steps = getWizardStepsForType(type).map((label) => ({ label }));
    },
  };

  const wizardState = buildManualWizardStateFromDraft(
    {
      type: 'income',
      hydratedPayload: {
        type: 'income',
        salesChannel: 'DELIVERY',
        deliveryPlatform: 'whatsapp',
        deliveryAddress: 'Av. Grau 100',
        items: [{ description: 'MENU', quantity: 1, price: 15 }],
      },
      validation: { valid: true, nextRequiredStep: null },
      stockIssues: [],
      unresolvedAmbiguities: [],
    },
    { businessId: 'biz-1' }
  );

  const stepIndex = applyWizardStateToStores(wizardState, {
    transactionStore,
    flowStore,
  });

  assert.deepEqual(callOrder, ['reset', 'define:income']);
  assert.equal(transactionStore.transactionToAdd.value.salesChannel, 'DELIVERY');
  assert.equal(transactionStore.transactionToAdd.value.deliveryPlatform, 'whatsapp');
  assert.equal(stepIndex, 5);
  assert.equal(flowStore.currentStep, 5);
});

test('buildManualWizardStateFromUnsupported prefills materials purchase and falls back for unknown type', () => {
  const suppliersById = new Map([
    ['sup-molino', { id: 'sup-molino', name: 'Molino Perú' }],
  ]);

  const materialsState = buildManualWizardStateFromUnsupported(
    {
      reason: 'materials_purchase_manual_only',
      sourceFragment: 'Compré 5 kilos de harina a Molino Perú por 30 soles en efectivo',
      summary: 'Compra de harina',
      prefillHint: {
        category: 'materials',
        description: 'Harina',
        estimatedAmount: 30,
        account: 'cash',
        supplierRawName: 'Molino Perú',
        matchedSupplierId: 'sup-molino',
        itemsMentioned: ['harina'],
      },
    },
    { businessId: 'biz-peru', suppliersById }
  );

  assert.equal(materialsState.type, 'expense');
  assert.equal(materialsState.targetStepLabel, 'Detalles egreso');
  assert.equal(materialsState.targetStepIndex, 2);
  assert.equal(materialsState.transactionPatch.category, 'materials');
  assert.equal(materialsState.transactionPatch.amount, 30);
  assert.equal(materialsState.transactionPatch.account, 'cash');
  assert.equal(materialsState.transactionPatch.supplierId, 'sup-molino');
  assert.equal(materialsState.transactionPatch.supplierName, 'Molino Perú');
  assert.deepEqual(materialsState.route.query, { fromVoice: '1' });

  const unknownState = buildManualWizardStateFromUnsupported(
    {
      reason: 'unsupported_operation_type',
      sourceFragment: 'Cambiar horario de atención',
      summary: 'Acción no financiera',
      prefillHint: null,
    },
    { businessId: 'biz-peru' }
  );

  assert.equal(unknownState.type, null);
  assert.equal(unknownState.targetStepLabel, 'Tipo de transacción');
  assert.equal(unknownState.targetStepIndex, 0);
  assert.match(unknownState.transactionPatch.notes, /Cambiar horario/);
});
