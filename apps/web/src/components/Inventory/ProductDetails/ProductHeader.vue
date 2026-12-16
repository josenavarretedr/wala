<template>
  <!-- Product Header - Encabezado Editorial -->
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 relative"
  >
    <!-- Contenido principal -->
    <div class="relative">
      <!-- Botón de edición (esquina superior derecha) -->
      <div class="absolute top-0 right-0 flex gap-2">
        <router-link
          :to="editGeneralInfoRoute"
          class="p-2 bg-wala-paper hover:bg-wala-system-soft rounded-lg border border-wala-divider text-wala-ink-secondary hover:text-wala-system transition-colors wala-focus"
          title="Editar información general"
        >
          <EditPencil class="w-4 h-4" />
        </router-link>
      </div>

      <!-- Nombre del Producto -->
      <div class="pr-14 mb-3">
        <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink leading-tight">
          {{ description || "Sin descripción" }}
        </h1>
      </div>

      <!-- Subtítulo: Stock actual y Rotación (PRIORITARIO) -->
      <div class="flex flex-wrap items-center gap-2 mb-3 text-sm text-wala-ink-secondary tabular-nums">
        <!-- Stock actual -->
        <div
          :key="`stock-${stock}`"
          class="inline-flex items-center gap-1.5"
          v-if="props.trackStock"
        >
          <BoxIso class="w-4 h-4 text-wala-system" />
          <span class="font-bold text-wala-ink"
            >{{ stock }} {{ unitLabelShort }}</span
          >
          <span class="text-wala-ink-muted">en stock</span>
          <span
            v-if="stockInPresentationsText"
            class="text-xs bg-wala-system-soft text-wala-system px-2 py-0.5 rounded-full font-semibold"
          >
            ({{ stockInPresentationsText }})
          </span>
        </div>

        <!-- Separador -->
        <span class="text-wala-divider" v-if="props.trackStock">•</span>

        <!-- Rotación -->
        <div
          v-if="rotationInfo.hasEnoughData"
          class="inline-flex items-center gap-1.5"
        >
          <Refresh class="w-4 h-4 text-wala-system" />
          <span class="font-semibold text-wala-ink"
            >{{ rotationInfo.days }} día(s)</span
          >
          <span class="text-wala-ink-muted">de rotación</span>
        </div>
        <div v-else class="inline-flex items-center gap-1.5 text-wala-ink-muted">
          <InfoCircle class="w-4 h-4" />
          <span class="text-xs">{{ rotationInfo.message }}</span>
        </div>
      </div>

      <!-- Badges de Configuración -->
      <div class="flex flex-wrap gap-2 mb-3">
        <!-- Badge: Tipo de Producto -->
        <div
          :key="`badge-${productType}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
          :class="productTypeBadgeClass"
        >
          <component :is="productTypeIcon" class="w-3.5 h-3.5" />
          <span>{{ productTypeLabel }}</span>
        </div>

        <!-- Badge: Unidad de Medida -->
        <div
          :key="`unit-${unit}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-wala-paper text-wala-ink border border-wala-divider"
        >
          <Calculator class="w-3.5 h-3.5 text-wala-ink-muted" />
          <span>{{ unitLabelShort }}</span>
        </div>

        <!-- Badge: Control de Stock -->
        <div
          v-if="props.trackStock"
          :key="`track-${trackStock}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
          :class="trackStockBadgeClass"
        >
          <component :is="trackStockIcon" class="w-3.5 h-3.5" />
          <span>{{ trackStockLabelShort }}</span>
        </div>

        <div
          v-if="hasVariantsConfigured"
          :key="`variants-${totalVariants}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider"
        >
          <List class="w-3.5 h-3.5 text-wala-system" />
          <span>{{ variantsBadgeLabel }}</span>
        </div>

        <!-- Badge: Vencimiento -->
        <div
          v-if="props.isPerishable"
          :key="`expiration-${props.expirationDate || 'none'}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
          :class="expirationBadgeClass"
        >
          <component :is="expirationBadgeIcon" class="w-3.5 h-3.5" />
          <span>{{ expirationBadgeLabel }}</span>
        </div>

        <!-- Badge: Clasificación IA -->
        <div
          v-if="classification && classification.category"
          :key="`classification-${classification.category}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
          :class="classificationBadgeClass"
        >
          <Bookmark class="w-3.5 h-3.5" />
          <span>{{ classificationLabel }}</span>
        </div>
      </div>

      <!-- Última actualización -->
      <div
        v-if="lastUpdate.date"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-wala-paper rounded-lg border border-wala-divider text-xs text-wala-ink-secondary"
      >
        <Clock class="w-3.5 h-3.5 text-wala-ink-muted" />
        <span>
          <span class="font-medium text-wala-ink">{{ lastUpdateTypeLabel }}:</span>
          {{ lastUpdate.relativeTime }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import {
  EditPencil,
  BoxIso,
  Refresh,
  InfoCircle,
  Calculator,
  List,
  Clock,
  ShoppingBag,
  Package,
  Suitcase,
  ClipboardCheck,
  TaskList,
  Calendar,
  WarningCircle,
  Check,
  Bookmark,
} from "@iconoir/vue";
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useProductMetricsStore } from "@/stores/Inventory/productMetricsStore";
import { describeStockInPresentations } from "@/utils/presentationMath";
import { getUnitShortLabel } from "@/constants/presentations";

