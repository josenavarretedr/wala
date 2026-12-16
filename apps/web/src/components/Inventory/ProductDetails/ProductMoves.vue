<template>
  <!-- Stock History Section -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5"
  >
    <!-- Header con toggle -->
    <button
      type="button"
      @click="showRecords = !showRecords"
      class="w-full flex items-center justify-between gap-3 text-left rounded-lg transition-colors wala-focus"
    >
      <div class="flex items-center gap-3">
        <div
          class="w-9 h-9 bg-wala-paper border border-wala-divider rounded-lg flex items-center justify-center shrink-0"
        >
          <component
            :is="showRecords ? EyeClosed : Eye"
            class="w-4 h-4 text-wala-ink"
          />
        </div>
        <div>
          <h3 class="font-display text-base font-bold text-wala-ink">
            Historial de Movimientos
          </h3>
          <p class="text-xs text-wala-ink-muted">
            {{
              showRecords
                ? `${sortedStockLogs.length} movimientos registrados`
                : "Mostrar historial completo"
            }}
          </p>
        </div>
      </div>
      <span class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0">
        {{ sortedStockLogs.length }} reg.
      </span>
    </button>

    <!-- Contenido expandible (Libro abierto con divide-y) -->
    <div v-if="showRecords" class="mt-4 pt-4 border-t border-wala-divider wala-slide">
      <!-- No stock logs -->
      <div
        v-if="!sortedStockLogs || sortedStockLogs.length === 0"
        class="py-6 flex flex-col items-center justify-center text-center"
      >
        <div
          class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mb-3"
        >
          <Page class="w-5 h-5 text-wala-ink-muted" />
        </div>
        <h4 class="font-display text-sm font-bold text-wala-ink mb-1">
          No hay movimientos registrados
        </h4>
        <p class="text-xs text-wala-ink-muted">
          Los movimientos del producto aparecerán aquí
        </p>
      </div>

      <!-- Stock logs list -->
      <div v-else class="divide-y divide-wala-divider">
        <component
          :is="getCardComponent(log)"
          v-for="(log, index) in sortedStockLogs"
          :key="log.uuid || index"
          :log="log"
          :product-unit="productUnit"
          :product-cost="productCost"
          :flat="true"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { Eye, EyeClosed, Page } from "@iconoir/vue";
import CardStandarMove from "./CardStandarMove.vue";
import CardInventoryCount from "./CardInventoryCount.vue";

// Estado del toggle
const showRecords = ref(false);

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
  hasVariants: {
    type: Boolean,
    default: false,
  },
  productCost: {
    type: Number,
    default: 0,
  },
});

// Methods: Determinar qué componente usar según el tipo de log
const getCardComponent = (log) => {
  if (log.type === "count") {
    return CardInventoryCount;
  }
  return CardStandarMove;
};

// Computed: Sorted Stock Logs
const sortedStockLogs = computed(() => {
  if (!props.stockLog) return [];

  let logs = [...props.stockLog];

  if (props.hasVariants) {
    logs = logs.filter((log) => {
      if (log.type !== "count") return true;
      return Boolean(log.variantId);
    });
  }

  return logs.sort((a, b) => {
    const dateA = a.createdAt?.seconds
      ? new Date(a.createdAt.seconds * 1000)
      : a.createdAt instanceof Date
        ? a.createdAt
        : new Date(a.createdAt);
    const dateB = b.createdAt?.seconds
      ? new Date(b.createdAt.seconds * 1000)
      : b.createdAt instanceof Date
        ? b.createdAt
        : new Date(b.createdAt);
    return dateB - dateA; // Más reciente primero
  });
});
</script>
