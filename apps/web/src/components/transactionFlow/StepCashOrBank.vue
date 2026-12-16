<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        ¿Cómo se realizó el pago?
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona el método de pago utilizado en esta transacción.
      </p>
      <p
        v-if="isAddStockFlow && totalAmount > 0"
        class="text-base font-semibold text-wala-ink pt-1 tabular-nums"
      >
        Monto a pagar:
        <span class="text-wala-out">S/ {{ totalAmount.toFixed(2) }}</span>
      </p>
    </div>

    <!-- Opciones de cuenta (Semántica unificada: Efectivo wala-in, Yape/Plin wala-system) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-lg mx-auto">
      <!-- Efectivo -->
      <button
        type="button"
        @click="handleSelectedAccount('cash')"
        :disabled="isAddStockFlow && !canPayWithCash"
        :class="[
          'w-full p-5 rounded-xl flex sm:flex-col items-center justify-between sm:justify-center gap-3 text-left sm:text-center transition-colors wala-focus',
          getCurrentAccount() === 'cash'
            ? 'border-2 border-wala-in bg-wala-in-soft/60'
            : isAddStockFlow && !canPayWithCash
              ? 'border border-wala-divider bg-wala-muted text-wala-ink-muted cursor-not-allowed opacity-60'
              : 'border border-wala-divider bg-wala-surface hover:border-wala-in',
        ]"
      >
        <div class="flex sm:flex-col items-center gap-3 sm:gap-2">
          <Coins
            :class="[
              'w-7 h-7 shrink-0',
              isAddStockFlow && !canPayWithCash ? 'text-wala-ink-muted' : 'text-wala-in',
            ]"
          />
          <div>
            <span class="font-display text-base font-bold text-wala-ink block">Efectivo</span>
            <span class="text-xs text-wala-ink-secondary">Caja física</span>
          </div>
        </div>
        <span
          v-if="isAddStockFlow"
          :class="[
            'font-mono text-xs font-semibold tabular-nums',
            canPayWithCash ? 'text-wala-in' : 'text-wala-out',
          ]"
        >
          Disponible: S/ {{ cashBalance.toFixed(2) }}
        </span>
      </button>

      <!-- Yape / Plin -->
      <button
        type="button"
        @click="handleSelectedAccount('bank')"
        :disabled="isAddStockFlow && !canPayWithBank"
        :class="[
          'w-full p-5 rounded-xl flex sm:flex-col items-center justify-between sm:justify-center gap-3 text-left sm:text-center transition-colors wala-focus',
          getCurrentAccount() === 'bank'
            ? 'border-2 border-wala-system bg-wala-system-soft/60'
            : isAddStockFlow && !canPayWithBank
              ? 'border border-wala-divider bg-wala-muted text-wala-ink-muted cursor-not-allowed opacity-60'
              : 'border border-wala-divider bg-wala-surface hover:border-wala-system',
        ]"
      >
        <div class="flex sm:flex-col items-center gap-3 sm:gap-2">
          <SmartphoneDevice
            :class="[
              'w-7 h-7 shrink-0',
              isAddStockFlow && !canPayWithBank ? 'text-wala-ink-muted' : 'text-wala-system',
            ]"
          />
          <div>
            <span class="font-display text-base font-bold text-wala-ink block">Yape / Plin</span>
            <span class="text-xs text-wala-ink-secondary">Billetera digital</span>
          </div>
        </div>
        <span
          v-if="isAddStockFlow"
          :class="[
            'font-mono text-xs font-semibold tabular-nums',
            canPayWithBank ? 'text-wala-system' : 'text-wala-out',
          ]"
        >
          Disponible: S/ {{ bankBalance.toFixed(2) }}
        </span>
      </button>
    </div>

    <!-- Indicador de selección -->
    <div v-if="getCurrentAccount()" class="text-center">
      <div
        class="inline-flex items-center gap-2 px-3.5 py-1.5 bg-wala-quote border border-wala-divider rounded-full text-xs sm:text-sm text-wala-ink-secondary"
      >
        <span
          :class="[
            'w-2 h-2 rounded-full',
            getCurrentAccount() === 'cash' ? 'bg-wala-in' : 'bg-wala-system',
          ]"
        ></span>
        <span>Método seleccionado:</span>
        <span class="font-semibold text-wala-ink">
          {{ getAccountLabel(getCurrentAccount()) }}
        </span>
      </div>
    </div>

    <!-- Advertencia de fondos insuficientes -->
    <div
      v-if="isAddStockFlow && totalAmount > 0 && !hasAnyValidAccount"
      class="max-w-md mx-auto bg-red-50 border border-red-200 rounded-xl p-4"
    >
      <div class="flex items-start gap-3">
        <WarningTriangle class="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
        <div class="flex-1">
          <p class="text-sm font-medium text-red-800">
            ⚠️ Fondos insuficientes
          </p>
          <p class="text-xs text-red-600 mt-1">
            No hay suficiente saldo en ninguna cuenta para cubrir esta compra de
            S/ {{ totalAmount.toFixed(2) }}.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { Coins, SmartphoneDevice, WarningTriangle } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useRemoveStockFlowStore } from "@/stores/Inventory/RemoveStockFlow.js";