// Props
const props = defineProps({
  description: {
    type: String,
    default: "",
  },
  stock: {
    type: Number,
    default: 0,
  },
  productId: {
    type: String,
    required: true,
  },
  productType: {
    type: String,
    default: "MERCH",
    validator: (value) =>
      ["MERCH", "PRODUCT", "RAW_MATERIAL", "SERVICE"].includes(value),
  },
  trackStock: {
    type: Boolean,
    default: false,
  },
  isPerishable: {
    type: Boolean,
    default: false,
  },
  expirationDate: {
    type: String,
    default: null,
  },
  unit: {
    type: String,
    default: "uni",
  },
  stockLog: {
    type: Array,
    default: () => [],
  },
  classification: {
    type: Object,
    default: null,
  },
  price: {
    type: Number,
    default: 0,
  },
  cost: {
    type: Number,
    default: null,
  },
  minStock: {
    type: Number,
    default: null,
  },
  hasVariants: {
    type: Boolean,
    default: false,
  },
  totalVariants: {
    type: Number,
    default: 0,
  },
  combineVariantAttributes: {
    type: Boolean,
    default: false,
  },
  productData: {
    type: Object,
    default: null,
  },
});

// Debug: Observar cambios en props
watch(
  () => [
    props.stock,
    props.stockLog?.length,
    props.trackStock,
    props.productType,
  ],
  ([newStock, newLogLength, newTrackStock, newType]) => {
    console.log("🔄 [ProductHeader] Props actualizados:", {
      stock: newStock,
      stockLogLength: newLogLength,
      trackStock: newTrackStock,
      productType: newType,
    });
  },
  { deep: true },
);

// Debug específico para productType
watch(
  () => props.productType,
  (newType, oldType) => {
    console.log("🎨 [ProductHeader] ProductType cambió:", {
      anterior: oldType,
      nuevo: newType,
      badgeClass: productTypeBadgeClass.value,
    });
  },
);

const route = useRoute();
const metricsStore = useProductMetricsStore();

// ==========================================
// COMPUTED: Router links para edición
// ==========================================
const editGeneralInfoRoute = computed(() => {
  return {
    name: "InventoryEditProductGeneralInfo",
    params: {
      businessId: route.params.businessId,
      productId: props.productId,
    },
    state: {
      description: props.description,
      type: props.productType,
      unit: props.unit,
      trackStock: props.trackStock,
      isPerishable: props.isPerishable,
      expirationDate: props.expirationDate || null,
      hasPresentations: Boolean(props.productData?.hasPresentations),
      presentations: Array.isArray(props.productData?.presentations)
        ? props.productData.presentations
        : [],
    },
  };
});

const editEconomicInfoRoute = computed(() => {
  return {
    name: "InventoryEditProductEconomicInfo",
    params: {
      businessId: route.params.businessId,
      productId: props.productId,
    },
    state: {
      description: props.description,
      type: props.productType,
      price: props.price ?? 0,
      cost: props.cost ?? null,
    },
  };
});

const inventoryCountRoute = computed(() => {
  return {
    name: "InventoryCount",
    params: {
      businessId: route.params.businessId,
      productId: props.productId,
    },
    state: {
      description: props.description,
      stock: props.stock,
      unit: props.unit,
      minStock: props.minStock ?? null,
      type: props.productType,
    },
  };
});

// ==========================================
// COMPUTED: Métricas del producto
// ==========================================
const lastUpdate = computed(() => {
  return metricsStore.getLastUpdate(props.stockLog);
});

const rotationInfo = computed(() => {
  return metricsStore.getRotationDays(props.stockLog);
});

const lastUpdateTypeLabel = computed(() => {
  const types = {
    sell: "Última venta",
    buy: "Última compra",
    adjust: "Último ajuste",
    count: "Último conteo",
    return: "Última devolución",
    none: "Sin movimientos",
  };
  return types[lastUpdate.value.type] || "Última actualización";
});

// ==========================================
// COMPUTED: Badges del tipo de producto
// ==========================================
const productTypeLabel = computed(() => {
  const labels = {
    MERCH: "Mercadería",
    PRODUCT: "Producto",
    RAW_MATERIAL: "Insumo",
    SERVICE: "Servicio",
  };
  return labels[props.productType] || "Mercadería";
});

const productTypeBadgeClass = computed(() => {
  const classes = {
    MERCH: "bg-wala-in-soft text-wala-in border border-wala-in/25",
    PRODUCT: "bg-wala-system-soft text-wala-system border border-wala-system/25",
    RAW_MATERIAL: "bg-wala-highlight text-wala-ink border border-wala-divider",
    SERVICE: "bg-wala-muted text-wala-ink-secondary border border-wala-divider",
  };
  return classes[props.productType] || classes.MERCH;
});

