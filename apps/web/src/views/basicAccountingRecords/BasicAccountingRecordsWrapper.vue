<script setup>
import { computed, onMounted } from "vue";
import { useRoute } from "vue-router";

import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import {
  getProgressIndicatorProps,
  FLOW_TYPES,
} from "@/composables/useProgressIndicator";
import NavigationBtnBARB from "../../components/basicAccountingRecordsBook/NavigationBtnBARB.vue";
import CloseBtn from "@/components/ui/CloseBtn.vue";
import ProgressIndicator from "@/components/ui/ProgressIndicator.vue";

const route = useRoute();
const flow = useTransactionFlowStore();
const transactionStore = useTransactionStore();

onMounted(() => {
  if (route.query.fromVoice === "1") {
    const maxStep = Math.max(0, (flow.steps?.length || 1) - 1);
    if (flow.currentStep < 0 || flow.currentStep > maxStep) {
      flow.currentStep = Math.min(Math.max(flow.currentStep, 0), maxStep);
    }
    return;
  }

  const qType = route.query.type;
  const qCategory = route.query.category;
  const qPreset = route.query.preset;
  if (qType === "expense" || qType === "income" || qType === "transfer") {
    transactionStore.resetTransactionToAdd();
    transactionStore.modifyTransactionToAddType(qType);
    flow.defineDynamicSteps(qType);
    if (qType === "expense") {
      if (qPreset === "owner_salary" || qPreset === "family_salary") {
        transactionStore.setExpenseCategory("labor");
        transactionStore.setExpenseSubcategory(String(qPreset));
        transactionStore.transactionToAdd.value.expensePreset = String(qPreset);
        transactionStore.transactionToAdd.value.statementLine = null;
        flow.currentStep = 2;
      } else if (qPreset === "owner_draw" || qCategory === "owner_draw") {
        transactionStore.setExpenseCategory("owner_draw");
        transactionStore.setExpenseSubcategory("personal_withdrawal");
        transactionStore.transactionToAdd.value.expensePreset = "owner_draw";
        transactionStore.transactionToAdd.value.statementLine = "owner_draw";
        flow.currentStep = 2;
      } else if (qCategory) {
        transactionStore.setExpenseCategory(String(qCategory));
        flow.currentStep = 2; // Ir directo a Detalles egreso
      } else {
        flow.currentStep = 1;
      }
    } else {
      flow.currentStep = 1;
    }
  }
});

const CurrentStepComponent = computed(() => flow.currentStepConfig.component);

// Props para el ProgressIndicator usando el composable
const progressProps = computed(() =>
  getProgressIndicatorProps(flow, FLOW_TYPES.TRANSACTION)
);

// Configuración para el CloseBtn
const closeBtnConfig = {
  flowStore: flow,
  additionalStores: {
    transactionStore,
  },
  flowType: FLOW_TYPES.TRANSACTION,
};
</script>

<template>
  <div
    id="basicAccountingRecordsWrapper"
    class="max-w-2xl mx-auto sm:bg-wala-surface sm:border sm:border-wala-divider sm:rounded-xl sm:p-7 space-y-6 mb-24"
  >
    <!-- HEADER -->
    <div class="flex items-center justify-between pb-3 border-b border-wala-divider">
      <ProgressIndicator v-bind="progressProps" />

      <CloseBtn v-bind="closeBtnConfig" />
    </div>

    <!-- Paso actual -->
    <component :is="CurrentStepComponent" />

    <!-- Dock inferior limpio sobre bg-wala-paper -->
    <div
      class="fixed bottom-0 left-0 right-0 z-40 bg-wala-paper/95 backdrop-blur-sm border-t border-wala-divider px-4 py-3"
    >
      <NavigationBtnBARB />
    </div>
  </div>
</template>
