<template>
  <div :class="containerClass">
    <!-- Header con información principal -->
    <div class="flex items-center justify-between gap-3 mb-1.5">
      <!-- Lado izquierdo: Badge y título -->
      <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold shrink-0 bg-wala-muted text-wala-ink"
        >
          <Safe class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Cierre</span>
        </span>

        <div class="text-xs sm:text-sm text-wala-ink-secondary truncate">
          Total final:
          <span class="font-display font-bold text-wala-ink tabular-nums"
            >S/ {{ formatAmount(totalFinal) }}</span
          >
        </div>

        <span
          v-if="!hasDifferences"
          class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-in-soft text-wala-in shrink-0"
        >
          Cuadró
        </span>
        <span
          v-else
          class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-highlight text-wala-ink tabular-nums shrink-0"
        >
          {{ differenceBadgeLabel }}
        </span>
      </div>

      <!-- Lado derecho: Botón de detalles y expansión -->
      <div class="flex items-center gap-1 shrink-0">
        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles"
          aria-label="Ver detalles del cierre"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>

        <button
          type="button"
          @click="toggleOpen"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Expandir cierre"
          :aria-expanded="isOpen"
          aria-label="Expandir detalle de cierre"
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
    <div class="flex items-center gap-1.5 text-xs text-wala-ink-muted">
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
    </div>

    <!-- Contenido expandible (divide-x plano) -->
    <div
      v-if="isOpen"
      class="mt-3 pt-3 border-t border-wala-divider grid grid-cols-2 divide-x divide-wala-divider wala-slide"
    >
      <div class="pr-3">
        <div class="flex items-center gap-1 mb-0.5">
          <Coins class="w-3.5 h-3.5 text-wala-in" />
          <p class="text-xs text-wala-ink-muted">Efectivo final</p>
        </div>
        <p class="font-display text-base font-bold text-wala-in tabular-nums">
          S/ {{ formatAmount(record.realCashBalance || 0) }}
        </p>
        <p
          v-if="hasCashDifference"
          :class="['text-xs mt-1 tabular-nums', cashDifference > 0 ? 'text-wala-in font-medium' : 'text-wala-out font-medium']"
        >
          {{ cashDifference > 0 ? "Sobrante:" : "Faltante:" }} S/ {{ formatAmount(Math.abs(cashDifference)) }}
        </p>
      </div>

      <div class="pl-3">
        <div class="flex items-center gap-1 mb-0.5">
          <SmartphoneDevice class="w-3.5 h-3.5 text-wala-system" />
          <p class="text-xs text-wala-ink-muted">Yape / Plin final</p>
        </div>
        <p class="font-display text-base font-bold text-wala-system tabular-nums">
          S/ {{ formatAmount(record.realBankBalance || 0) }}
        </p>
        <p
          v-if="hasBankDifference"
          :class="['text-xs mt-1 tabular-nums', bankDifference > 0 ? 'text-wala-in font-medium' : 'text-wala-out font-medium']"
        >
          {{ bankDifference > 0 ? "Sobrante:" : "Faltante:" }} S/ {{ formatAmount(Math.abs(bankDifference)) }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import {
  Safe,
  ArrowDown,
  InfoCircle,
  Coins,
  SmartphoneDevice,
  Clock,
} from "@iconoir/vue";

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

const isOpen = ref(false);
const toggleOpen = () => {
  isOpen.value = !isOpen.value;
};

// Computeds para manejar los datos
const totalFinal = computed(() => {
  const cash = props.record.realCashBalance || 0;
  const bank = props.record.realBankBalance || 0;
  return cash + bank;
});

const cashDifference = computed(() => Number(props.record.cashDifference || 0));
const bankDifference = computed(() => Number(props.record.bankDifference || 0));

const hasCashDifference = computed(() => Math.abs(cashDifference.value) > 0.01);
const hasBankDifference = computed(() => Math.abs(bankDifference.value) > 0.01);
const hasDifferences = computed(() => hasCashDifference.value || hasBankDifference.value);

const differenceBadgeLabel = computed(() => {
  const net = cashDifference.value + bankDifference.value;
  if (Math.abs(net) > 0.01) {
    const sign = net > 0 ? "+" : "-";
    return `Dif. ${sign}S/ ${formatAmount(Math.abs(net))}`;
  }
  const gross = Math.abs(cashDifference.value) + Math.abs(bankDifference.value);
  return `Dif. S/ ${formatAmount(gross)}`;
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
