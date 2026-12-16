<template>
  <!-- Product Economic Information - Utilidad Editorial -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 space-y-4"
  >
    <!-- Header del bloque -->
    <div class="flex items-center justify-between gap-2 pb-3 border-b border-wala-divider">
      <div class="flex items-center gap-2">
        <Calculator class="w-4 h-4 text-wala-system" />
        <span class="font-display text-base font-bold text-wala-ink"
          >Información Económica</span
        >
      </div>

      <!-- Botón de edición -->
      <router-link
        :to="editEconomicInfoRoute"
        class="p-2 bg-wala-paper hover:bg-wala-in-soft rounded-lg border border-wala-divider text-wala-ink-secondary hover:text-wala-in transition-colors wala-focus"
        title="Editar precios y costos"
      >
        <EditPencil class="w-4 h-4" />
      </router-link>
    </div>

    <!-- Badge de Margen -->
    <div
      v-if="hasCostData && productType !== 'RAW_MATERIAL'"
      class="flex flex-wrap gap-2"
    >
      <div
        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border"
        :class="saleMarginStatus.bgClass"
        :title="saleMarginStatus.description"
      >
        <Coins class="w-3.5 h-3.5" />
        <span>{{ saleMarginPercentage }}% Margen</span>
        <span class="opacity-60">•</span>
        <span>{{ saleMarginStatus.label }}</span>
      </div>
    </div>

    <!-- Presentaciones Configuradas -->
    <div
      v-if="productData?.hasPresentations && productData?.presentations?.length > 0"
      class="pt-3 border-t border-wala-divider space-y-2"
    >
      <div class="flex items-center justify-between text-xs font-semibold text-wala-ink">
        <span>Empaques / Presentaciones ({{ productData.presentations.length }})</span>
        <span class="text-xs text-wala-ink-muted font-normal">
          {{ productType === 'RAW_MATERIAL' ? 'Costo ref. por empaque' : 'PVP / Uso por empaque' }}
        </span>
      </div>
      <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper">
        <div
          v-for="pres in productData.presentations"
          :key="pres.id"
          class="flex items-center justify-between p-2.5 text-xs tabular-nums"
        >
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-semibold text-wala-ink">{{ pres.name }}</span>
            <span class="text-xs bg-wala-system-soft text-wala-system px-2 py-0.5 rounded-full font-semibold">
              x{{ pres.factor }} {{ productData.unit || 'uni' }}
            </span>
            <span
              v-if="productType !== 'RAW_MATERIAL' && Array.isArray(pres.usage) && pres.usage.length === 1"
              class="text-[11px] bg-wala-quote text-wala-ink-secondary px-2 py-0.5 rounded-full border border-wala-divider"
            >
              {{ pres.usage[0] === 'buy' ? 'Solo compra' : 'Solo venta' }}
            </span>
          </div>
          <div class="text-right">
            <template v-if="productType === 'RAW_MATERIAL' || (Array.isArray(pres.usage) && !pres.usage.includes('sell'))">
              <span class="font-bold text-wala-out">
                S/ {{ ((Number(cost) || 0) * Number(pres.factor || 1)).toFixed(2) }}
              </span>
              <span class="text-xs text-wala-ink-muted block">
                Costo: S/ {{ Number(cost || 0).toFixed(2) }}/{{ productData.unit || 'uni' }}
              </span>
            </template>
            <template v-else>
              <span class="font-bold text-wala-ink">S/ {{ Number(pres.price || 0).toFixed(2) }}</span>
              <span class="text-xs text-wala-ink-muted block">
                S/ {{ (Number(pres.price || 0) / Number(pres.factor || 1)).toFixed(2) }}/{{ productData.unit || 'uni' }}
              </span>
            </template>
          </div>
        </div>
      </div>
    </div>

    <!-- Grid de Información Financiera con divisor -->
    <div
      :class="[
        'grid grid-cols-1 divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper',
      ]"
    >
      <!-- Precio de Venta (NO mostrar para RAW_MATERIAL) -->
      <div
        v-if="productType !== 'RAW_MATERIAL'"
        class="p-3.5 flex items-center justify-between gap-3 tabular-nums"
      >
        <div class="flex items-center gap-2">
          <GraphUp class="w-4 h-4 text-wala-in shrink-0" />
          <span class="text-xs font-semibold text-wala-in"
            >Precio actual de venta</span
          >
        </div>
        <p class="font-display text-lg font-extrabold text-wala-ink">
          S/ {{ formatPrice(price) }}
        </p>
      </div>

      <!-- Costo -->
      <div class="p-3.5 flex items-center justify-between gap-3 tabular-nums">
        <div class="flex items-center gap-2">
          <Coins class="w-4 h-4 text-wala-out shrink-0" />
          <span class="text-xs font-semibold text-wala-out">
            {{
              productType === "RAW_MATERIAL"
                ? "Costo de compra"
                : `Costo por ${unitLabelShort}`
            }}
          </span>
        </div>
        <p v-if="cost" class="font-display text-lg font-extrabold text-wala-ink">
          S/ {{ formatPrice(cost) }}
        </p>
        <p v-else class="text-xs font-medium text-wala-ink-muted">No registrado</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useProductMetricsStore } from "@/stores/Inventory/productMetricsStore";
