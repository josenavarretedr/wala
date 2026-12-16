<template>
  <div class="p-5 flex flex-col justify-between gap-3 min-w-0">
    <!-- Cabecera de celda (sin blur) -->
    <div class="flex items-center gap-2">
      <Page class="w-4 h-4 text-wala-ink-secondary shrink-0" stroke-width="1.8" />
      <span
        class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
      >
        {{ title }}
      </span>
    </div>

    <!-- Valor y comparativo -->
    <div class="space-y-2" :class="contentClasses">
      <div
        v-if="isLoading"
        class="space-y-2"
        role="status"
        aria-label="Cargando tickets"
      >
        <div class="h-8 w-24 max-w-full bg-wala-muted rounded animate-pulse" />
        <div class="h-5 w-28 max-w-full bg-wala-muted rounded animate-pulse" />
      </div>

      <template v-else>
        <div class="flex items-baseline gap-2">
          <p
            class="font-display text-2xl font-bold text-wala-ink tabular-nums leading-tight"
          >
            {{ formattedCount }}
          </p>
          <span class="text-xs text-wala-ink-muted">{{ label }}</span>
        </div>

        <!-- Comparativo con período anterior -->
        <div
          v-if="comparison.percentage !== null"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span
            :class="[
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums',
              comparison.percentage >= 0
                ? 'bg-wala-in-soft text-wala-in'
                : 'bg-wala-out-soft text-wala-out',
            ]"
          >
            <NavArrowUp
              v-if="comparison.percentage > 0"
              class="w-3.5 h-3.5 shrink-0"
              stroke-width="1.8"
            />
            <NavArrowDown
              v-else-if="comparison.percentage < 0"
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
  emptyComparisonText: {
    type: String,
    default: "",
  },
  title: {
    type: String,
    default: "Tickets",
  },
  singularLabel: {
    type: String,
    default: "venta",
  },
  pluralLabel: {
    type: String,
    default: "ventas",
  },
  contentClasses: {
    type: String,
    default: "",
  },
});

const isLoading = ref(true);

const resolvedEmptyComparisonText = computed(
  () =>
    props.emptyComparisonText ||
    (props.periodLabel === "ayer" ? "Sin datos de ayer" : "Sin período previo"),
);

const formattedCount = computed(() =>
  new Intl.NumberFormat("es-PE").format(props.transactions?.length || 0),
);

const label = computed(() =>
  props.transactions?.length === 1 ? props.singularLabel : props.pluralLabel,
);

const comparison = computed(() => {
  if (!props.previousTransactions || props.previousTransactions.length === 0) {
    return { percentage: null, badgeText: "" };
  }

  const currentValue = props.transactions.length;
  const previousValue = props.previousTransactions.length;

  if (previousValue === 0) {
    if (currentValue === 0) {
      return { percentage: 0, badgeText: "0.0%" };
    }
    return { percentage: 100, badgeText: "+100%" };
  }

  const percentage = ((currentValue - previousValue) / previousValue) * 100;
  const absPercentage = Math.abs(percentage).toFixed(1);
  const sign = percentage > 0 ? "+" : percentage < 0 ? "-" : "";

  return {
    percentage,
    badgeText: `${sign}${absPercentage}%`,
  };
});

watch(
  () => props.transactions,
  () => {
    isLoading.value = true;
    setTimeout(() => {
      isLoading.value = false;
    }, 300);
  },
  { immediate: true },
);
</script>
