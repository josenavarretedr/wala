<template>
  <div
    tabindex="0"
    role="button"
    @click="handleClick"
    @keydown.enter.self="handleClick"
    @keydown.space.self.prevent="handleClick"
    class="h-full flex flex-col justify-between bg-wala-surface border border-wala-divider hover:border-wala-ink/35 rounded-xl p-4 transition-colors cursor-pointer wala-focus"
  >
    <!-- Fila superior: Nombre, Precio/Costo y flecha -->
    <div class="flex items-start justify-between gap-3">
      <h3
        class="font-display text-base font-bold text-wala-ink leading-snug line-clamp-2 flex-1 min-w-0"
      >
        {{ product.description }}
      </h3>

      <div class="flex items-center gap-2 shrink-0">
        <!-- Precio de Venta (productos vendibles) -->
        <span
          v-if="productType !== 'RAW_MATERIAL'"
          class="font-display text-base font-extrabold text-wala-ink tabular-nums whitespace-nowrap"
        >
          S/ {{ formatPrice(product.price) }}
        </span>

        <!-- Costo (solo para RAW_MATERIAL) -->
        <div v-else class="flex items-baseline gap-1.5 whitespace-nowrap">
          <span class="text-xs font-medium text-wala-ink-muted">Costo</span>
          <span
            class="font-display text-base font-extrabold text-wala-ink-secondary tabular-nums whitespace-nowrap"
          >
            S/ {{ formatPrice(product.cost) }}
          </span>
        </div>

        <NavArrowRight
          class="w-4 h-4 text-wala-ink-muted shrink-0"
          stroke-width="1.8"
        />
      </div>
    </div>

    <!-- Fila inferior: Metadatos compactos y estado de costeo/margen -->
    <div class="flex items-center justify-between gap-2 mt-3">
      <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
        <!-- Pill 1: Tipo de producto -->
        <span
          class="h-6 px-2 rounded-lg text-xs font-medium bg-wala-paper border border-wala-divider text-wala-ink-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <component
            :is="productTypeIcon"
            class="w-3.5 h-3.5 shrink-0 text-wala-ink-muted"
            stroke-width="1.8"
          />
          <span>{{ productTypeLabel }}</span>
        </span>

        <!-- Pill 2: Stock (solo si controla stock y no es servicio) -->
        <span
          v-if="showStockBadge"
          class="h-6 px-2 rounded-lg text-xs font-semibold tabular-nums inline-flex items-center whitespace-nowrap truncate"
          :class="stockBadgeClass"
        >
          {{ stockBadgeLabel }}
        </span>
      </div>

      <!-- Derecha: Acción compacta de costeo o indicador tipográfico de margen -->
      <button
        v-if="needsCosting"
        type="button"
        @click.stop="goToEconomicInfo"
        class="h-6 px-2 rounded-md bg-wala-highlight hover:bg-wala-muted text-wala-ink text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors wala-focus"
      >
        Sin costeo →
      </button>

      <span
        v-else-if="marginInfo"
        class="font-mono text-xs tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        :class="marginTextClass"
      >
        <span
          class="w-1.5 h-1.5 rounded-full shrink-0"
          :class="marginDotClass"
          aria-hidden="true"
        ></span>
        Margen {{ marginInfo.roundedPct }}%
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import {
  Box,
  NavArrowRight,
  Package,
  ShoppingBag,
  Suitcase,
} from "@iconoir/vue";
import { useBusinessStore } from "@/stores/businessStore";
import { evaluateMargin } from "@/utils/presentationMath";

// Props
const props = defineProps({
  product: {
    type: Object,
    required: true,
    validator: (value) => {
      return (
        value &&
        typeof value === "object" &&
        "uuid" in value &&
        "description" in value
      );
    },
  },
});

// Emits
const emit = defineEmits(["click"]);
const router = useRouter();
const route = useRoute();
const businessStore = useBusinessStore();

// Tipo de producto
const productType = computed(() => props.product.type || "MERCH");

const productTypeLabel = computed(() => {
  const labels = {
    MERCH: "Mercadería",
    PRODUCT: "Producto",
    RAW_MATERIAL: "Insumo",
    SERVICE: "Servicio",
  };
  return labels[productType.value] || "Mercadería";
});

const productTypeIcon = computed(() => {
  const icons = {
    MERCH: ShoppingBag,
    PRODUCT: Box,
    RAW_MATERIAL: Package,
    SERVICE: Suitcase,
  };
  return icons[productType.value] || ShoppingBag;
});

