<template>
  <div class="p-5 flex flex-col justify-between gap-3 min-w-0">
    <!-- Cabecera de celda (sin blur) -->
    <div class="flex items-center gap-2">
      <Page
        class="w-4 h-4 text-wala-ink-secondary shrink-0"
        stroke-width="1.8"
      />
      <span
        class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
      >
        {{ title }}
      </span>
    </div>

    <!-- Valor secundario + comparación -->
    <div class="space-y-2" :class="contentClasses">
      <div
        v-if="isLoading"
        class="space-y-2"
        role="status"
        aria-label="Cargando registros de gastos"
      >
        <div class="h-8 w-24 bg-wala-muted rounded animate-pulse"></div>
        <div class="h-4 w-24 bg-wala-muted rounded animate-pulse"></div>
      </div>

      <template v-else>
        <p
          class="font-display text-2xl font-bold text-wala-ink tabular-nums leading-tight"
        >
          {{ formattedCount }} {{ label }}
        </p>

        <!-- Comparativo (para gastos: <= 0 favorable wala-in, > 0 desfavorable wala-out) -->
        <div
          v-if="comparison.hasPrevious"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span
            :class="[
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums',
              comparison.isFavorable
                ? 'bg-wala-in-soft text-wala-in'
                : 'bg-wala-out-soft text-wala-out',
            ]"
          >
            <NavArrowDown
              v-if="comparison.percentage < 0"
              class="w-3.5 h-3.5 shrink-0"
              stroke-width="1.8"
            />
            <NavArrowUp
              v-else-if="comparison.percentage > 0"
              class="w-3.5 h-3.5 shrink-0"
              stroke-width="1.8"
            />
            <span>{{ comparison.badgeText }}</span>
          </span>
          <span class="text-xs text-wala-ink-muted">
            vs {{ periodLabel }}
          </span>
        </div>

        <p v-else class="text-xs font-normal text-wala-ink-muted">
          {{ resolvedEmptyComparisonText }}
        </p>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { Page, NavArrowUp, NavArrowDown } from "@iconoir/vue";

const props = defineProps({
  transactions: {
    type: Array,
    required: true,
  },
  previousTransactions: {
    type: Array,
    default: () => [],
  },
  periodLabel: {
    type: String,
    default: "período anterior",
  },
  title: {
    type: String,
    default: "Registros",
  },
  singularLabel: {
    type: String,
    default: "gasto",
  },
  pluralLabel: {
    type: String,
    default: "gastos",
  },
  emptyComparisonText: {
    type: String,
    default: "",
  },
  contentClasses: {
    type: String,
    default: "",
  },
});

const resolvedEmptyComparisonText = computed(
  () =>
    props.emptyComparisonText ||
    (props.periodLabel === "ayer" ? "Sin datos de ayer" : "Sin período previo"),
);

const isLoading = ref(true);

const formattedCount = computed(() =>
  new Intl.NumberFormat("es-PE").format(props.transactions?.length || 0),
);

const label = computed(() =>
  props.transactions?.length === 1 ? props.singularLabel : props.pluralLabel,
);

// Comparación con período anterior (para gastos: <= 0 favorable, > 0 desfavorable)
const comparison = computed(() => {
  if (!props.previousTransactions || props.previousTransactions.length === 0) {
    return { hasPrevious: false };
  }

  const currentValue = props.transactions.length;
  const previousValue = props.previousTransactions.length;

  if (previousValue === 0) {
    if (currentValue === 0) {
      return {
        hasPrevious: true,
        percentage: 0,
        isFavorable: true,
        badgeText: "0.0%",
      };
    }
    return {
      hasPrevious: true,
      percentage: 100,
      isFavorable: false,
      badgeText: "Nuevo período",
    };
  }

  const percentage = ((currentValue - previousValue) / previousValue) * 100;
  const absPercentage = Math.abs(percentage).toFixed(1);
  const sign = percentage > 0 ? "+" : percentage < 0 ? "-" : "";

  return {
    hasPrevious: true,
    percentage,
    isFavorable: percentage <= 0,
    badgeText: `${sign}${absPercentage}%`,
  };
});

watch(
  () => props.transactions,
  () => {
    isLoading.value = true;
    setTimeout(() => {
      isLoading.value = false;
    }, 220);
  },
  { immediate: true },
);
</script>
