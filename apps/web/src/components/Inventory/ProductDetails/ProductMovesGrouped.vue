<template>
  <!-- Product Moves Grouped - Timeline Agrupado Editorial -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5"
    v-if="stockLog && stockLog.length > 0"
  >
    <!-- Header -->
    <div class="flex items-center justify-between mb-4 pb-3 border-b border-wala-divider">
      <div class="flex items-center gap-2">
        <Clock class="w-4 h-4 text-wala-system" />
        <h3 class="font-display text-sm font-bold text-wala-ink">
          Historial de Movimientos
        </h3>
      </div>
      <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
        {{ sortedStockLogs.length }} movimientos
      </span>
    </div>

    <!-- Timeline Agrupado -->
    <div class="space-y-6">
      <div
        v-for="(group, groupKey) in groupedLogs"
        :key="groupKey"
        class="relative"
      >
        <!-- Etiqueta del grupo (Hoy, Ayer, etc.) -->
        <div class="sticky top-0 z-10 mb-3">
          <div
            class="inline-flex items-center gap-2 px-3 py-1 bg-wala-quote rounded-full border border-wala-divider"
          >
            <Calendar class="w-3.5 h-3.5 text-wala-system" />
            <span class="text-xs font-semibold text-wala-ink">
              {{ groupKey }}
            </span>
            <span class="text-xs text-wala-ink-muted tabular-nums">
              ({{ group.length }} mov.)
            </span>
          </div>
        </div>

        <!-- Movimientos del grupo con línea de timeline -->
        <div class="relative pl-6 space-y-3">
          <!-- Línea vertical del timeline -->
          <div
            class="absolute left-2 top-0 bottom-0 w-px bg-wala-divider"
          ></div>

          <!-- Card de cada movimiento -->
          <div
            v-for="(log, index) in group"
            :key="log.logId || index"
            class="relative"
          >
            <!-- Punto del timeline -->
            <div
              class="absolute -left-[1.125rem] top-3 w-3 h-3 rounded-full border-2 border-wala-surface"
              :class="getTimelineDotClass(log.type)"
            ></div>

            <!-- Fila del movimiento -->
            <div
              class="bg-wala-paper rounded-xl border p-3 transition-colors"
              :class="getMovementBorderClass(log.type)"
            >
              <!-- Header del movimiento -->
              <div class="flex items-start justify-between gap-2 mb-2">
                <!-- Tipo y cantidad -->
                <div class="flex items-center gap-2 flex-1 min-w-0">
                  <!-- Badge de tipo -->
                  <div
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold shrink-0"
                    :class="getMovementBadgeClass(log.type)"
                  >
                    <component
                      :is="getMovementIcon(log.type)"
                      class="w-3 h-3"
                    />
                    <span class="hidden sm:inline">{{
                      getMovementTypeLabel(log.type)
                    }}</span>
                  </div>

                  <!-- Cantidad -->
                  <span
                    class="font-display text-base font-extrabold tabular-nums"
                    :class="getQuantityColorClass(log.type)"
                  >
                    {{ getQuantityPrefix(log.type) }}{{ log.quantity || 0 }}
                    {{ productUnit }}
                  </span>
                </div>

                <!-- Botón de detalles -->
                <router-link
                  v-if="log.transactionId"
                  :to="{
                    name: 'DetailsRecords',
                    params: { registerId: log.transactionId },
                  }"
                  class="shrink-0 p-1.5 text-wala-ink-muted hover:text-wala-system hover:bg-wala-system-soft rounded-lg transition-colors wala-focus"
                  title="Ver detalles"
                >
                  <InfoCircle class="w-4 h-4" />
                </router-link>
              </div>

              <!-- Hora del movimiento -->
              <div class="flex items-center gap-1 text-xs text-wala-ink-muted mb-2 tabular-nums">
                <Clock class="w-3.5 h-3.5" />
                <span>{{ formatTime(log.createdAt) }}</span>
              </div>

              <!-- Información financiera -->
              <div
                v-if="log.cost || log.price"
                class="flex flex-wrap gap-2 mb-2 tabular-nums"
              >
                <!-- Costo (compras) -->
                <div
                  v-if="log.cost && log.type === 'buy'"
                  class="inline-flex items-center gap-1 px-2 py-0.5 bg-wala-out-soft rounded-lg text-xs text-wala-out"
                >
                  <span class="font-medium">Costo:</span>
                  <span class="font-bold">
                    S/ {{ log.cost.toFixed(2) }}
                  </span>
                </div>

                <!-- Precio (ventas) -->
                <div
                  v-if="log.price && log.type === 'sell'"
                  class="inline-flex items-center gap-1 px-2 py-0.5 bg-wala-in-soft rounded-lg text-xs text-wala-in"
                >
                  <span class="font-medium">Precio:</span>
                  <span class="font-bold">
                    S/ {{ log.price.toFixed(2) }}
                  </span>
                </div>

                <!-- Total monetario -->
                <div
                  v-if="getMovementTotal(log) > 0"
                  class="inline-flex items-center gap-1 px-2 py-0.5 bg-wala-surface rounded-lg text-xs border border-wala-divider text-wala-ink"
                >
                  <span class="text-wala-ink-muted font-medium">Total:</span>
                  <span class="font-bold">
                    S/ {{ getMovementTotal(log).toFixed(2) }}
                  </span>
                </div>
              </div>

              <!-- Saldo restante después del movimiento -->
              <div
                class="flex items-center justify-between pt-2 border-t border-wala-divider"
              >
                <span class="text-xs text-wala-ink-muted">Saldo después:</span>
                <div class="flex items-center gap-1.5">
                  <BoxIso class="w-3.5 h-3.5 text-wala-system" />
                  <span class="text-sm font-bold text-wala-ink tabular-nums">
                    {{ calculateRemainingStock(log, index, group) }}
                    {{ productUnit }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mensaje si no hay movimientos -->
    <div v-if="sortedStockLogs.length === 0" class="text-center py-8">
      <Page class="w-10 h-10 text-wala-ink-muted mx-auto mb-2.5" />
      <p class="text-sm font-medium text-wala-ink-secondary">
        Sin movimientos registrados
      </p>
      <p class="text-xs text-wala-ink-muted mt-1">
        Los movimientos de stock aparecerán aquí
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import {
  ArrowDown,
  ArrowUp,
  Refresh,
  List,
  Clock,
  Calendar,
  InfoCircle,
  BoxIso,
  Page,
} from "@iconoir/vue";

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
  currentStock: {
    type: Number,
    default: 0,
  },
});