// Costeo y Margen
const needsCosting = computed(() => {
  if (productType.value === "RAW_MATERIAL") return false;
  if (Number(props.product.cost || 0) > 0) return false;
  const cs = props.product.costStructure;
  if (
    cs &&
    (Number(cs.materials || 0) > 0 ||
      Number(cs.mod || 0) > 0 ||
      Number(cs.labor || 0) > 0 ||
      Number(cs.cif || 0) > 0 ||
      Number(cs.total || 0) > 0)
  ) {
    return false;
  }
  return true;
});

const effectiveCost = computed(() => {
  const directCost = Number(props.product.cost || 0);
  if (directCost > 0) return directCost;
  const cs = props.product.costStructure;
  if (!cs) return 0;
  if (Number(cs.total || 0) > 0) return Number(cs.total);
  const sum =
    Number(cs.materials || 0) +
    Number(cs.mod || 0) +
    Number(cs.labor || 0) +
    Number(cs.cif || 0) +
    Number(cs.overhead || 0);
  return sum > 0 ? sum : 0;
});

const minMarginPct = computed(() => {
  const cfg = businessStore.business?.settings?.config?.pricing?.minMarginPct;
  return cfg !== null && cfg !== undefined && !isNaN(Number(cfg))
    ? Number(cfg)
    : 20;
});

const marginInfo = computed(() => {
  if (productType.value === "RAW_MATERIAL") return null;
  if (needsCosting.value) return null;
  const price = Number(props.product.price || 0);
  const cost = effectiveCost.value;
  if (cost <= 0 || price <= 0) return null;

  const evalResult = evaluateMargin({
    netPrice: price,
    baseCost: cost,
    factor: 1,
    minMarginPct: minMarginPct.value,
  });

  return {
    ...evalResult,
    roundedPct: Math.round(evalResult.marginPct),
  };
});

const marginDotClass = computed(() => {
  if (!marginInfo.value) return "";
  const pct = marginInfo.value.roundedPct;
  if (pct <= 0) return "bg-wala-out";
  if (pct < 20) return "bg-wala-primary";
  return "bg-wala-in";
});

const marginTextClass = computed(() => {
  if (!marginInfo.value) return "";
  const pct = marginInfo.value.roundedPct;
  if (pct <= 0) return "text-wala-out font-semibold";
  if (pct < 20) return "text-wala-ink-secondary font-medium";
  return "text-wala-in font-medium";
});

function goToEconomicInfo() {
  const businessId = route.params.businessId || businessStore.business?.id;
  if (!businessId || !props.product.uuid) return;
  router.push({
    name: "InventoryEditProductEconomicInfo",
    params: { businessId, productId: props.product.uuid },
  });
}

// Unidad y Stock
const unitLabelShort = computed(() => {
  const unit = props.product.unit || "uni";
  const units = {
    uni: "uni",
    kg: "Kg",
    g: "g",
    lt: "L",
    l: "L",
    ml: "ml",
    m: "m",
    cm: "cm",
    porcion: "Porc.",
    caja: "Caja",
    paquete: "Paq",
  };
  return units[unit] || unit;
});

const showStockBadge = computed(
  () => Boolean(props.product.trackStock) && productType.value !== "SERVICE"
);

const effectiveStock = computed(() => {
  const raw =
    props.product.hasVariants && props.product.stockSummary
      ? Number(props.product.stockSummary.totalStock ?? props.product.stock ?? 0)
      : Number(props.product.stock || 0);
  return Number.isFinite(raw) ? raw : 0;
});

const stockStatus = computed(() => {
  const stock = effectiveStock.value;
  if (stock <= 0) return "out";
  const threshold = props.product.safetyStock ?? props.product.minStock;
  if (
    threshold !== null &&
    threshold !== undefined &&
    threshold !== "" &&
    stock <= Number(threshold)
  ) {
    return "low";
  }
  return "normal";
});

const stockBadgeClass = computed(() => {
  const classes = {
    out: "bg-wala-out-soft text-wala-out",
    low: "bg-wala-highlight text-wala-ink",
    normal: "bg-wala-system-soft text-wala-system",
  };
  return classes[stockStatus.value];
});

const stockBadgeLabel = computed(() => {
  if (stockStatus.value === "out") {
    return `Sin stock · 0 ${unitLabelShort.value}`;
  }
  return `${effectiveStock.value} ${unitLabelShort.value}`;
});

// Methods
function handleClick() {
  emit("click", props.product);
}

function formatPrice(price) {
  if (!price && price !== 0) return "0.00";
  return Number(price).toFixed(2);
}
</script>
