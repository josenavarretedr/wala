<template>
  <div class="w-full">
    <button
      type="button"
      @click="handleClick"
      :class="[
        'w-full min-h-[48px] px-4 rounded-xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors wala-focus',
        hasBothTransactions
          ? 'bg-wala-muted text-wala-ink-muted cursor-not-allowed'
          : !hasOpeningToday
            ? 'bg-wala-primary hover:bg-wala-primary-hover text-white cursor-pointer'
            : 'border border-wala-divider bg-wala-surface text-wala-ink hover:bg-wala-muted cursor-pointer',
      ]"
    >
      <component
        :is="currentIcon"
        class="w-5 h-5 shrink-0"
      />
      <span class="tracking-wide truncate">{{
        currentText
      }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAccountsBalanceFlowStore } from "@/stores/AccountsBalanceApp/accountsBalanceFlowStore";
import { Safe, SafeOpen } from "@iconoir/vue";
import { useToast } from "@/composables/useToast";

const router = useRouter();
const transactionStore = useTransactionStore();
const accountsBalanceFlowStore = useAccountsBalanceFlowStore();
const { warning } = useToast();

// Computed para verificar si existe una transacción de tipo "opening"
const hasOpeningToday = computed(() => {
  return transactionStore.transactionsInStore.value.some(
    (transaction) => transaction.type === "opening",
  );
});

const hasClosureToday = computed(() => {
  return transactionStore.transactionsInStore.value.some(
    (transaction) => transaction.type === "closure",
  );
});

const hasBothTransactions = computed(() => {
  return hasOpeningToday.value && hasClosureToday.value;
});

const currentIcon = computed(() => {
  if (hasBothTransactions.value) {
    return Safe;
  } else {
    return hasOpeningToday.value ? Safe : SafeOpen;
  }
});

const currentText = computed(() => {
  if (hasBothTransactions.value) {
    return "APERTURAR";
  } else {
    return hasOpeningToday.value ? "CERRAR" : "APERTURAR";
  }
});

// Manejar clic en el botón
const handleClick = () => {
  if (hasBothTransactions.value) {
    const remainingTime = countdown.value;
    warning(
      `Ya cerraste hoy. Espera ${remainingTime} para aperturar de nuevo.`,
      {
        duration: 4000,
      },
    );
    return;
  }

  // ⚡ OPTIMIZACIÓN: Marcar datos como cargados antes de navegar
  // Esto permite que AccountBalanceAppWrapper use los datos ya disponibles
  console.log("⚡ Marcando datos como cargados antes de navegar...");
  accountsBalanceFlowStore.markDataAsLoaded();

  // Navegar a AccountBalanceApp
  router.push({ name: "AccountBalanceApp" });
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

// Al montar el componente, cargar las transacciones
onMounted(async () => {
  initializeCountdown();
  await transactionStore.getTransactionsToday();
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
