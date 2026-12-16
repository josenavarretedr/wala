<template>
  <section
    aria-label="Resumen financiero del cliente"
    class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
  >
    <!-- Fila superior: 3 métricas divididas por 1px -->
    <div class="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-wala-divider">
      <!-- Total Comprado -->
      <div class="p-4 sm:p-5 space-y-1">
        <div class="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
          <ShoppingBag class="w-3.5 h-3.5 text-wala-ink-secondary shrink-0" />
          <span>Total Comprado</span>
        </div>
        <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
          S/ {{ formatAmount(financialStats.totalPurchases) }}
        </p>
        <p class="text-xs text-wala-ink-muted tabular-nums">
          {{ financialStats.transactionCount }}
          {{ financialStats.transactionCount === 1 ? "transacción" : "transacciones" }}
        </p>
      </div>

      <!-- Total Pagado -->
      <div class="p-4 sm:p-5 space-y-1">
        <div class="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
          <Check class="w-3.5 h-3.5 text-wala-in shrink-0" />
          <span>Total Pagado</span>
        </div>
        <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-in tabular-nums">
          S/ {{ formatAmount(financialStats.totalPaid) }}
        </p>
        <p class="text-xs text-wala-ink-muted tabular-nums">
          {{ paymentPercentage }}% del total
        </p>
      </div>

      <!-- Saldo Pendiente -->
      <div class="p-4 sm:p-5 space-y-1">
        <div class="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
          <WarningTriangle class="w-3.5 h-3.5 text-wala-out shrink-0" />
          <span>Saldo Pendiente</span>
        </div>
        <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-out tabular-nums">
          S/ {{ formatAmount(financialStats.pendingBalance) }}
        </p>
        <p class="text-xs text-wala-ink-muted tabular-nums">
          {{ debtPercentage }}% pendiente
        </p>
      </div>
    </div>

    <!-- Fila inferior: Barra de progreso de pagos -->
    <div class="border-t border-wala-divider p-4 sm:p-5 space-y-2.5 bg-wala-paper/50">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-display text-sm sm:text-base font-bold text-wala-ink">
          Estado de Pagos
        </h3>
        <span class="font-mono text-xs font-bold text-wala-ink tabular-nums">
          {{ paymentPercentage }}%
        </span>
      </div>

      <div class="h-2 bg-wala-muted rounded-full overflow-hidden">
        <div
          :class="[
            'h-full rounded-full transition-all duration-300',
            paymentPercentage >= 100 ? 'bg-wala-in' : 'bg-wala-system'
          ]"
          :style="{ width: `${clampedPercentage}%` }"
        ></div>
      </div>

      <div class="flex items-center justify-between text-xs text-wala-ink-muted font-mono tabular-nums">
        <span>Pagado: S/ {{ formatAmount(financialStats.totalPaid) }}</span>
        <span>Total: S/ {{ formatAmount(financialStats.totalPurchases) }}</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from "vue";
import { Check, ShoppingBag, WarningTriangle } from "@iconoir/vue";

const props = defineProps({
  financialStats: {
    type: Object,
    required: true,
    default: () => ({
      totalPurchases: 0,
      totalPaid: 0,
      pendingBalance: 0,
      transactionCount: 0,
    }),
  },
});

const paymentPercentage = computed(() => {
  if (!props.financialStats.totalPurchases) return 0;
  return Math.round(
    (props.financialStats.totalPaid / props.financialStats.totalPurchases) * 100
  );
});

const clampedPercentage = computed(() => {
  return Math.min(Math.max(paymentPercentage.value, 0), 100);
});

const debtPercentage = computed(() => {
  if (!props.financialStats.totalPurchases) return 0;
  return Math.round(
    (props.financialStats.pendingBalance / props.financialStats.totalPurchases) * 100
  );
});

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
</script>
