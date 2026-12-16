<template>
  <div class="space-y-6 wala-slide">
    <!-- Título editorial con doodle -->
    <div class="text-center space-y-2">
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="72" height="62" viewBox="0 0 220 190" fill="none">
          <rect width="220" height="190" fill="#FFFFFF" />
          <path
            d="M 42 74 L 166 74 M 142 52 L 168 74 L 142 96"
            stroke="#2F6F73"
            stroke-width="7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            d="M 178 122 L 54 122 M 78 100 L 52 122 L 78 144"
            stroke="#059669"
            stroke-width="7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Resumen de la Transferencia
      </h1>
      <p class="font-mono text-xs text-wala-ink-muted">
        {{ formatDate(new Date()) }}
      </p>
    </div>

    <!-- Preview de la transferencia -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- Total destacado -->
      <div
        v-if="isTransferValid"
        class="p-5 sm:p-6 text-center space-y-1.5"
      >
        <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system">
          Transferencia entre cuentas
        </span>
        <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-ink tabular-nums">
          S/ {{ formatAmount(transactionStore.transactionToAdd.value.amount) }}
        </div>
        <div class="text-xs text-wala-ink-muted">Monto a transferir</div>
      </div>

      <!-- Información de tipo y cuentas -->
      <div v-if="isTransferValid" class="divide-y divide-wala-divider">
        <div class="flex items-center justify-between px-4 sm:px-5 py-3.5 text-sm">
          <span class="text-wala-ink-secondary">Cuenta origen</span>
          <span class="inline-flex items-center gap-2 font-semibold text-wala-ink">
            <component
              :is="getFromAccountIcon"
              :class="[
                'w-4 h-4',
                transactionStore.transactionToAdd.value.fromAccount === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            {{ getFromAccountLabel }}
          </span>
        </div>

        <div class="flex items-center justify-between px-4 sm:px-5 py-3.5 text-sm">
          <span class="text-wala-ink-secondary">Operación</span>
          <span class="inline-flex items-center gap-2 font-semibold text-wala-system">
            <Repeat class="w-4 h-4" />
            Transferencia
          </span>
        </div>

        <div class="flex items-center justify-between px-4 sm:px-5 py-3.5 text-sm">
          <span class="text-wala-ink-secondary">Cuenta destino</span>
          <span class="inline-flex items-center gap-2 font-semibold text-wala-ink">
            <component
              :is="getToAccountIcon"
              :class="[
                'w-4 h-4',
                transactionStore.transactionToAdd.value.toAccount === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            {{ getToAccountLabel }}
          </span>
        </div>
      </div>

      <!-- Estado de error si faltan datos -->
      <div v-if="!isTransferValid" class="p-6 text-center">
        <div class="text-wala-out mb-3">
          <ShieldAlert class="w-10 h-10 mx-auto" />
        </div>
        <h3 class="font-display text-lg font-bold text-wala-ink mb-1">
          Información Incompleta
        </h3>
        <p class="text-sm text-wala-ink-secondary mb-3">
          Faltan algunos datos para completar la transferencia
        </p>
        <div class="text-xs text-wala-ink-muted">
          Vuelve al paso anterior para completar la configuración
        </div>
      </div>
    </div>

    <!-- Nota importante -->
    <div
      v-if="isTransferValid"
      class="bg-wala-quote border border-wala-divider rounded-xl p-4"
    >
      <div class="flex items-start gap-3">
        <InfoCircle class="w-5 h-5 text-wala-system shrink-0 mt-0.5" />
        <div>
          <h4 class="font-medium text-amber-800 mb-1">
            Información Importante
          </h4>
          <p class="text-sm text-amber-700">
            Esta transferencia moverá dinero de
            {{ getFromAccountLabel.toLowerCase() }} hacia
            {{ getToAccountLabel.toLowerCase() }}. Verifica que los datos sean
            correctos antes de confirmar.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import {
  Repeat,
  ArrowRight,
  Coins,
  SmartphoneDevice,
  Wallet,
  Clock,
  ShieldAlert,
  InfoCircle,
} from "@iconoir/vue";

const transactionStore = useTransactionStore();

// Computed properties para validar datos
const isTransferValid = computed(() => {
  const transfer = transactionStore.transactionToAdd.value;
  return (
    transfer.fromAccount &&
    transfer.toAccount &&
    transfer.amount &&
    transfer.amount > 0 &&
    transfer.fromAccount !== transfer.toAccount
  );
});

// Computed properties para iconos y etiquetas
const getFromAccountIcon = computed(() => {
  return transactionStore.transactionToAdd.value.fromAccount === "cash"
    ? Coins
    : SmartphoneDevice;
});

const getToAccountIcon = computed(() => {
  return transactionStore.transactionToAdd.value.toAccount === "cash"
    ? Coins
    : SmartphoneDevice;
});

const getFromAccountLabel = computed(() => {
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[transactionStore.transactionToAdd.value.fromAccount] || "";
});

const getToAccountLabel = computed(() => {
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[transactionStore.transactionToAdd.value.toAccount] || "";
});

// Funciones de formato
const formatAmount = (value) => {
  if (!value) return "0.00";
  return parseFloat(value).toFixed(2);
};

const formatDate = (date) => {
  return date.toLocaleDateString("es-PE", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatTime = (date) => {
  return date.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  });
};
</script>