// ==========================================
// COMPUTED: Ordenar y agrupar logs
// ==========================================
const sortedStockLogs = computed(() => {
  if (!props.stockLog) return [];
  return [...props.stockLog].sort((a, b) => {
    const dateA = getDateFromLog(a);
    const dateB = getDateFromLog(b);
    return dateB - dateA; // Más reciente primero
  });
});

const groupedLogs = computed(() => {
  const groups = {
    Hoy: [],
    Ayer: [],
    "Esta semana": [],
    "Semana pasada": [],
    "Este mes": [],
    Anteriores: [],
  };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const thisWeekStart = new Date(today);
  thisWeekStart.setDate(thisWeekStart.getDate() - today.getDay());
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const lastWeekEnd = new Date(thisWeekStart);
  lastWeekEnd.setDate(lastWeekEnd.getDate() - 1);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  sortedStockLogs.value.forEach((log) => {
    const logDate = getDateFromLog(log);
    const logDay = new Date(
      logDate.getFullYear(),
      logDate.getMonth(),
      logDate.getDate()
    );

    if (logDay.getTime() === today.getTime()) {
      groups.Hoy.push(log);
    } else if (logDay.getTime() === yesterday.getTime()) {
      groups.Ayer.push(log);
    } else if (logDate >= thisWeekStart && logDate < today) {
      groups["Esta semana"].push(log);
    } else if (logDate >= lastWeekStart && logDate <= lastWeekEnd) {
      groups["Semana pasada"].push(log);
    } else if (logDate >= thisMonthStart && logDate < thisWeekStart) {
      groups["Este mes"].push(log);
    } else {
      groups.Anteriores.push(log);
    }
  });

  // Filtrar grupos vacíos
  return Object.fromEntries(
    Object.entries(groups).filter(([_, logs]) => logs.length > 0)
  );
});

// ==========================================
// METHODS: Cálculo de saldo restante
// ==========================================
const calculateRemainingStock = (log, indexInGroup, group) => {
  // Comenzar desde el stock actual
  let remaining = props.currentStock;

  // Encontrar el índice global del log
  const allLogs = sortedStockLogs.value;
  const globalIndex = allLogs.findIndex(
    (l) => l.logId === log.logId || l === log
  );

  // Recorrer desde el inicio hasta este log y aplicar movimientos
  for (let i = 0; i < globalIndex; i++) {
    const currentLog = allLogs[i];
    if (currentLog.type === "sell") {
      remaining += currentLog.quantity || 0;
    } else if (currentLog.type === "buy") {
      remaining -= currentLog.quantity || 0;
    }
  }

  return remaining;
};

// ==========================================
// METHODS: Formateo y helpers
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

const formatTime = (createdAt) => {
  const date = getDateFromLog({ createdAt });
  return date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getMovementTotal = (log) => {
  if (log.type === "sell" && log.price && log.quantity) {
    return log.price * log.quantity;
  }
  if (log.type === "buy" && log.cost && log.quantity) {
    return log.cost * log.quantity;
  }
  return 0;
};

// ==========================================
// METHODS: Estilos por tipo de movimiento
// ==========================================
const getTimelineDotClass = (type) => {
  const classes = {
    sell: "bg-wala-out",
    buy: "bg-wala-in",
    adjust: "bg-wala-system",
    count: "bg-wala-ink",
    return: "bg-wala-primary",
  };
  return classes[type] || "bg-wala-ink-muted";
};

const getMovementBorderClass = (type) => {
  const classes = {
    sell: "border-wala-out/25",
    buy: "border-wala-in/25",
    adjust: "border-wala-system/25",
    count: "border-wala-divider",
    return: "border-wala-primary/25",
  };
  return classes[type] || "border-wala-divider";
};

const getMovementBadgeClass = (type) => {
  const classes = {
    sell: "bg-wala-out-soft text-wala-out",
    buy: "bg-wala-in-soft text-wala-in",
    adjust: "bg-wala-system-soft text-wala-system",
    count: "bg-wala-muted text-wala-ink",
    return: "bg-wala-primary-soft text-wala-primary",
  };
  return classes[type] || "bg-wala-muted text-wala-ink-secondary";
};

const getMovementIcon = (type) => {
  const icons = {
    sell: ArrowDown,
    buy: ArrowUp,
    adjust: Refresh,
    count: List,
    return: ArrowUp,
  };
  return icons[type] || List;
};

const getMovementTypeLabel = (type) => {
  const labels = {
    sell: "Venta",
    buy: "Compra",
    adjust: "Ajuste",
    count: "Conteo",
    return: "Devolución",
  };
  return labels[type] || "Movimiento";
};

const getQuantityPrefix = (type) => {
  return type === "sell" ? "-" : "+";
};

const getQuantityColorClass = (type) => {
  return type === "sell" ? "text-wala-out" : "text-wala-in";
};
</script>
