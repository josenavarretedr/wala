<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        ¿Qué tipo de movimiento deseas registrar?
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona el tipo de transacción según tu operación.
      </p>
    </div>

    <!-- Opciones de transacción (íconos directos sin cajitas internas) -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
      <!-- Pedido / Venta -->
      <button
        type="button"
        @click="handleSelectedType('income')"
        :class="[
          'w-full p-4 sm:p-5 rounded-xl flex sm:flex-col items-center gap-3.5 text-left sm:text-center transition-colors wala-focus',
          transactionStore.transactionToAdd.value.type === 'income'
            ? 'border-2 border-wala-in bg-wala-in-soft/60'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-in',
        ]"
      >
        <GraphUp class="w-7 h-7 text-wala-in shrink-0" />
        <div class="flex-1 sm:flex-initial">
          <span class="font-display text-base font-bold text-wala-ink block">
            Pedido
          </span>
          <span class="text-xs text-wala-ink-secondary">
            Registrar un pedido
          </span>
        </div>
      </button>

      <!-- Gastos -->
      <button
        type="button"
        @click="handleSelectedType('expense')"
        :class="[
          'w-full p-4 sm:p-5 rounded-xl flex sm:flex-col items-center gap-3.5 text-left sm:text-center transition-colors wala-focus',
          transactionStore.transactionToAdd.value.type === 'expense'
            ? 'border-2 border-wala-out bg-wala-out-soft/60'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-out',
        ]"
      >
        <DatabaseExport class="w-7 h-7 text-wala-out shrink-0" />
        <div class="flex-1 sm:flex-initial">
          <span class="font-display text-base font-bold text-wala-ink block">
            Gastos
          </span>
          <span class="text-xs text-wala-ink-secondary">
            Dinero que sale
          </span>
        </div>
      </button>

      <!-- Transferencia -->
      <button
        type="button"
        @click="handleSelectedType('transfer')"
        :class="[
          'w-full p-4 sm:p-5 rounded-xl flex sm:flex-col items-center gap-3.5 text-left sm:text-center transition-colors wala-focus',
          transactionStore.transactionToAdd.value.type === 'transfer'
            ? 'border-2 border-wala-system bg-wala-system-soft/60'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-system',
        ]"
      >
        <CoinsSwap class="w-7 h-7 text-wala-system shrink-0" />
        <div class="flex-1 sm:flex-initial">
          <span class="font-display text-base font-bold text-wala-ink block">
            Transferencia
          </span>
          <span class="text-xs text-wala-ink-secondary">
            Entre cuentas
          </span>
        </div>
      </button>
    </div>

    <!-- Indicador de selección -->
    <div
      v-if="transactionStore.transactionToAdd.value.type"
      class="text-center"
    >
      <div
        class="inline-flex items-center gap-2 px-3.5 py-1.5 bg-wala-quote border border-wala-divider rounded-full text-xs sm:text-sm text-wala-ink-secondary"
      >
        <span
          :class="[
            'w-2 h-2 rounded-full',
            transactionStore.transactionToAdd.value.type === 'income'
              ? 'bg-wala-in'
              : transactionStore.transactionToAdd.value.type === 'expense'
                ? 'bg-wala-out'
                : 'bg-wala-system',
          ]"
        ></span>
        <span>Tipo seleccionado:</span>
        <span class="font-semibold text-wala-ink">
          {{ getTypeLabel(transactionStore.transactionToAdd.value.type) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from "vue";
import { GraphUp, DatabaseExport, CoinsSwap } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useToast } from "@/composables/useToast";
import { useSubscription } from "@/composables/useSubscription";
import { useRoute } from "vue-router";

const route = useRoute();
const flow = useTransactionFlowStore();
const transactionStore = useTransactionStore();
const { isPremium } = useSubscription();
const { premium } = useToast();

const handleSelectedType = (type) => {
  transactionStore.modifyTransactionToAddType(type);
  flow.defineDynamicSteps(type);
  flow.nextStep();
};

const getTypeLabel = (type) => {
  const labels = {
    income: "Pedido",
    expense: "Gasto",
    transfer: "Transferencia",
  };
  return labels[type] || type;
};
</script>

<style scoped>
/* Puedes agregar estilos adicionales aquí si es necesario */
</style>
