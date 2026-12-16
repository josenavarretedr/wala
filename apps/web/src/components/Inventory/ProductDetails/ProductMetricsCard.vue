<template>
  <!-- Product Metrics Card - Utilidad Editorial -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 space-y-3.5"
  >
    <!-- Header del bloque -->
    <div class="flex items-center gap-2">
      <StatsReport class="w-4 h-4 text-wala-system" />
      <span class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
        >Análisis de Inventario</span
      >
    </div>

    <!-- Grid de Métricas -->
    <div class="space-y-3">
      <!-- Rotación de Inventario -->
      <div
        class="bg-wala-paper rounded-xl p-3.5 border"
        :class="rotationBorderClass"
      >
        <div class="flex items-center gap-2 mb-2">
          <Refresh class="w-4 h-4" :class="rotationIconColor" />
          <span class="text-xs font-semibold text-wala-ink"
            >Rotación de Inventario</span
          >
        </div>

        <!-- Días de rotación o mensaje -->
        <div v-if="rotationInfo.hasEnoughData">
          <p class="font-display text-2xl font-extrabold text-wala-ink tabular-nums mb-1">
            {{ rotationInfo.days }} día(s)
          </p>
          <p class="text-xs text-wala-ink-secondary mb-2.5">
            {{ rotationInfo.message }}
          </p>
          <!-- Badge de estado -->
          <div
            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold"
            :class="rotationStatusBadgeClass"
          >
            <component :is="rotationStatusIconComponent" class="w-3.5 h-3.5" />
            <span>{{ rotationInfo.status }}</span>
          </div>
        </div>
        <div v-else class="text-center py-2">
          <InfoCircle class="w-7 h-7 text-wala-ink-muted mx-auto mb-1.5" />
          <p class="text-sm font-medium text-wala-ink-secondary mb-0.5">
            {{ rotationInfo.status }}
          </p>
          <p class="text-xs text-wala-ink-muted">
            {{ rotationInfo.message }}
          </p>
        </div>
      </div>

      <!-- Valor Total en Stock -->
      <div
        class="bg-wala-in-soft/40 rounded-xl p-3.5 border border-wala-in/25"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 flex-1 min-w-0">
            <Coins class="w-4 h-4 text-wala-in shrink-0" />
            <div class="flex-1 min-w-0">
              <p class="text-xs font-semibold text-wala-in mb-0.5">
                Valor en Stock
              </p>
              <p v-if="stockValue.hasData" class="text-xs text-wala-ink-secondary truncate">
                {{ stockValue.message }}
              </p>
            </div>
          </div>
          <div v-if="stockValue.hasData" class="text-right shrink-0">
            <p class="font-display text-xl font-extrabold text-wala-in tabular-nums">
              S/ {{ stockValue.value.toFixed(2) }}
            </p>
          </div>
          <div v-else class="shrink-0">
            <p class="text-xs font-medium text-wala-ink-muted">
              {{ stockValue.message }}
            </p>
          </div>
        </div>
      </div>

      <!-- Indicadores adicionales con divisor vertical editorial -->
      <div class="grid grid-cols-2 divide-x divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper">
        <!-- Total de movimientos -->
        <div class="p-3">
          <div class="flex items-center gap-1.5 mb-1">
            <RefreshDouble class="w-3.5 h-3.5 text-wala-system" />
            <span class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
              >Movimientos</span
            >
          </div>
          <p class="font-display text-lg font-extrabold text-wala-ink tabular-nums">
            {{ totalMovements }}
          </p>
        </div>

        <!-- Días desde última venta -->
        <div class="p-3">
          <div class="flex items-center gap-1.5 mb-1">
            <Clock class="w-3.5 h-3.5 text-wala-system" />
            <span class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
              >Última venta</span
            >
          </div>
          <p class="font-display text-lg font-extrabold text-wala-ink tabular-nums">
            {{ daysSinceLastSale }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import {
  StatsReport,
  Refresh,
  InfoCircle,
  Coins,
  RefreshDouble,
  Clock,
  Rocket,
  CheckCircle,
  WarningTriangle,
  WarningCircle,
} from "@iconoir/vue";
import { useProductMetricsStore } from "@/stores/Inventory/productMetricsStore";

// Props
const props = defineProps({
  stock: {
    type: Number,
    default: 0,
  },
  cost: {
    type: Number,
    default: null,
  },
  stockLog: {
    type: Array,
    default: () => [],
  },
});

const metricsStore = useProductMetricsStore();

// ==========================================
// COMPUTED: Métricas del producto
// ==========================================
const rotationInfo = computed(() => {
  return metricsStore.getRotationDays(props.stockLog);
});

const stockValue = computed(() => {
  return metricsStore.getStockValue(props.stock, props.cost);
});

const lastUpdate = computed(() => {
  return metricsStore.getLastUpdate(props.stockLog);
});

// ==========================================
// COMPUTED: Indicadores adicionales
// ==========================================
const totalMovements = computed(() => {
  return props.stockLog?.length || 0;
});

const daysSinceLastSale = computed(() => {
  if (!props.stockLog || props.stockLog.length === 0) return "N/A";

  const lastSale = props.stockLog.find((log) => log.type === "sell");
  if (!lastSale) return "N/A";

  const saleDate = getDateFromLog(lastSale);
  const now = new Date();
  const diffInMs = now - saleDate;
  const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

  if (diffInDays === 0) return "Hoy";
  if (diffInDays === 1) return "Ayer";
  return `${diffInDays}d`;
});

// ==========================================
// COMPUTED: Estilos de rotación
// ==========================================
const rotationBorderClass = computed(() => {
  if (!rotationInfo.value.hasEnoughData) return "border-wala-divider";

  const days = rotationInfo.value.days;
  if (days <= 3) return "border-wala-in/30";
  if (days <= 7) return "border-wala-system/30";
  if (days <= 15) return "border-wala-divider";
  return "border-wala-out/30";
});

const rotationIconColor = computed(() => {
  if (!rotationInfo.value.hasEnoughData) return "text-wala-ink-muted";

  const days = rotationInfo.value.days;
  if (days <= 3) return "text-wala-in";
  if (days <= 7) return "text-wala-system";
  if (days <= 15) return "text-wala-primary";
  return "text-wala-out";
});

const rotationStatusBadgeClass = computed(() => {
  if (!rotationInfo.value.hasEnoughData)
    return "bg-wala-muted text-wala-ink-secondary border border-wala-divider";

  const days = rotationInfo.value.days;
  if (days <= 3) return "bg-wala-in-soft text-wala-in border border-wala-in/25";
  if (days <= 7) return "bg-wala-system-soft text-wala-system border border-wala-system/25";
  if (days <= 15)
    return "bg-wala-highlight text-wala-ink border border-wala-divider";
  return "bg-wala-out-soft text-wala-out border border-wala-out/25";
});

const rotationStatusIconComponent = computed(() => {
  if (!rotationInfo.value.hasEnoughData) return InfoCircle;

  const days = rotationInfo.value.days;
  if (days <= 3) return Rocket;
  if (days <= 7) return CheckCircle;
  if (days <= 15) return WarningTriangle;
  return WarningCircle;
});

// ==========================================
// HELPERS
// ==========================================
const getDateFromLog = (log) => {
  if (!log.createdAt) return new Date(0);

  if (log.createdAt.seconds) {
    return new Date(log.createdAt.seconds * 1000);
  } else if (log.createdAt instanceof Date) {
    return log.createdAt;
  } else {
    return new Date(log.createdAt);
  }
};
</script>
