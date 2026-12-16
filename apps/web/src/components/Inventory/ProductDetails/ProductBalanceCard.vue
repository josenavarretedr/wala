<template>
  <!-- Product Balance Card - Utilidad Editorial -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 space-y-4"
  >
    <!-- Header con Toggle -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <StatsReport class="w-4 h-4 text-wala-system" />
        <span class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
          >Balance de Movimientos</span
        >
      </div>

      <!-- Toggle de Período -->
      <button
        type="button"
        @click="togglePeriod"
        class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-wala-paper hover:bg-wala-muted rounded-lg border border-wala-divider transition-colors text-xs font-medium text-wala-ink wala-focus"
      >
        <Refresh class="w-3.5 h-3.5 text-wala-system" />
        <span>{{ currentPeriodLabel }}</span>
      </button>
    </div>

    <!-- Balance Principal -->
    <div
      class="bg-wala-paper rounded-xl p-4 border border-wala-divider"
    >
      <div class="flex items-center justify-between mb-2.5">
        <div>
          <p class="text-xs text-wala-ink-muted mb-1">Balance de unidades</p>
          <p class="font-display text-3xl font-extrabold tabular-nums" :class="balanceColorClass">
            {{ balanceSign }}{{ Math.abs(balanceData.balance.units) }}
            {{ unitLabel }}
          </p>
        </div>
        <div
          class="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
          :class="balanceIconBgClass"
        >
          <component :is="balanceIconComponent" class="w-6 h-6" :class="balanceColorClass" />
        </div>
      </div>

      <!-- Porcentaje de rotación -->
      <div class="flex items-center gap-2 text-xs text-wala-ink-secondary tabular-nums">
        <GraphUp class="w-3.5 h-3.5 text-wala-system shrink-0" />
        <span>
          Vendido: <strong class="text-wala-ink">{{ balanceData.balance.percentage }}%</strong> del
          stock ingresado
        </span>
      </div>
    </div>

    <!-- Grid con divisor vertical editorial: Salidas vs Entradas -->
    <div class="grid grid-cols-2 divide-x divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper">
      <!-- Total Ventas / Salidas -->
      <div class="p-3.5 space-y-1 tabular-nums">
        <div class="flex items-center gap-1.5 mb-1">
          <ArrowDown class="w-4 h-4 text-wala-out" />
          <span class="text-xs font-semibold text-wala-out uppercase tracking-wide"
            >Salidas</span
          >
        </div>
        <p class="font-display text-xl font-extrabold text-wala-ink">
          {{ balanceData.sales.units }} {{ unitLabel }}
        </p>
        <p class="text-xs text-wala-ink-muted">
          {{ balanceData.sales.count }} venta(s)
        </p>
        <p
          v-if="balanceData.hasCostData && balanceData.sales.total > 0"
          class="text-xs font-semibold text-wala-out mt-1 pt-1 border-t border-wala-divider"
        >
          S/ {{ balanceData.sales.total.toFixed(2) }}
        </p>
      </div>

      <!-- Total Compras / Entradas -->
      <div class="p-3.5 space-y-1 tabular-nums">
        <div class="flex items-center gap-1.5 mb-1">
          <ArrowUp class="w-4 h-4 text-wala-in" />
          <span class="text-xs font-semibold text-wala-in uppercase tracking-wide"
            >Entradas</span
          >
        </div>
        <p class="font-display text-xl font-extrabold text-wala-ink">
          {{ balanceData.purchases.units }} {{ unitLabel }}
        </p>
        <p class="text-xs text-wala-ink-muted">
          {{ balanceData.purchases.count }} compra(s)
        </p>
        <p
          v-if="balanceData.hasCostData && balanceData.purchases.total > 0"
          class="text-xs font-semibold text-wala-in mt-1 pt-1 border-t border-wala-divider"
        >
          S/ {{ balanceData.purchases.total.toFixed(2) }}
        </p>
      </div>
    </div>

    <!-- Mensaje si no hay datos monetarios -->
    <div v-if="!balanceData.hasCostData" class="text-center py-1">
      <p class="text-xs text-wala-ink-muted">
        Los valores monetarios se calcularán cuando se registren costos y precios.
      </p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { StatsReport, Refresh, GraphUp, ArrowDown, ArrowUp, Package, GraphDown, RefreshDouble } from "@iconoir/vue";
import { useProductMetricsStore } from "@/stores/Inventory/productMetricsStore";

// Props
const props = defineProps({
  stockLog: {
    type: Array,
    default: () => [],
  },
  unit: {
    type: String,
    default: "uni",
  },
});

const metricsStore = useProductMetricsStore();

// ==========================================
// STATE: Período seleccionado
// ==========================================
const showHistoricTotal = ref(false);

// ==========================================
// COMPUTED: Balance de unidades
// ==========================================
const balanceData = computed(() => {
  const days = showHistoricTotal.value ? null : 30;
  return metricsStore.getUnitBalance(props.stockLog, days);
});

const currentPeriodLabel = computed(() => {
  return showHistoricTotal.value ? "Total Histórico" : "Últimos 30 días";
});

// ==========================================
// COMPUTED: Colores y iconos del balance
// ==========================================
const balanceSign = computed(() => {
  return balanceData.value.balance.units >= 0 ? "+" : "";
});

const balanceColorClass = computed(() => {
  const balance = balanceData.value.balance.units;
  if (balance > 0) return "text-wala-in";
  if (balance < 0) return "text-wala-out";
  return "text-wala-ink";
});

const balanceIconComponent = computed(() => {
  const balance = balanceData.value.balance.units;
  if (balance > 0) return Package;
  if (balance < 0) return GraphDown;
  return RefreshDouble;
});

const balanceIconBgClass = computed(() => {
  const balance = balanceData.value.balance.units;
  if (balance > 0) return "bg-wala-in-soft";
  if (balance < 0) return "bg-wala-out-soft";
  return "bg-wala-muted";
});

// ==========================================
// COMPUTED: Unit label
// ==========================================
const unitLabel = computed(() => {
  const units = {
    uni: "uni",
    kg: "kg",
    g: "g",
    l: "l",
    ml: "ml",
    m: "m",
    cm: "cm",
    caja: "caja",
    paquete: "paq",
  };
  return units[props.unit] || props.unit;
});

// ==========================================
// METHODS: Toggle período
// ==========================================
const togglePeriod = () => {
  showHistoricTotal.value = !showHistoricTotal.value;
};
</script>
