<template>
  <!-- Stock Alert Block -->
  <div
    class="w-full rounded-xl border p-4 sm:p-5"
    :class="[bgColorClass, borderClass]"
  >
    <div class="flex items-center justify-between gap-4">
      <!-- Lado izquierdo: Ícono y estado -->
      <div class="flex items-center gap-3 min-w-0">
        <div
          class="w-10 h-10 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center shrink-0"
          :class="iconBgClass"
        >
          <CheckCircle
            v-if="stockStatus === 'high'"
            class="w-5 h-5 sm:w-6 sm:h-6"
            :class="iconColorClass"
          />
          <WarningTriangle
            v-else-if="stockStatus === 'medium'"
            class="w-5 h-5 sm:w-6 sm:h-6"
            :class="iconColorClass"
          />
          <WarningCircle
            v-else
            class="w-5 h-5 sm:w-6 sm:h-6"
            :class="iconColorClass"
          />
        </div>
        <div class="min-w-0">
          <p class="text-xs text-wala-ink-muted mb-0.5">Stock Actual</p>
          <p class="text-sm font-semibold" :class="statusTextClass">
            {{ stockStatusText }}
          </p>
          <!-- Stock mínimo configurado -->
          <p v-if="minStock !== null" class="text-xs text-wala-ink-muted mt-0.5 tabular-nums">
            Mín. configurado: {{ minStock }} {{ unit || "uni" }}
          </p>
        </div>
      </div>

      <!-- Lado derecho: Cantidad + botón editar -->
      <div class="flex items-center gap-3 shrink-0">
        <div class="text-right tabular-nums">
          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink leading-none">
            {{ stock || 0 }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-1">{{ unit || "uni" }}</p>
        </div>

        <!-- Botón de edición → InventoryCount -->
        <router-link
          v-if="productId"
          :to="inventoryCountRoute"
          class="p-2.5 bg-wala-surface hover:bg-wala-system-soft rounded-xl border border-wala-divider text-wala-system transition-colors shrink-0 wala-focus"
          title="Conteo de inventario / Editar stock"
        >
          <BoxIso class="w-5 h-5" />
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { CheckCircle, WarningTriangle, WarningCircle, BoxIso } from "@iconoir/vue";

// Props
const props = defineProps({
  stock: {
    type: Number,
    default: 0,
  },
  unit: {
    type: String,
    default: "uni",
  },
  productId: {
    type: String,
    default: null,
  },
  minStock: {
    type: Number,
    default: null,
  },
  // Datos extra para pasar a InventoryCount via state
  description: {
    type: String,
    default: "",
  },
  productType: {
    type: String,
    default: "MERCH",
  },
});

const route = useRoute();

// Ruta hacia InventoryCount con state del producto
const inventoryCountRoute = computed(() => ({
  name: "InventoryCount",
  params: {
    businessId: route.params.businessId,
    productId: props.productId,
  },
  state: {
    description: props.description,
    stock: props.stock,
    unit: props.unit,
    minStock: props.minStock ?? null,
    type: props.productType,
  },
}));

// Computed: Stock Status (usa minStock si está configurado)
const stockStatus = computed(() => {
  const stock = props.stock || 0;
  if (stock === 0) return "empty";
  const min = props.minStock;
  if (min !== null && stock <= min) return "low";
  if (stock <= 5) return "low";
  if (stock <= 20) return "medium";
  return "high";
});

const stockStatusText = computed(() => {
  switch (stockStatus.value) {
    case "empty":
      return "Sin stock disponible";
    case "low":
      return "Stock bajo - Reabastecer pronto";
    case "medium":
      return "Stock moderado";
    case "high":
      return "Stock disponible";
    default:
      return "";
  }
});

// Computed: Clases de estilo dinámicas (5 roles semánticos)
const bgColorClass = computed(() => {
  switch (stockStatus.value) {
    case "high":
      return "bg-wala-in-soft/60";
    case "medium":
      return "bg-wala-highlight/70";
    case "low":
      return "bg-wala-out-soft/60";
    case "empty":
      return "bg-wala-muted/60";
    default:
      return "bg-wala-surface";
  }
});

const borderClass = computed(() => {
  switch (stockStatus.value) {
    case "high":
      return "border-wala-in/30";
    case "medium":
      return "border-wala-divider";
    case "low":
      return "border-wala-out/30";
    case "empty":
      return "border-wala-divider";
    default:
      return "border-wala-divider";
  }
});

const iconBgClass = computed(() => {
  switch (stockStatus.value) {
    case "high":
      return "bg-wala-in-soft";
    case "medium":
      return "bg-wala-surface";
    case "low":
      return "bg-wala-out-soft";
    case "empty":
      return "bg-wala-surface";
    default:
      return "bg-wala-muted";
  }
});

const iconColorClass = computed(() => {
  switch (stockStatus.value) {
    case "high":
      return "text-wala-in";
    case "medium":
      return "text-wala-primary";
    case "low":
      return "text-wala-out";
    case "empty":
      return "text-wala-ink-muted";
    default:
      return "text-wala-ink-muted";
  }
});

const statusTextClass = computed(() => {
  switch (stockStatus.value) {
    case "high":
      return "text-wala-in";
    case "medium":
      return "text-wala-ink";
    case "low":
      return "text-wala-out";
    case "empty":
      return "text-wala-ink-secondary";
    default:
      return "text-wala-ink";
  }
});
</script>