import { useAddStockFlowStore } from "@/stores/Inventory/AddStockFlow.js";
import { useDailySummary } from "@/composables/useDailySummary";
import { useRoute } from "vue-router";

const route = useRoute();
const flow = useTransactionFlowStore();
const transactionStore = useTransactionStore();
const removeStockFlow = useRemoveStockFlowStore();
const addStockFlow = useAddStockFlowStore();
const { getTodayDailySummary } = useDailySummary();

// Determinar el tipo de flow actual
const isRemoveStockFlow = route.name === "RemoveStock";
const isAddStockFlow = route.name === "AddStock";

// Estado para el dailySummary
const dailySummary = ref(null);

// Cargar dailySummary al montar (para AddStock)
onMounted(async () => {
  if (isAddStockFlow) {
    dailySummary.value = await getTodayDailySummary();
    console.log("📊 DailySummary cargado para AddStock:", dailySummary.value);
  }
});

// Computed: Calcular balance disponible por cuenta desde dailySummary
const cashBalance = computed(() => {
  if (!isAddStockFlow || !dailySummary.value) return 0;

  // Usar el balance esperado (antes de ajustes de cierre)
  const balance = dailySummary.value?.balances?.expected?.cash || 0;

  console.log("💰 Cash Balance desde dailySummary:", balance);
  return balance;
});

const bankBalance = computed(() => {
  if (!isAddStockFlow || !dailySummary.value) return 0;

  // Usar el balance esperado (antes de ajustes de cierre)
  const balance = dailySummary.value?.balances?.expected?.bank || 0;

  console.log("🏦 Bank Balance desde dailySummary:", balance);
  return balance;
});

// Computed: Obtener el monto total de la compra (para AddStock)
const totalAmount = computed(() => {
  if (!isAddStockFlow) return 0;
  const quantity = Number(addStockFlow.addStockData.quantity) || 0;
  const cost = Number(addStockFlow.addStockData.cost) || 0;
  return quantity * cost;
});

// Computed: Validar si se puede pagar con cada cuenta
const canPayWithCash = computed(() => {
  if (!isAddStockFlow) return true;
  return cashBalance.value >= totalAmount.value;
});

const canPayWithBank = computed(() => {
  if (!isAddStockFlow) return true;
  return bankBalance.value >= totalAmount.value;
});

// Computed: Verificar si hay al menos una cuenta válida
const hasAnyValidAccount = computed(() => {
  if (!isAddStockFlow) return true;
  return canPayWithCash.value || canPayWithBank.value;
});

const handleSelectedAccount = (account) => {
  // Para AddStock, validar fondos antes de continuar
  if (isAddStockFlow) {
    const hasEnoughFunds =
      account === "cash" ? canPayWithCash.value : canPayWithBank.value;

    if (!hasEnoughFunds) {
      console.warn(
        `⚠️ No hay fondos suficientes en ${account} para cubrir S/ ${totalAmount.value.toFixed(
          2
        )}`
      );
      return;
    }
  }

  if (isRemoveStockFlow) {
    // Si estamos en RemoveStock, usar el removeStockFlow
    removeStockFlow.setAccount(account);
    removeStockFlow.nextStep();
  } else if (isAddStockFlow) {
    // Si estamos en AddStock, usar el addStockFlow
    addStockFlow.setAccount(account);
    addStockFlow.nextStep();
  } else {
    // Si estamos en Transaction normal, usar transactionStore
    transactionStore.modifyTransactionToAddAccount(account);
    flow.nextStep();
  }
};

const getAccountLabel = (account) => {
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || account;
};

// Obtener el account actual según el flow
const getCurrentAccount = () => {
  if (isRemoveStockFlow) {
    return removeStockFlow.removeStockData.account;
  } else if (isAddStockFlow) {
    return addStockFlow.addStockData.account;
  }
  return transactionStore.transactionToAdd.value.account;
};
</script>
