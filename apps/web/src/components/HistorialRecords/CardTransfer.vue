<template>
  <div :class="containerClass">
    <!-- Header con información principal -->
    <div class="flex items-center justify-between gap-3 mb-1.5">
      <!-- Lado izquierdo: Badges -->
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold shrink-0 bg-wala-system-soft text-wala-system"
        >
          <Repeat class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Transferencia</span>
        </span>

        <span
          class="inline-flex items-center gap-1 text-xs font-medium text-wala-ink-secondary shrink-0"
        >
          <component
            :is="getFromAccountIcon"
            :class="[
              'w-3.5 h-3.5',
              record.fromAccount === 'cash' ? 'text-wala-in' : 'text-wala-system',
            ]"
          />
          <ArrowRight class="w-3 h-3 text-wala-ink-muted" />
          <component
            :is="getToAccountIcon"
            :class="[
              'w-3.5 h-3.5',
              record.toAccount === 'cash' ? 'text-wala-in' : 'text-wala-system',
            ]"
          />
          <span class="hidden sm:inline">{{ getAccountsLabel }}</span>
        </span>
      </div>

      <!-- Lado derecho: Monto y botón -->
      <div class="flex items-center gap-2 shrink-0">
        <div
          class="font-display text-base font-bold tabular-nums text-wala-system"
        >
          S/ {{ formatAmount(record.amount) }}
        </div>

        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles"
          aria-label="Ver detalles de la transferencia"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <!-- Fecha -->
    <div class="flex items-center gap-1.5 text-xs text-wala-ink-muted">
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
    </div>

    <!-- Descripción o nota si existe -->
    <p
      v-if="record.description || record.notes"
      class="mt-1.5 text-xs text-wala-ink-muted truncate"
    >
      {{ record.description || record.notes }}
    </p>
  </div>
</template>

<script setup>
import {
  Repeat,
  ArrowRight,
  Coins,
  SmartphoneDevice,
  InfoCircle,
  Clock,
} from "@iconoir/vue";
import { computed } from "vue";

const props = defineProps({
  record: {
    type: Object,
    required: true,
  },
  flat: {
    type: Boolean,
    default: false,
  },
});

const containerClass = computed(() =>
  props.flat
    ? "py-3.5 bg-transparent"
    : "bg-wala-surface rounded-xl border border-wala-divider p-4 transition-colors",
);

// Computed properties para iconos y etiquetas
const getFromAccountIcon = computed(() => {
  return props.record.fromAccount === "cash" ? Coins : SmartphoneDevice;
});

const getToAccountIcon = computed(() => {
  return props.record.toAccount === "cash" ? Coins : SmartphoneDevice;
});

const getAccountsLabel = computed(() => {
  const from = props.record.fromAccount === "cash" ? "Efectivo" : "Digital";
  const to = props.record.toAccount === "cash" ? "Efectivo" : "Digital";
  return `${from} → ${to}`;
});

function formatAmount(amount) {
  if (typeof amount !== "number" || isNaN(amount)) return "0.00";
  return amount.toFixed(2);
}

function formatedDate(date) {
  if (!date) return "-";
  const d = date.seconds ? new Date(date.seconds * 1000) : new Date(date);
  return d.toLocaleString("es-PE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
</script>
