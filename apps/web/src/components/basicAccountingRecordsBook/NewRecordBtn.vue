<template>
  <div class="w-full">
    <template v-if="!isDisabled">
      <!-- Botón habilitado (único CTA primary activo cuando el día está abierto) -->
      <router-link
        :to="{ name: 'BasicAccountingRecordsBook' }"
        class="w-full min-h-[48px] px-4 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors wala-focus"
      >
        <DatabaseScriptPlus class="w-5 h-5 shrink-0" />
        <span class="tracking-wide">REGISTRAR</span>
      </router-link>
    </template>

    <template v-else>
      <!-- Botón bloqueado sobrio (sin gradiente ni badge rojo) -->
      <button
        type="button"
        @click="handleClick"
        class="w-full min-h-[48px] px-4 rounded-xl bg-wala-muted text-wala-ink-muted font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-not-allowed wala-focus"
      >
        <Lock class="w-4 h-4 shrink-0" />
        <span class="tracking-wide">REGISTRAR</span>
      </button>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { DatabaseScriptPlus, Lock } from "@iconoir/vue";
import { useCashEventStore } from "@/stores/cashEventStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useToast } from "@/composables/useToast";

const { warning } = useToast();

const transactionStore = useTransactionStore();

// Computed para verificar si existe una transacción de tipo "opening"
const hasOpeningTransaction = computed(() => {
  return transactionStore.transactionsInStore.value.some(
    (transaction) => transaction.type === "opening"
  );
});

const hasClosureTransaction = computed(() => {
  return transactionStore.transactionsInStore.value.some(
    (transaction) => transaction.type === "closure"
  );
});

const hasBothTransactions = computed(() => {
  return hasOpeningTransaction.value && hasClosureTransaction.value;
});

// Computed para determinar si el botón está deshabilitado
const isDisabled = computed(() => {
  if (hasBothTransactions.value) {
    return true;
  } else {
    return !hasOpeningTransaction.value;
  }
});

// Manejar clic en el botón deshabilitado
const handleClick = () => {
  if (hasBothTransactions.value) {
    const remainingTime = countdown.value;
    warning(
      `Elimina tu último cierre o espera ${remainingTime} para aperturar de nuevo.`,
      {
        duration: 4000,
      }
    );
  } else {
    warning("Debes aperturar primero.", {
      duration: 3000,
    });
  }
};

// Estado del contador
const countdown = ref("00:00:00");
let countdownInterval = null;

// Función para actualizar el contador hasta medianoche
const updateCountdown = () => {
  const now = new Date();
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);

  const timeDiff = midnight - now;

  if (timeDiff <= 0) {
    countdown.value = "00:00:00";
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    return;
  }

  const hours = Math.floor(timeDiff / (1000 * 60 * 60));
  const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);

  countdown.value = `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
};

// Inicializar el contador
const initializeCountdown = () => {
  updateCountdown();
  if (!countdownInterval) {
    countdownInterval = setInterval(updateCountdown, 1000);
  }
};

// Limpiar el contador
const clearCountdown = () => {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
};

// Lifecycle hooks
onMounted(() => {
  initializeCountdown();
});

onBeforeUnmount(() => {
  clearCountdown();
});

// Limpiar interval cuando el componente se desmonte
defineExpose({
  clearCountdown,
  initializeCountdown,
});
</script>
