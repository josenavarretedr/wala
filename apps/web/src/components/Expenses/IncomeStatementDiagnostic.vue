<template>
  <section
    v-if="!mobileOnlyActive || hasAnyActiveBlock"
    aria-label="Diagnóstico del período"
    class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden divide-y divide-wala-divider"
  >
    <!-- Cabecera del panel (solo desktop o cuando hay bloques activos) -->
    <div class="px-4 sm:px-5 py-3.5 bg-wala-paper flex items-center justify-between gap-2">
      <h2 class="font-display text-base font-bold text-wala-ink">
        Diagnóstico del Período
      </h2>
      <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
        {{ currentPeriodKey }}
      </span>
    </div>

    <!-- 1. Alerta de Costos Faltantes -->
    <div
      v-if="uncostedCount > 0"
      class="bg-wala-highlight/70 p-4 sm:p-5 space-y-3"
    >
      <div class="flex items-start gap-2.5">
        <WarningTriangle
          class="w-5 h-5 text-wala-primary shrink-0 mt-0.5"
          stroke-width="1.8"
        />
        <div class="space-y-1 min-w-0">
          <p class="text-xs sm:text-sm font-semibold text-wala-ink leading-snug">
            {{ uncostedCount }} producto{{ uncostedCount > 1 ? "s" : "" }}
            vendido{{ uncostedCount > 1 ? "s" : "" }} sin costo registrado
          </p>
          <p class="text-xs text-wala-ink-secondary tabular-nums">
            {{ uncostedUnits }} unidades vendidas requieren costo unitario para calcular el Costo de Ventas real.
          </p>
        </div>
      </div>
      <button
        type="button"
        @click="$emit('open-uncosted')"
        class="bg-wala-ink hover:bg-wala-ink/90 text-white text-xs font-semibold rounded-lg px-3 min-h-[36px] inline-flex items-center gap-1.5 transition-colors wala-focus"
      >
        <span>Actualizar costos</span>
        <ArrowRight class="w-3.5 h-3.5" stroke-width="1.8" />
      </button>
    </div>

    <!-- 2. Proyectado vs. Real -->
    <div v-if="projectionComparison" class="p-4 sm:p-5 space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <span class="text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted block">
            Proyectado vs. Real
          </span>
          <h3 class="font-display text-sm font-bold text-wala-ink">
            Control de Metas
          </h3>
        </div>
        <button
          type="button"
          @click="$emit('open-projection')"
          class="min-h-[36px] px-3 rounded-lg border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink-secondary text-xs font-semibold transition-colors wala-focus shrink-0"
        >
          Ajustar metas
        </button>
      </div>

      <div class="space-y-3">
        <div
          v-for="metric in projectionComparison"
          :key="metric.key"
          class="space-y-1.5"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold text-wala-ink truncate">
              {{ metric.label }}
            </span>
            <span
              :class="[
                'font-mono text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0',
                metric.onTrack
                  ? 'bg-wala-in-soft text-wala-in'
                  : 'bg-wala-highlight text-wala-ink',
              ]"
            >
              {{ metric.pct }}%
            </span>
          </div>

          <div class="h-1.5 w-full rounded-full bg-wala-muted overflow-hidden">
            <div
              :class="[
                'h-full rounded-full transition-all duration-200',
                metric.onTrack ? 'bg-wala-in' : 'bg-wala-primary',
              ]"
              :style="{ width: `${Math.min(100, Math.max(0, metric.pct))}%` }"
            />
          </div>

          <div class="flex items-center justify-between gap-2 font-mono text-xs text-wala-ink-muted tabular-nums">
            <span>Real: {{ formatCurrency(metric.actual) }}</span>
            <span>Meta: {{ formatCurrency(metric.target) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Invitación a proyectar (solo en desktop cuando no hay proyección) -->
    <div v-else-if="!mobileOnlyActive" class="p-4 sm:p-5 space-y-2.5">
      <span class="text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted block">
        Proyectado vs. Real
      </span>
      <p class="text-xs text-wala-ink-secondary leading-relaxed">
        Define metas de ventas, costo de ventas y gastos fijos para seguir tu cumplimiento durante {{ currentPeriodKey }}.
      </p>
      <button
        type="button"
        @click="$emit('open-projection')"
        class="min-h-[44px] px-3.5 rounded-xl border border-wala-system bg-wala-surface text-wala-system hover:bg-wala-system-soft text-xs font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
      >
        <StatsUpSquare class="w-4 h-4" stroke-width="1.8" />
        <span>Configurar proyección</span>
      </button>
    </div>

    <!-- 3. Retiros Personales del Dueño -->
    <div v-if="ownerDrawsSummary.count > 0" class="p-4 sm:p-5 space-y-2.5">
      <div class="flex items-start justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-wala-muted text-wala-ink-secondary text-xs font-semibold">
            No operativo
          </span>
          <h3 class="font-display text-sm font-bold text-wala-ink">
            Retiros Personales del Dueño ({{ ownerDrawsSummary.count }})
          </h3>
        </div>
        <span class="font-display text-base font-extrabold text-wala-ink tabular-nums shrink-0">
          {{ formatCurrency(ownerDrawsSummary.total) }}
        </span>
      </div>

      <p class="text-xs text-wala-ink-muted leading-relaxed">
        Efectivo retirado para uso personal. No reduce la Ganancia Neta, pero sí tu caja disponible.
      </p>

      <div
        v-if="netProfit > 0 && ownerDrawsSummary.total > netProfit"
        class="flex items-start gap-2 rounded-xl bg-wala-out-soft border border-wala-divider p-2.5 text-xs font-semibold text-wala-out"
      >
        <WarningTriangle class="w-4 h-4 shrink-0 mt-0.5" stroke-width="1.8" />
        <span>Tus retiros personales superaron la Ganancia Neta de este período.</span>
      </div>

      <button
        type="button"
        @click="showDraws = !showDraws"
        class="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-wala-ink-secondary hover:text-wala-ink transition-colors wala-focus rounded-lg"
      >
        <NavArrowDown
          :class="['w-4 h-4 transition-transform', showDraws ? 'rotate-180' : '']"
          stroke-width="1.8"
        />
        <span>{{ showDraws ? "Ocultar retiros" : "Ver detalle de retiros" }}</span>
      </button>

      <div
        v-if="showDraws"
        class="border-t border-wala-divider divide-y divide-wala-divider pt-1 wala-fade"
      >
        <div
          v-for="tx in ownerDrawsSummary.txs"
          :key="tx.uuid || tx.id"
          class="py-2 flex items-center justify-between gap-3 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-mono text-xs text-wala-ink-muted shrink-0 tabular-nums">
              {{ formatDate(tx.createdAt) }}
            </span>
            <span class="text-wala-ink font-medium truncate">
              {{ tx.description || "Retiro personal del dueño" }}
            </span>
          </div>
          <span class="font-mono font-semibold text-wala-ink tabular-nums shrink-0">
            {{ formatCurrency(tx.amount) }}
          </span>
        </div>
      </div>
    </div>

    <!-- 4. Riesgo de Liquidez CxC > 30 días -->
    <div v-if="overdueReceivablesRisk.count > 0" class="p-4 sm:p-5 space-y-2.5">
      <div class="flex items-start justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-wala-out-soft text-wala-out text-xs font-semibold">
            Riesgo de liquidez
          </span>
          <h3 class="font-display text-sm font-bold text-wala-ink">
            Cuentas por Cobrar vencidas (&gt;30 días)
          </h3>
        </div>
        <span class="font-display text-base font-extrabold text-wala-out tabular-nums shrink-0">
          {{ formatCurrency(overdueReceivablesRisk.total) }}
        </span>
      </div>

      <p class="text-xs text-wala-ink-muted leading-relaxed">
        Tienes {{ overdueReceivablesRisk.count }} venta{{ overdueReceivablesRisk.count === 1 ? "" : "s" }} al crédito con más de 30 días. Castiga las irrecuperables para no sobrestimar tu Ganancia Neta.
      </p>

      <router-link
        :to="`/business/${businessId}/accounts-receivable`"
        class="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-wala-out hover:underline wala-focus rounded-lg"
      >
        <span>Revisar cobranzas</span>
        <ArrowRight class="w-3.5 h-3.5" stroke-width="1.8" />
      </router-link>
    </div>

    <!-- 5. Guía rápida de inspección (solo desktop) -->
    <div
      v-if="!mobileOnlyActive"
      class="px-4 sm:px-5 py-3.5 bg-wala-paper flex items-center gap-2 text-xs text-wala-ink-muted"
    >
      <InfoCircle class="w-4 h-4 shrink-0 text-wala-ink-muted" stroke-width="1.8" />
      <span>Haz clic en cualquier línea de la izquierda para auditar subcategorías y movimientos.</span>
    </div>
  </section>
</template>

<script setup>
import { ref, computed } from "vue";
import {
  WarningTriangle,
  ArrowRight,
  StatsUpSquare,
  NavArrowDown,
  InfoCircle,
} from "@iconoir/vue";

const props = defineProps({
  mobileOnlyActive: {
    type: Boolean,
    default: false,
  },
  currentPeriodKey: {
    type: String,
    required: true,
  },
  uncostedCount: {
    type: Number,
    default: 0,
  },
  uncostedUnits: {
    type: Number,
    default: 0,
  },
  projectionComparison: {
    type: Array,
    default: null,
  },
  ownerDrawsSummary: {
    type: Object,
    required: true,
  },
  overdueReceivablesRisk: {
    type: Object,
    required: true,
  },
  netProfit: {
    type: Number,
    default: 0,
  },
  businessId: {
    type: [String, Number],
    default: "",
  },
  formatCurrency: {
    type: Function,
    required: true,
  },
  formatDate: {
    type: Function,
    required: true,
  },
});

defineEmits(["open-uncosted", "open-projection"]);

const showDraws = ref(false);

const hasAnyActiveBlock = computed(
  () =>
    props.uncostedCount > 0 ||
    Boolean(props.projectionComparison) ||
    props.ownerDrawsSummary.count > 0 ||
    props.overdueReceivablesRisk.count > 0,
);
</script>
