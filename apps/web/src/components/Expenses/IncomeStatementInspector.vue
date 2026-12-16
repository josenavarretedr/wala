<template>
  <div class="divide-y divide-wala-divider">
    <!-- Explicación educativa de la línea -->
    <div class="px-4 sm:px-5 py-3.5 bg-wala-surface">
      <p class="text-xs sm:text-sm text-wala-ink-secondary leading-relaxed">
        {{ lineMeta.description }}
      </p>
    </div>

    <!-- Bloques especiales para Costo de Ventas (cogs) -->
    <template v-if="lineKey === 'cogs'">
      <!-- Alerta compacta de productos sin costear -->
      <div
        v-if="uncostedCount > 0"
        class="px-4 sm:px-5 py-3.5 bg-wala-highlight/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div class="flex items-start gap-2 min-w-0">
          <WarningTriangle
            class="w-4 h-4 text-wala-primary shrink-0 mt-0.5"
            stroke-width="1.8"
          />
          <p class="text-xs font-semibold text-wala-ink leading-snug">
            Falta costo en {{ uncostedCount }} producto{{ uncostedCount > 1 ? "s" : "" }}
            ({{ uncostedUnits }} u. vendidas).
          </p>
        </div>
        <button
          type="button"
          @click="$emit('open-uncosted')"
          class="bg-wala-ink hover:bg-wala-ink/90 text-white text-xs font-semibold rounded-lg px-3 min-h-[36px] inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto transition-colors wala-focus"
        >
          <span>Actualizar costos</span>
          <ArrowRight class="w-3.5 h-3.5" stroke-width="1.8" />
        </button>
      </div>

      <!-- Comparativa Devengado vs. Flujo de Caja -->
      <div class="px-4 sm:px-5 py-4 space-y-3">
        <div class="bg-wala-paper border border-wala-divider rounded-xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-wala-divider flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <InfoCircle class="w-4 h-4 text-wala-system shrink-0" stroke-width="1.8" />
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink">
                Devengado vs. Flujo de Caja
              </span>
            </div>
            <button
              type="button"
              @click="showAccountingNote = !showAccountingNote"
              class="text-xs font-semibold text-wala-system hover:underline min-h-[32px] wala-focus rounded"
            >
              {{ showAccountingNote ? "Ocultar nota" : "Nota contable" }}
            </button>
          </div>

          <div class="grid grid-cols-2 divide-x divide-wala-divider">
            <div class="p-3.5 space-y-1 min-w-0">
              <span class="text-xs font-medium text-wala-ink-muted block">
                Costo de lo vendido (Devengado)
              </span>
              <strong class="font-display text-sm sm:text-base font-extrabold text-wala-out tabular-nums block">
                {{ formatCurrency(cogsMaterials) }}
              </strong>
              <p class="text-xs text-wala-ink-muted leading-snug">
                Insumos de los productos entregados.
              </p>
            </div>
            <div class="p-3.5 space-y-1 min-w-0">
              <span class="text-xs font-medium text-wala-ink-muted block">
                Compras físicas de insumos
              </span>
              <strong class="font-display text-sm sm:text-base font-extrabold text-wala-ink tabular-nums block">
                {{ formatCurrency(comprasBrutasInsumos) }}
              </strong>
              <p class="text-xs text-wala-ink-muted leading-snug">
                Egresos reales por compras del período.
              </p>
            </div>
          </div>

          <div
            v-if="showAccountingNote"
            class="px-3.5 py-2.5 border-t border-wala-divider bg-wala-surface text-xs text-wala-ink-secondary leading-relaxed wala-fade"
          >
            Compraste <strong class="text-wala-ink tabular-nums">{{ formatCurrency(comprasBrutasInsumos) }}</strong>
            en materiales, pero el Estado de Resultados solo descuenta los
            <strong class="text-wala-out tabular-nums">{{ formatCurrency(cogsMaterials) }}</strong>
            consumidos en lo vendido. La diferencia permanece en almacén como activo.
          </div>
        </div>

        <!-- Selector plano de 3 pestañas (Insumos | MOD | CIF) -->
        <div
          role="tablist"
          aria-label="Componentes del costo de ventas"
          class="bg-wala-paper border border-wala-divider rounded-xl p-1 grid grid-cols-3 gap-1"
        >
          <button
            v-for="tab in cogsTabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeCogsTab === tab.key"
            @click="$emit('update:activeCogsTab', tab.key)"
            :class="[
              'min-h-[36px] px-2 rounded-lg text-xs transition-colors wala-focus truncate',
              activeCogsTab === tab.key
                ? 'bg-wala-ink text-white font-semibold'
                : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
            ]"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <!-- Movimientos de la pestaña activa de Costo de Ventas -->
      <div v-if="activeCogsSub">
        <div class="px-4 sm:px-5 py-3 bg-wala-paper flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h4 class="font-display text-xs sm:text-sm font-bold text-wala-ink truncate">
              {{ activeCogsSub.name }}
            </h4>
            <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
              {{ activeCogsSub.txs.length }} reg.
            </span>
          </div>
          <span class="font-display text-sm sm:text-base font-extrabold text-wala-out tabular-nums shrink-0">
            {{ formatCurrency(activeCogsSub.amount) }}
          </span>
        </div>

        <div
          v-if="activeCogsSub.txs.length === 0"
          class="px-4 sm:px-5 py-6 text-xs text-wala-ink-muted"
        >
          No se registraron movimientos en este componente.
        </div>

        <div v-else class="divide-y divide-wala-divider">
          <div
            v-for="t in activeCogsSub.txs"
            :key="t.uuid"
            class="px-4 sm:px-5 py-3 flex items-start justify-between gap-3"
          >
            <div class="min-w-0 flex-1">
              <p class="text-xs sm:text-sm font-medium text-wala-ink break-words">
                {{ t.description }}
              </p>
              <p v-if="t.detail" class="text-xs text-wala-ink-muted mt-0.5 leading-snug">
                {{ t.detail }}
              </p>
            </div>
            <span class="font-mono text-xs sm:text-sm font-semibold text-wala-out tabular-nums shrink-0">
              {{ formatCurrency(t.amount) }}
            </span>
          </div>
        </div>
      </div>
    </template>

    <!-- Desglose estándar de subcategorías y movimientos (otras líneas) -->
    <template v-else>
      <div class="px-4 sm:px-5 py-2.5 bg-wala-paper flex items-center justify-between gap-2">
        <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
          Desglose por Subcategorías
        </span>
        <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
          {{ subcategories.length }} {{ subcategories.length === 1 ? "grupo" : "grupos" }}
        </span>
      </div>

      <div
        v-if="subcategories.length === 0"
        class="px-4 sm:px-5 py-8 text-xs sm:text-sm text-wala-ink-muted text-center"
      >
        {{ lineMeta.emptyMessage }}
      </div>

      <div v-else class="divide-y divide-wala-divider">
        <div v-for="sub in subcategories" :key="sub.key">
          <button
            type="button"
            @click="$emit('toggle-subcategory', lineKey, sub.key)"
            :aria-expanded="activeSubcategoryKey === sub.key"
            class="w-full px-4 sm:px-5 py-3.5 min-h-[44px] flex items-center justify-between gap-3 text-left hover:bg-wala-paper transition-colors wala-focus"
          >
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
              <span class="w-6 h-6 rounded-md bg-wala-paper border border-wala-divider flex items-center justify-center text-wala-ink-secondary shrink-0">
                <Minus v-if="activeSubcategoryKey === sub.key" class="w-3.5 h-3.5" stroke-width="1.8" />
                <Plus v-else class="w-3.5 h-3.5" stroke-width="1.8" />
              </span>
              <div class="min-w-0 flex-1">
                <span class="text-xs sm:text-sm font-semibold text-wala-ink block truncate">
                  {{ sub.name }}
                </span>
                <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                  {{ sub.txs.length }} mov.
                </span>
              </div>
            </div>
            <span
              :class="[
                'font-display text-xs sm:text-sm font-bold tabular-nums shrink-0',
                lineMeta.isIncome ? 'text-wala-in' : 'text-wala-ink',
              ]"
            >
              {{ formatCurrency(sub.amount) }}
            </span>
          </button>

          <!-- Movimientos abiertos de la subcategoría -->
          <div
            v-if="activeSubcategoryKey === sub.key"
            class="bg-wala-paper/70 border-t border-wala-divider divide-y divide-wala-divider wala-fade"
          >
            <div
              v-if="sub.txs.length === 0"
              class="px-4 sm:px-5 py-3 text-xs text-wala-ink-muted"
            >
              No se registraron movimientos en este concepto.
            </div>
            <div
              v-else
              v-for="t in sub.txs"
              :key="t.uuid"
              class="px-4 sm:px-5 py-2.5 flex items-start justify-between gap-3"
            >
              <div class="min-w-0 flex-1">
                <p class="text-xs sm:text-sm font-medium text-wala-ink break-words">
                  {{ t.description }}
                </p>
                <p v-if="t.detail" class="text-xs text-wala-ink-muted mt-0.5 leading-snug">
                  {{ t.detail }}
                </p>
              </div>
              <span
                :class="[
                  'font-mono text-xs sm:text-sm font-semibold tabular-nums shrink-0',
                  lineMeta.isIncome ? 'text-wala-in' : 'text-wala-ink-secondary',
                ]"
              >
                {{ formatCurrency(t.amount) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import {
  WarningTriangle,
  ArrowRight,
  InfoCircle,
  Plus,
  Minus,
} from "@iconoir/vue";

const props = defineProps({
  lineKey: {
    type: String,
    required: true,
  },
  lineMeta: {
    type: Object,
    required: true,
  },
  subcategories: {
    type: Array,
    default: () => [],
  },
  activeSubcategoryKey: {
    type: String,
    default: null,
  },
  activeCogsTab: {
    type: String,
    default: "cogs_materials",
  },
  cogsMaterials: {
    type: Number,
    default: 0,
  },
  comprasBrutasInsumos: {
    type: Number,
    default: 0,
  },
  uncostedCount: {
    type: Number,
    default: 0,
  },
  uncostedUnits: {
    type: Number,
    default: 0,
  },
  formatCurrency: {
    type: Function,
    required: true,
  },
});

defineEmits(["toggle-subcategory", "update:activeCogsTab", "open-uncosted"]);

const showAccountingNote = ref(false);

const cogsTabs = [
  { key: "cogs_materials", label: "Insumos" },
  { key: "cogs_labor", label: "MOD" },
  { key: "cogs_cif", label: "CIF" },
];

const activeCogsSub = computed(() =>
  props.subcategories.find((sub) => sub.key === props.activeCogsTab) ||
  props.subcategories[0] ||
  null,
);
</script>
