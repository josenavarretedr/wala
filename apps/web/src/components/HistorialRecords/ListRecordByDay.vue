<template>
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-6"
  >
    <!-- Header con toggle -->
    <button
      type="button"
      @click="showRecords = !showRecords"
      class="w-full flex items-center justify-between gap-3 text-left pb-3.5 border-b border-wala-divider rounded-lg transition-colors wala-focus"
    >
      <div class="flex items-center gap-3 min-w-0">
        <span
          class="w-9 h-9 bg-wala-paper border border-wala-divider rounded-lg flex items-center justify-center text-wala-ink shrink-0"
        >
          <component
            :is="!showRecords ? EyeClosed : Eye"
            class="w-4 h-4"
          />
        </span>
        <div class="min-w-0">
          <h3 class="font-display text-base font-bold text-wala-ink">
            Últimos movimientos
          </h3>
          <p class="text-xs text-wala-ink-muted">
            {{
              showRecords
                ? "Libro operativo de hoy · Toca para ocultar"
                : "Mostrar últimos movimientos"
            }}
          </p>
        </div>
      </div>

      <span class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0">
        {{ dataOrdenada.length }} reg.
      </span>
    </button>

    <!-- Contenido expandible (libro abierto divide-y) -->
    <div v-if="showRecords" class="wala-slide">
      <template v-if="isLoading">
        <AppSkeleton variant="rows" :rows="3" />
      </template>

      <template v-else-if="transactionStore.transactionsInStore.value.length">
        <div class="divide-y divide-wala-divider">
          <component
            v-for="(record, index) in dataOrdenada"
            :is="getRecordComponent(record.type)"
            :key="record.uuid || index"
            :record="record"
            :flat="true"
          />
        </div>
      </template>

      <template v-else>
        <div class="py-8 text-center space-y-3">
          <div class="doodle-multiply flex justify-center" aria-hidden="true">
            <svg width="108" height="88" viewBox="0 0 220 180" fill="none">
              <rect width="220" height="180" fill="#FFFFFF" />
              <path
                d="M 48 24 Q 110 20 172 24 L 168 152 Q 110 156 44 152 Z"
                fill="#FFFFFF"
                stroke="#111827"
                stroke-width="6"
                stroke-linejoin="round"
              />
              <path
                d="M 68 58 Q 110 54 150 58"
                stroke="#D6CFC4"
                stroke-width="5"
                stroke-linecap="round"
              />
              <path
                d="M 68 86 Q 110 84 142 86"
                stroke="#D6CFC4"
                stroke-width="5"
                stroke-linecap="round"
              />
              <path
                d="M 68 114 Q 98 112 126 114"
                stroke="#D6CFC4"
                stroke-width="5"
                stroke-linecap="round"
              />
            </svg>
          </div>
          <h4 class="font-display text-base font-bold text-wala-ink">
            No hay movimientos hoy
          </h4>
          <p class="text-xs sm:text-sm text-wala-ink-muted max-w-xs mx-auto">
            Tus ventas, gastos y transferencias aparecerán aquí en orden.
          </p>
        </div>
      </template>

      <div v-if="!isLoading" class="pt-3 border-t border-wala-divider">
        <CardViewAllRecords />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { Eye, EyeClosed } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { calculatePaymentStatus } from "@/utils/paymentCalculator";
import { getTimestampMillis } from "@/utils/dateHelpers";
import CardClosure from "@/components/HistorialRecords/CardClosure.vue";
import CardOpening from "@/components/HistorialRecords/CardOpening.vue";
import CardTransfer from "@/components/HistorialRecords/CardTransfer.vue";
import CardStandard from "@/components/HistorialRecords/CardStandard.vue";
import CardViewAllRecords from "@/components/HistorialRecords/CardViewAllRecords.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

// Props
const props = defineProps({
  dayString: {
    type: String,
    default: null, // Si no se pasa, usa el día de hoy
  },
});

// Estado del toggle
const showRecords = ref(true);
const isLoading = ref(false);

const transactionStore = useTransactionStore();

const dataOrdenada = computed(() => {
  const all = transactionStore.transactionsInStore.value;

  const closure = all.find((tx) => tx.type === "closure");
  const opening = all.find((tx) => tx.type === "opening");

  const middle = all
    .filter(
      (tx) =>
        tx.type !== "closure" &&
        tx.type !== "opening" &&
        tx.category !== "adjustment",
    )
    .map((tx) => {
      // Si es una transacción de ingreso, calcular el estado de pago
      if (tx.type === "income") {
        return {
          ...tx,
          ...calculatePaymentStatus(tx),
        };
      }
      return tx;
    })
    .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));

  const result = [];

  if (closure) result.push(closure);
  result.push(...middle);
  if (opening) result.push(opening);

  const primerosCuatro = result.slice(0, 10);
  return primerosCuatro;
});

/**
 * Mapea el tipo de transacción con el componente a renderizar
 */
function getRecordComponent(type) {
  switch (type) {
    case "closure":
      return CardClosure;
    case "opening":
      return CardOpening;
    case "transfer":
      return CardTransfer;
    default:
      return CardStandard; // income, expense, adjustment, etc.
  }
}

// Cargar transacciones según el día
const loadTransactions = async () => {
  isLoading.value = true;
  try {
    if (props.dayString) {
      // Cargar transacciones de un día específico
      await transactionStore.getTransactionsByDayStore(props.dayString);
    } else {
      // Cargar transacciones del día actual
      await transactionStore.getTransactionsToday();
    }
  } finally {
    isLoading.value = false;
  }
};

// Cargar al montar
loadTransactions();

// Watch para recargar cuando cambie el día
watch(
  () => props.dayString,
  () => {
    loadTransactions();
  },
);
</script>
