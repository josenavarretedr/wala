<template>
  <!-- Statistics Summary -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5"
    v-if="stockLog && stockLog.length > 0"
  >
    <!-- Header con toggle -->
    <button
      type="button"
      @click="showResume = !showResume"
      class="w-full flex items-center justify-between gap-3 text-left rounded-lg transition-colors wala-focus"
    >
      <div class="flex items-center gap-3">
        <div
          class="w-9 h-9 bg-wala-system-soft rounded-lg flex items-center justify-center shrink-0"
        >
          <component
            :is="showResume ? EyeClosed : Eye"
            class="w-4 h-4 text-wala-system"
          />
        </div>
        <div>
          <h3 class="font-display text-base font-bold text-wala-ink">
            Resumen de Movimientos
          </h3>
          <p class="text-xs text-wala-ink-muted">
            {{
              showResume ? "Ocultar estadísticas" : "Ver estadísticas totales"
            }}
          </p>
        </div>
      </div>
    </button>

    <!-- Contenido expandible -->
    <div v-if="showResume" class="mt-4 pt-4 border-t border-wala-divider wala-slide">
      <div
        :class="[
          'grid grid-cols-1 divide-y sm:divide-y-0 sm:divide-x divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper',
          trackStock ? 'sm:grid-cols-2' : '',
        ]"
      >
        <!-- Total Ventas -->
        <div class="p-4 tabular-nums">
          <div class="flex items-center gap-2 mb-1.5">
            <GraphDown class="w-4 h-4 text-wala-out shrink-0" />
            <span class="text-xs font-semibold text-wala-out uppercase tracking-wide"
              >Total Ventas</span
            >
          </div>
          <p class="font-display text-xl font-extrabold text-wala-ink mb-0.5">
            {{ totalSales }} {{ productUnit }}
          </p>
          <p
            v-if="totalSalesAmount > 0"
            class="text-xs font-medium text-wala-out"
          >
            S/ {{ totalSalesAmount.toFixed(2) }}
          </p>
        </div>

        <!-- Total Compras -->
        <div v-if="trackStock" class="p-4 tabular-nums">
          <div class="flex items-center gap-2 mb-1.5">
            <GraphUp class="w-4 h-4 text-wala-in shrink-0" />
            <span class="text-xs font-semibold text-wala-in uppercase tracking-wide"
              >Total Compras</span
            >
          </div>
          <p class="font-display text-xl font-extrabold text-wala-ink mb-0.5">
            {{ totalBuys }} {{ productUnit }}
          </p>
          <p
            v-if="totalBuysAmount > 0"
            class="text-xs font-medium text-wala-in"
          >
            S/ {{ totalBuysAmount.toFixed(2) }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { Eye, EyeClosed, GraphDown, GraphUp } from "@iconoir/vue";

// Estado del toggle
const showResume = ref(false);

// Props
const props = defineProps({
  stockLog: {
    type: Array,
    default: () => [],
  },
  productUnit: {
    type: String,
    default: "uni",
  },
  trackStock: {
    type: Boolean,
    default: false,
  },
});

// Computed: Statistics
const totalSales = computed(() => {
  if (!props.stockLog) return 0;
  return props.stockLog
    .filter((log) => log.type === "sell")
    .reduce((sum, log) => sum + (log.quantity || 0), 0);
});

const totalSalesAmount = computed(() => {
  if (!props.stockLog) return 0;
  return props.stockLog
    .filter((log) => log.type === "sell")
    .reduce((sum, log) => {
      if (log.price && log.quantity) {
        return sum + log.price * log.quantity;
      }
      return sum;
    }, 0);
});

const totalBuys = computed(() => {
  if (!props.stockLog) return 0;
  return props.stockLog
    .filter((log) => log.type === "buy")
    .reduce((sum, log) => sum + (log.quantity || 0), 0);
});

const totalBuysAmount = computed(() => {
  if (!props.stockLog) return 0;
  return props.stockLog
    .filter((log) => log.type === "buy")
    .reduce((sum, log) => {
      if (log.cost && log.quantity) {
        return sum + log.cost * log.quantity;
      }
      return sum;
    }, 0);
});

const totalReturns = computed(() => {
  if (!props.stockLog) return 0;
  return props.stockLog
    .filter((log) => log.type === "return")
    .reduce((sum, log) => sum + (log.quantity || 0), 0);
});
</script>