const productTypeIcon = computed(() => {
  const icons = {
    MERCH: ShoppingBag,
    PRODUCT: Package,
    RAW_MATERIAL: BoxIso,
    SERVICE: Suitcase,
  };
  return icons[props.productType] || icons.MERCH;
});

// ==========================================
// COMPUTED: TrackStock badge
// ==========================================
const trackStockLabelShort = computed(() => {
  return props.trackStock ? "Stock Activo" : "Sin Stock";
});

const trackStockBadgeClass = computed(() => {
  return props.trackStock
    ? "bg-wala-system-soft text-wala-system border border-wala-system/25"
    : "bg-wala-muted text-wala-ink-secondary border border-wala-divider";
});

const trackStockIcon = computed(() => {
  return props.trackStock ? ClipboardCheck : TaskList;
});

const hasVariantsConfigured = computed(() => {
  return Boolean(props.hasVariants) || Number(props.totalVariants || 0) > 0;
});

const variantsBadgeLabel = computed(() => {
  const total = Number(props.totalVariants || 0);
  const isCombined = Boolean(props.combineVariantAttributes);
  return `${total} variante${total === 1 ? "" : "s"}${isCombined ? " · Comb." : ""}`;
});

// ==========================================
// COMPUTED: Vencimiento
// ==========================================
const parseLocalDate = (dateString) => {
  if (!dateString || typeof dateString !== "string") return null;
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

const expirationInfo = computed(() => {
  if (!props.isPerishable) {
    return {
      status: "none",
      daysRemaining: null,
      label: "No perecible",
    };
  }

  if (!props.expirationDate) {
    return {
      status: "missing",
      daysRemaining: null,
      label: "Perecible sin fecha",
    };
  }

  const expiration = parseLocalDate(props.expirationDate);
  if (!expiration || Number.isNaN(expiration.getTime())) {
    return {
      status: "invalid",
      daysRemaining: null,
      label: "Fecha inválida",
    };
  }

  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const diffMs = expiration.getTime() - startOfToday.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return {
      status: "expired",
      daysRemaining: Math.abs(daysRemaining),
      label: `Vencido hace ${Math.abs(daysRemaining)} día(s)`,
    };
  }

  if (daysRemaining === 0) {
    return {
      status: "today",
      daysRemaining: 0,
      label: "Vence hoy",
    };
  }

  if (daysRemaining <= 7) {
    return {
      status: "soon",
      daysRemaining,
      label: `F.V. en ${daysRemaining} día(s)`,
    };
  }

  return {
    status: "ok",
    daysRemaining,
    label: `F.V. en ${daysRemaining} día(s)`,
  };
});

const expirationBadgeLabel = computed(() => expirationInfo.value.label);

const expirationBadgeClass = computed(() => {
  const classes = {
    missing: "bg-wala-muted text-wala-ink-secondary border border-wala-divider",
    invalid: "bg-wala-muted text-wala-ink-secondary border border-wala-divider",
    expired: "bg-wala-out-soft text-wala-out border border-wala-out/25",
    today: "bg-wala-primary-soft text-wala-primary border border-wala-primary/25",
    soon: "bg-wala-highlight text-wala-ink border border-wala-divider",
    ok: "bg-wala-in-soft text-wala-in border border-wala-in/25",
  };

  return classes[expirationInfo.value.status] || classes.missing;
});

const expirationBadgeIcon = computed(() => {
  const icons = {
    missing: Calendar,
    invalid: Calendar,
    expired: WarningCircle,
    today: Calendar,
    soon: Clock,
    ok: Check,
  };

  return icons[expirationInfo.value.status] || icons.missing;
});

// ==========================================
// COMPUTED: Unit label
// ==========================================
const unitLabelShort = computed(() => {
  return getUnitShortLabel(props.unit);
});

// ==========================================
// COMPUTED: Classification badge (🤖 IA)
// ==========================================
const classificationLabel = computed(() => {
  if (!props.classification) return "";

  const parts = [];
  if (props.classification.category) parts.push(props.classification.category);
  if (props.classification.subcategory)
    parts.push(props.classification.subcategory);

  return parts.join(" › ");
});

const classificationBadgeClass = computed(() => {
  if (!props.classification) return "";

  const source = props.classification.source;
  const confidence = props.classification.confidence || 0;

  if (source === "rules" || source === "local_match") {
    return "bg-wala-in-soft text-wala-in border border-wala-in/25";
  } else if (source === "llm") {
    if (confidence >= 0.9) {
      return "bg-wala-system-soft text-wala-system border border-wala-system/25";
    } else if (confidence >= 0.7) {
      return "bg-wala-highlight text-wala-ink border border-wala-divider";
    } else {
      return "bg-wala-primary-soft text-wala-primary border border-wala-primary/25";
    }
  } else if (source === "manual") {
    return "bg-wala-quote text-wala-ink border border-wala-divider";
  }

  return "bg-wala-muted text-wala-ink-secondary border border-wala-divider";
});

const stockInPresentationsText = computed(() => {
  if (!props.productData?.hasPresentations || !props.productData?.presentations?.length) {
    return null;
  }
  return describeStockInPresentations(
    props.stock,
    props.productData.presentations,
    props.unit || 'uni'
  );
});
</script>
