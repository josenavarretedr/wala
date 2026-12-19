<template>
  <div v-if="isVoiceVisible" class="shrink-0 flex">
    <button
      type="button"
      :aria-label="buttonAriaLabel"
      :aria-disabled="isLocked ? 'true' : 'false'"
      :title="buttonAriaLabel"
      :class="buttonClasses"
      @click="handleClick"
    >
      <Lock v-if="isLocked" class="w-4 h-4 shrink-0" />
      <Microphone v-else class="w-5 h-5 shrink-0" />
      <span class="hidden sm:inline tracking-wide">Voz</span>

      <span
        v-if="!isLocked && isQuotaLow && quotaRemaining !== null"
        class="absolute -top-2 -right-1.5 whitespace-nowrap font-mono tabular-nums bg-wala-highlight text-wala-ink border border-wala-divider rounded-full text-[10px] font-bold leading-none px-1.5 py-0.5 pointer-events-none"
      >
        <span class="sm:hidden">{{ quotaRemaining }}</span>
        <span class="hidden sm:inline">Quedan {{ quotaRemaining }}</span>
      </span>
    </button>

    <VoiceCaptureModal
      :open="isModalOpen"
      :business-id="activeBusinessId"
      @close="isModalOpen = false"
      @saved="handleVoiceSaved"
      @quota-updated="updateQuotaFromResponse"
      @open-manual-fallback="handleManualFallback"
    />
  </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Microphone, Lock } from "@iconoir/vue";
import VoiceCaptureModal from "@/components/voice/VoiceCaptureModal.vue";
import { useVoiceAccess } from "@/composables/useVoiceAccess.js";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useToast } from "@/composables/useToast";

const route = useRoute();
const router = useRouter();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const transactionStore = useTransactionStore();
const { success, warning } = useToast();

const isModalOpen = ref(false);

const activeBusinessId = computed(() =>
  String(
    route.params.businessId ||
      userStore.currentBusiness?.businessId ||
      businessStore.getBusinessId ||
      ""
  )
);

const {
  isVoiceVisible,
  quotaRemaining,
  quotaLimit,
  isQuotaLow,
  isQuotaExhausted,
  updateQuotaFromResponse,
} = useVoiceAccess(() => activeBusinessId.value, {
  businessStore,
  userStore,
});

const hasOpeningTransaction = computed(() =>
  transactionStore.transactionsInStore.value.some((tx) => tx.type === "opening")
);

const hasClosureTransaction = computed(() =>
  transactionStore.transactionsInStore.value.some((tx) => tx.type === "closure")
);

const hasBothTransactions = computed(
  () => hasOpeningTransaction.value && hasClosureTransaction.value
);

const isLocked = computed(
  () =>
    !hasOpeningTransaction.value ||
    hasBothTransactions.value ||
    isQuotaExhausted.value
);

const buttonClasses = computed(() => {
  const base =
    "min-h-[48px] min-w-[52px] sm:min-w-[92px] px-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-1.5 relative transition-colors wala-focus";
  if (isLocked.value) {
    return `${base} bg-wala-muted text-wala-ink-muted cursor-not-allowed`;
  }
  return `${base} bg-wala-system hover:bg-wala-system-hover text-wala-surface`;
});

const buttonAriaLabel = computed(() => {
  if (hasBothTransactions.value) {
    return "Registro por voz bloqueado: ya cerraste el día";
  }
  if (!hasOpeningTransaction.value) {
    return "Registro por voz bloqueado: debes aperturar primero";
  }
  if (isQuotaExhausted.value) {
    return "Registro por voz bloqueado: límite diario alcanzado";
  }
  if (quotaRemaining.value !== null && quotaLimit.value !== null) {
    return `Registrar por voz (${quotaRemaining.value} de ${quotaLimit.value} restantes hoy)`;
  }
  return "Registrar por voz";
});

const countdown = ref("00:00:00");
let countdownInterval = null;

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

const initializeCountdown = () => {
  updateCountdown();
  if (!countdownInterval) {
    countdownInterval = setInterval(updateCountdown, 1000);
  }
};

const clearCountdown = () => {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
};

const handleClick = () => {
  if (hasBothTransactions.value) {
    warning(
      `Elimina tu último cierre o espera ${countdown.value} para aperturar de nuevo.`,
      { duration: 4000 }
    );
    return;
  }

  if (!hasOpeningTransaction.value) {
    warning("Debes aperturar primero.", { duration: 3000 });
    return;
  }

  if (isQuotaExhausted.value) {
    warning("Alcanzaste tu límite diario de voz. Se reinicia mañana.", {
      duration: 4000,
    });
    return;
  }

  isModalOpen.value = true;
};

const handleVoiceSaved = (report) => {
  const count = Number(report?.succeededCount || 0);
  const message =
    count === 1
      ? "1 registro guardado por voz."
      : count > 1
        ? `${count} registros guardados por voz.`
        : "Registros guardados por voz.";
  success(message, { duration: 3000 });
};

const handleManualFallback = () => {
  router.push({ name: "BasicAccountingRecordsBook" });
};

watch(isVoiceVisible, (visible) => {
  if (!visible && isModalOpen.value) {
    isModalOpen.value = false;
  }
});

onMounted(() => {
  initializeCountdown();
});

onBeforeUnmount(() => {
  clearCountdown();
});

defineExpose({
  clearCountdown,
  initializeCountdown,
});
</script>
