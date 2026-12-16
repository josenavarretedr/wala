<template>
  <div
    :class="
      flat
        ? 'py-3.5 first:pt-0 last:pb-0'
        : 'bg-wala-surface rounded-xl border border-wala-divider p-3.5 sm:p-4'
    "
  >
    <!-- Header con información principal -->
    <div class="flex items-center justify-between gap-3 mb-2">
      <!-- Lado izquierdo: Badge de tipo -->
      <div class="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
        <div
          :class="[
            'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
            getBadgeClass,
          ]"
        >
          <component :is="getIcon" class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{{ getTypeText }}</span>
        </div>

        <div
          v-if="hasVariantLog"
          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 bg-wala-quote text-wala-ink border border-wala-divider"
        >
          <span>Variante</span>
          <span>{{ variantBadgeLabel }}</span>
        </div>

        <div
          v-if="isAcopio"
          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 bg-wala-system-soft text-wala-system"
        >
          <span>Acopio</span>
        </div>
      </div>

      <!-- Lado derecho: Cantidad y botón de detalles -->
      <div class="flex items-center gap-2 shrink-0">
        <!-- Cantidad -->
        <div
          :class="[
            'font-display text-base sm:text-lg font-extrabold tabular-nums',
            getQuantityColorClass,
          ]"
        >
          {{ getQuantityPrefix }}{{ formattedQuantity }} {{ productUnit }}
        </div>

        <!-- Botón de detalles -->
        <router-link
          v-if="log.transactionId"
          :to="{
            name: 'DetailsRecords',
            params: { registerId: log.transactionId },
          }"
          class="p-1.5 text-wala-ink-muted hover:text-wala-system hover:bg-wala-system-soft rounded-lg transition-colors wala-focus"
          title="Ver detalles de la transacción"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <!-- Fecha -->
    <div class="flex items-center gap-1.5 text-xs text-wala-ink-muted mb-2.5">
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(log.createdAt) }}</span>
    </div>

    <!-- Información financiera -->
    <div
      v-if="log.cost !== undefined || log.price !== undefined || isAcopio"
      class="pt-2.5 border-t border-wala-divider space-y-2"
    >
      <!-- Grid de cost y price -->
      <div class="grid grid-cols-2 gap-2 tabular-nums">
        <!-- Costo (solo para compras / acopio) -->
        <div
          v-if="(log.cost !== undefined || isAcopio) && log.type === 'buy'"
          :class="[
            'flex rounded-xl px-3 py-2 border justify-between items-center',
            isAcopio ? 'col-span-2 bg-wala-system-soft/60 border-wala-system/25' : 'flex-col items-start gap-0.5 bg-wala-paper border-wala-divider'
          ]"
        >
          <div class="flex flex-col gap-0.5">
            <span :class="['text-xs font-medium', isAcopio ? 'text-wala-system' : 'text-wala-ink-muted']">
              {{ isAcopio ? 'Precio Acordado (Acopio)' : 'Costo' }}
            </span>
            <div class="flex items-center gap-1">
              <Coins :class="['w-3.5 h-3.5 shrink-0', isAcopio ? 'text-wala-system' : 'text-wala-out']" />
              <span :class="['text-xs font-bold', isAcopio ? 'text-wala-ink' : 'text-wala-ink']">
                <template v-if="isAcopio && (!log.cost || log.cost === 0)">
                  <span class="text-xs bg-wala-highlight text-wala-ink px-2 py-0.5 rounded-full font-semibold">Por definir</span>
                </template>
                <template v-else>
                  S/ {{ (log.cost || 0).toFixed(2) }}
                </template>
              </span>
            </div>
          </div>

          <!-- Diferencia (solo si es acopio y tenemos productCost de referencia) -->
          <div v-if="isAcopio && productCost" class="text-right">
            <span class="text-xs text-wala-ink-muted block font-medium">Dif. vs Costo Base</span>
            <span 
              :class="[
                'text-xs font-bold',
                costDifference > 0 ? 'text-wala-out' : costDifference < 0 ? 'text-wala-in' : 'text-wala-ink-secondary'
              ]"
            >
              {{ costDifference > 0 ? '+' : '' }}S/ {{ costDifference.toFixed(2) }}
              <span class="text-xs font-medium font-mono">
                ({{ costDifference > 0 ? '+' : '' }}{{ costDifferencePercentage }}%)
              </span>
            </span>
          </div>
        </div>

        <!-- Precio (solo para ventas) -->
        <div
          v-if="log.price && log.type === 'sell'"
          class="flex flex-col gap-0.5 bg-wala-in-soft/60 rounded-xl px-3 py-2 border border-wala-in/25"
        >
          <span class="text-xs text-wala-in font-medium">Precio</span>
          <div class="flex items-center gap-1">
            <Coins class="w-3.5 h-3.5 shrink-0 text-wala-in" />
            <span class="text-xs font-bold text-wala-ink">
              S/ {{ log.price.toFixed(2) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Información adicional si existe -->
    <div v-if="log.reason || log.notes" class="pt-2.5 mt-2 border-t border-wala-divider">
      <p class="text-xs text-wala-ink-secondary line-clamp-2">
        {{ log.reason || log.notes }}
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from "vue";
import {
  ShoppingBag,
  Package,
  Refresh,
  Calculator,
  InfoCircle,
  Settings,
  Clock,
  Coins,
} from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";

const transactionStore = useTransactionStore();

const props = defineProps({
  log: {
    type: Object,
    required: true,
  },
  productUnit: {
    type: String,
    default: "uni",
  },
  productCost: {
    type: Number,
    default: 0,
  },
  flat: {
    type: Boolean,
    default: false,
  },
});

const isAcopio = computed(() => {
  if (props.log.isAcopio || props.log.acopioId) return true;
  if (props.log.transactionId) {
    const tx = transactionStore.transactionsInStore?.value?.find(
      t => t.uuid === props.log.transactionId || t.id === props.log.transactionId
    );
    if (tx && tx.acopioId) return true;
  }
  return false;
});

const costDifference = computed(() => {
  if (!isAcopio.value || !props.productCost) return 0;
  const cost = props.log.cost || 0;
  return cost - props.productCost;
});

const costDifferencePercentage = computed(() => {
  if (!props.productCost) return 0;
  const percentage = (costDifference.value / props.productCost) * 100;
  return percentage.toFixed(1);
});

const hasVariantLog = computed(() => {
  return Boolean(props.log?.variantLabel || props.log?.variantId);
});

const variantBadgeLabel = computed(() => {
  if (props.log?.variantLabel) return String(props.log.variantLabel).trim();
  if (props.log?.variantId)
    return String(props.log.variantId).slice(-6).toUpperCase();
  return "Variante";
});

// Debug: Log cuando el componente recibe props
onMounted(() => {
  console.log("🎴 [CardStandarMove] Log recibido:", {
    type: props.log.type,
    quantity: props.log.quantity,
    transactionId: props.log.transactionId,
    hasTransactionId: !!props.log.transactionId,
    fullLog: props.log,
  });
});

// Computed: formattedQuantity rounds to max 2 decimals to keep UI/UX clean
const formattedQuantity = computed(() => {
  const qty = Number(props.log.quantity || 0);
  return parseFloat(qty.toFixed(2));
});

// Computed: Badge class
const getBadgeClass = computed(() => {
  switch (props.log.type) {
    case "sell":
    case "waste":
      return "bg-wala-out-soft text-wala-out";
    case "buy":
      return "bg-wala-in-soft text-wala-in";
    case "return":
      return "bg-wala-system-soft text-wala-system";
    case "adjustment":
    case "inventory":
      return "bg-wala-highlight text-wala-ink";
    case "production_in":
      return "bg-wala-in-soft text-wala-in";
    case "production_out":
      return "bg-wala-out-soft text-wala-out";
    default:
      return "bg-wala-muted text-wala-ink-secondary";
  }
});

// Computed: Icon
const getIcon = computed(() => {
  switch (props.log.type) {
    case "sell":
      return ShoppingBag;
    case "buy":
      return Package;
    case "return":
      return Refresh;
    case "adjustment":
    case "inventory":
      return Calculator;
    case "production_in":
    case "production_out":
      return Settings;
    default:
      return Package;
  }
});

// Computed: Type text
const getTypeText = computed(() => {
  const types = {
    sell: "Salida",
    buy: "Entrada",
    waste: "Merma",
    return: "Devolución",
    adjustment: "Ajuste",
    inventory: "Inventario",
    production_in: "Producción",
    production_out: "Producción",
  };
  return types[props.log.type] || "Movimiento";
});

// Computed: Quantity prefix
const getQuantityPrefix = computed(() => {
  return props.log.type === "sell" || props.log.type === "waste" || props.log.type === "production_out" ? "-" : "+";
});

// Computed: Quantity color class
const getQuantityColorClass = computed(() => {
  switch (props.log.type) {
    case "sell":
    case "waste":
    case "production_out":
      return "text-wala-out";
    case "buy":
    case "return":
    case "production_in":
      return "text-wala-in";
    case "adjustment":
    case "inventory":
      return "text-wala-primary";
    default:
      return "text-wala-ink-secondary";
  }
});

// Computed: Mostrar margen (solo para ventas con cost y price)
const showMargin = computed(() => {
  return (
    props.log.type === "sell" &&
    props.log.cost !== undefined &&
    props.log.price !== undefined &&
    props.log.cost > 0
  );
});

// Computed: Calcular margen de ganancia
const getMargin = computed(() => {
  if (!showMargin.value) return 0;
  return Number(props.log.price) - Number(props.log.cost);
});

// Computed: Calcular porcentaje de margen
const getMarginPercentage = computed(() => {
  if (!showMargin.value || props.log.cost === 0) return 0;
  const percentage = (getMargin.value / Number(props.log.cost)) * 100;
  return percentage.toFixed(1);
});

// Methods
function formatedDate(date) {
  if (!date) return "-";

  let dateObj;
  if (date.seconds) {
    dateObj = new Date(date.seconds * 1000);
  } else if (date.toDate && typeof date.toDate === "function") {
    dateObj = date.toDate();
  } else if (date instanceof Date) {
    dateObj = date;
  } else {
    dateObj = new Date(date);
  }

  if (isNaN(dateObj.getTime())) return "-";

  return dateObj.toLocaleString("es-PE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
</script>
