<template>
  <section
    aria-label="Resumen de clientes"
    class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
  >
    <div class="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-wala-divider">
      <!-- Celda 1: TOTAL CLIENTES (Reset a todos) -->
      <button
        type="button"
        @click="$emit('select-filter', 'all')"
        class="relative p-4 sm:p-5 flex flex-col justify-between gap-1.5 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus"
      >
        <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
          TOTAL CLIENTES
        </span>
        <div>
          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
            {{ clientsStats.activeClients }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">
            Clientes activos registrados
          </p>
        </div>
      </button>

      <!-- Celda 2: CON DEUDA (Filtra clientes con pendingBalance > 0) -->
      <button
        type="button"
        @click="toggleDebtFilter"
        :class="[
          'relative p-4 sm:p-5 flex flex-col justify-between gap-1.5 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
          activeFilter === 'with_debt' ? 'bg-wala-paper' : ''
        ]"
      >
        <span
          v-if="activeFilter === 'with_debt'"
          class="absolute top-3 right-3 text-wala-ink-muted"
          aria-hidden="true"
        >
          <Xmark class="w-4 h-4" />
        </span>
        <div class="flex items-center gap-1.5">
          <span
            v-if="activeFilter === 'with_debt'"
            class="w-2 h-2 rounded-full bg-wala-primary shrink-0"
          ></span>
          <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
            CON DEUDA
          </span>
        </div>
        <div>
          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-primary tabular-nums">
            {{ clientsStats.clientsWithDebt }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">
            Con saldo pendiente
          </p>
        </div>
      </button>

      <!-- Celda 3: POR COBRAR (Enlaza a Cuentas por Cobrar) -->
      <router-link
        :to="{ name: 'AccountsReceivable', params: { businessId: route.params.businessId } }"
        class="relative p-4 sm:p-5 flex flex-col justify-between gap-1.5 text-left transition-colors hover:bg-wala-paper min-h-[44px] wala-focus"
      >
        <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
          POR COBRAR
        </span>
        <div>
          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-out tabular-nums">
            S/ {{ formatAmount(clientsStats.totalReceivable) }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5 inline-flex items-center gap-1">
            <span>Ir a Cuentas por Cobrar</span>
            <NavArrowRight class="w-3.5 h-3.5 shrink-0" />
          </p>
        </div>
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { useRoute } from "vue-router";
import { NavArrowRight, Xmark } from "@iconoir/vue";

const route = useRoute();

const props = defineProps({
  clientsStats: {
    type: Object,
    required: true,
  },
  activeFilter: {
    type: String,
    default: "all",
  },
});

const emit = defineEmits(["select-filter"]);

function toggleDebtFilter() {
  emit("select-filter", props.activeFilter === "with_debt" ? "all" : "with_debt");
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
</script>