import { useRoute } from "vue-router";
import { EditPencil, Calculator, Coins, GraphUp } from "@iconoir/vue";
import { getUnitShortLabel } from "@/constants/presentations";

const route = useRoute();

// Props
const props = defineProps({
  price: {
    type: Number,
    default: 0,
  },
  cost: {
    type: Number,
    default: null,
  },
  unit: {
    type: String,
    default: "uni",
  },
  productType: {
    type: String,
    default: "MERCH",
    validator: (value) =>
      ["MERCH", "PRODUCT", "RAW_MATERIAL", "SERVICE"].includes(value),
  },
  productId: {
    type: String,
    default: "",
  },
  productData: {
    type: Object,
    default: null,
  },
});

const metricsStore = useProductMetricsStore();

// ==========================================
// COMPUTED: Validación de datos
// ==========================================
const hasCostData = computed(() => {
  return props.cost !== null && props.cost !== undefined && props.cost > 0;
});

const editEconomicInfoRoute = computed(() => {
  return {
    name: "InventoryEditProductEconomicInfo",
    params: {
      businessId: route.params.businessId,
      productId: props.productId || route.params.productId,
    },
  };
});

// ==========================================
// COMPUTED: Cálculos de margen
// ==========================================
const marginAmount = computed(() => {
  if (!hasCostData.value || !props.price) return "0.00";
  const margin = props.price - props.cost;
  return margin.toFixed(2);
});

const marginPercentage = computed(() => {
  if (!hasCostData.value || !props.price) return "0.00";
  const margin = ((props.price - props.cost) / props.cost) * 100;
  return margin.toFixed(2);
});

// ==========================================
// COMPUTED: Estado de rentabilidad (usando store)
// ==========================================
const profitabilityStatus = computed(() => {
  if (!hasCostData.value) {
    return metricsStore.getProfitabilityStatus(null);
  }
  return metricsStore.getProfitabilityStatus(
    parseFloat(marginPercentage.value),
  );
});

// ==========================================
// COMPUTED: Rentabilidad de Venta (margen sobre precio de venta)
// ==========================================
const saleMarginPercentage = computed(() => {
  if (!hasCostData.value || !props.price) return "0.00";
  const margin = ((props.price - props.cost) / props.price) * 100;
  return margin.toFixed(2);
});

const saleMarginStatus = computed(() => {
  if (!hasCostData.value) {
    return metricsStore.getSaleMarginStatus(null);
  }
  return metricsStore.getSaleMarginStatus(
    parseFloat(saleMarginPercentage.value),
  );
});

// ==========================================
// METHODS: Formateo
// ==========================================
const formatPrice = (price) => {
  if (!price && price !== 0) return "0.00";
  return Number(price).toFixed(2);
};

const unitLabelShort = computed(() => {
  return getUnitShortLabel(props.unit);
});
</script>
