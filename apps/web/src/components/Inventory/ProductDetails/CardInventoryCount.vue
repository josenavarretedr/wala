<template>
  <div
    :class="[
      flat
        ? 'py-3.5 first:pt-0 last:pb-0'
        : 'bg-wala-surface rounded-xl border p-3.5 sm:p-4 ' + borderColorClass,
    ]"
  >
    <!-- Header con información principal -->
    <div class="flex items-center justify-between gap-3 mb-2">
      <!-- Lado izquierdo: Badge de conteo -->
      <div class="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
        <div
          :class="[
            'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
            badgeClass,
          ]"
        >
          <Calculator class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Conteo de Inventario</span>
          <span class="sm:hidden">Conteo</span>
        </div>

        <div
          v-if="hasVariantLog"
          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 bg-wala-quote text-wala-ink border border-wala-divider"
        >
          <span>Variante</span>
          <span>{{ variantBadgeLabel }}</span>
        </div>
      </div>

      <!-- Lado derecho: Ajuste -->
      <div class="flex items-center gap-2 shrink-0">
        <div
          :class="[
            'font-display text-base sm:text-lg font-extrabold tabular-nums flex items-center gap-1',
            adjustmentColorClass,
          ]"
        >
          <component :is="adjustmentIcon" class="w-4 h-4" />
          {{ adjustmentPrefix }}{{ Math.abs(log.difference || 0) }}
          {{ productUnit }}
        </div>
        <!-- Botón de expansión -->
        <button
          type="button"
          @click="toggleOpen"
          class="p-1.5 text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted rounded-lg transition-colors wala-focus"
          title="Ver detalles"
        >
          <ArrowDown
            :class="[
              'w-4 h-4 transform transition-transform duration-200',
              isOpen ? 'rotate-180' : 'rotate-0',
            ]"
          />
        </button>
      </div>
    </div>

    <!-- Fecha -->
    <div class="flex items-center gap-1.5 text-xs text-wala-ink-muted mb-2">
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(log.createdAt) }}</span>
    </div>

    <!-- Contenido expandible -->
    <Transition name="wala-fade">
      <!-- Grid de información de stocks -->
      <div v-if="isOpen" class="pt-2.5 border-t border-wala-divider space-y-2.5">
        <div class="grid grid-cols-2 gap-2 tabular-nums">
          <!-- Stock Digital (antes del ajuste) -->
          <div
            class="flex flex-col gap-0.5 bg-wala-paper rounded-xl px-3 py-2 border border-wala-divider"
          >
            <span class="text-xs text-wala-ink-muted font-medium"
              >Stock Digital</span
            >
            <div class="flex items-center gap-1.5">
              <TaskList class="w-3.5 h-3.5 shrink-0 text-wala-ink-muted" />
              <span class="text-xs font-bold text-wala-ink">
                {{ (log.digitalStock || 0).toFixed(2) }}
              </span>
            </div>
          </div>

          <!-- Stock Físico (contado) -->
          <div
            :class="[
              'flex flex-col gap-0.5 rounded-xl px-3 py-2 border',
              physicalStockBgClass,
            ]"
          >
            <span
              class="text-xs font-medium"
              :class="physicalStockTextClass"
            >
              Stock Físico
            </span>
            <div class="flex items-center gap-1.5">
              <ClipboardCheck
                class="w-3.5 h-3.5 shrink-0"
                :class="physicalStockTextClass"
              />
              <span class="text-xs font-bold" :class="physicalStockTextClass">
                {{ (log.physicalStock || 0).toFixed(2) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Resumen del ajuste -->
        <div :class="['rounded-xl px-3 py-2.5 border', adjustmentSummaryClass]">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <component :is="adjustmentSummaryIcon" class="w-4 h-4" />
              <span class="text-xs font-semibold">
                {{ adjustmentTypeText }}
              </span>
            </div>
            <span class="text-sm font-bold tabular-nums">
              {{ adjustmentPrefix }}{{ Math.abs(log.difference || 0) }}
              {{ productUnit }}
            </span>
          </div>

          <!-- Descripción del ajuste -->
          <p class="text-xs mt-1 opacity-85">
            {{ adjustmentDescription }}
          </p>
        </div>
      </div>
    </Transition>

    <!-- Información adicional si existe -->
    <div
      v-if="log.reason || log.notes"
      class="pt-2.5 border-t border-wala-divider mt-2"
    >
      <p class="text-xs text-wala-ink-secondary line-clamp-2">
        {{ log.reason || log.notes }}
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import {
  Calculator,
  GraphUp,
  GraphDown,
  CheckCircle,
  ArrowDown,
  Clock,
  TaskList,
  ClipboardCheck,
} from "@iconoir/vue";

const props = defineProps({
  log: {
    type: Object,
    required: true,
  },
  productUnit: {
    type: String,
    default: "uni",
  },
  flat: {
    type: Boolean,
    default: false,
  },
});
const isOpen = ref(false);
const toggleOpen = () => {
  isOpen.value = !isOpen.value;
};

const hasVariantLog = computed(() => {
  return Boolean(props.log?.variantLabel || props.log?.variantId);
});

const variantBadgeLabel = computed(() => {
  if (props.log?.variantLabel) return String(props.log.variantLabel).trim();
  if (props.log?.variantId)
    return String(props.log.variantId).slice(-6).toUpperCase();
  return "Variante";
});

// Computed: Tipo de ajuste
const adjustmentType = computed(() => props.log.adjustmentType || "equal");

const isSurplus = computed(() => (props.log.difference || 0) > 0);
const isShortage = computed(() => (props.log.difference || 0) < 0);
const isEqual = computed(() => (props.log.difference || 0) === 0);

// Computed: Clases de color para el borde
const borderColorClass = computed(() => {
  if (isSurplus.value) return "border-wala-in/30";
  if (isShortage.value) return "border-wala-out/30";
  return "border-wala-system/30";
});

// Computed: Badge class
const badgeClass = computed(() => {
  if (isSurplus.value) return "bg-wala-in-soft text-wala-in";
  if (isShortage.value) return "bg-wala-out-soft text-wala-out";
  return "bg-wala-system-soft text-wala-system";
});

// Computed: Adjustment color class
const adjustmentColorClass = computed(() => {
  if (isSurplus.value) return "text-wala-in";
  if (isShortage.value) return "text-wala-out";
  return "text-wala-system";
});

// Computed: Adjustment icon
const adjustmentIcon = computed(() => {
  if (isSurplus.value) return GraphUp;
  if (isShortage.value) return GraphDown;
  return CheckCircle;
});

// Computed: Adjustment prefix
const adjustmentPrefix = computed(() => {
  if (isSurplus.value) return "+";
  if (isShortage.value) return "-";
  return "";
});

// Computed: Physical stock background class
const physicalStockBgClass = computed(() => {
  if (isSurplus.value) return "bg-wala-in-soft/60 border-wala-in/25";
  if (isShortage.value) return "bg-wala-out-soft/60 border-wala-out/25";
  return "bg-wala-system-soft/60 border-wala-system/25";
});

// Computed: Physical stock text class
const physicalStockTextClass = computed(() => {
  if (isSurplus.value) return "text-wala-in";
  if (isShortage.value) return "text-wala-out";
  return "text-wala-system";
});

// Computed: Adjustment summary class
const adjustmentSummaryClass = computed(() => {
  if (isSurplus.value) return "bg-wala-in-soft/60 border-wala-in/30 text-wala-in";
  if (isShortage.value) return "bg-wala-out-soft/60 border-wala-out/30 text-wala-out";
  return "bg-wala-system-soft/60 border-wala-system/30 text-wala-system";
});

// Computed: Adjustment summary icon
const adjustmentSummaryIcon = computed(() => {
  if (isSurplus.value) return GraphUp;
  if (isShortage.value) return GraphDown;
  return CheckCircle;
});

// Computed: Adjustment type text
const adjustmentTypeText = computed(() => {
  if (isSurplus.value) return "Excedente detectado";
  if (isShortage.value) return "Faltante detectado";
  return "Inventario cuadrado";
});

// Computed: Adjustment description
const adjustmentDescription = computed(() => {
  if (isSurplus.value) {
    return "Se encontró más stock del registrado en el sistema";
  }
  if (isShortage.value) {
    return "Se encontró menos stock del registrado en el sistema";
  }
  return "El stock físico coincide con el registro digital";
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
