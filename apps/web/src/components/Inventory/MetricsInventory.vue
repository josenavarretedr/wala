<template>
  <!-- Skeleton editorial durante la carga del inventario -->
  <AppSkeleton v-if="isLoading" variant="card" />

  <!-- Panel unificado de valorización de inventario -->
  <section
    v-else
    aria-label="Valorización de inventario"
    class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
  >
    <div
      class="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-wala-divider"
    >
      <!-- Bloque protagonista: Capital físico valorizado (click limpia filtro de tipo) -->
      <button
        type="button"
        :aria-pressed="selectedType === null"
        class="lg:col-span-4 min-h-[44px] p-4 flex flex-col justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-wala-paper wala-focus"
        @click="emit('update:selectedType', null)"
      >
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-1.5">
            <Package
              class="w-4 h-4 text-wala-system shrink-0"
              stroke-width="1.8"
              aria-hidden="true"
            />
            <span
              class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
            >
              CAPITAL EN ALMACÉN
            </span>
          </div>

          <p
            class="font-display text-3xl sm:text-4xl font-extrabold text-wala-system tabular-nums"
          >
            S/ {{ formatValue(totalPhysicalValue) }}
          </p>
        </div>

        <p class="text-xs text-wala-ink-muted tabular-nums">
          {{ totalPhysicalItems }}
          {{
            totalPhysicalItems === 1
              ? "ítem físico valorizado"
              : "ítems físicos valorizados"
          }}
        </p>
      </button>

      <!-- Desglose interactivo por tipo de ítem -->
      <div
        class="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-wala-divider"
      >
        <button
          v-for="item in breakdownItems"
          :key="item.type"
          type="button"
          :aria-pressed="selectedType === item.type"
          class="min-h-[44px] p-4 flex flex-col justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-wala-paper wala-focus"
          :class="{ 'bg-wala-paper': selectedType === item.type }"
          @click="toggleTypeFilter(item.type)"
        >
          <div class="space-y-1 min-w-0 w-full">
            <div class="flex items-center justify-between gap-2 w-full">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  v-if="selectedType === item.type"
                  class="w-2 h-2 rounded-full bg-wala-system shrink-0"
                  aria-hidden="true"
                ></span>
                <span
                  class="font-display text-xs font-bold uppercase tracking-wider truncate"
                  :class="
                    selectedType === item.type
                      ? 'text-wala-system'
                      : 'text-wala-ink-muted'
                  "
                >
                  {{ item.label }}
                </span>
              </div>
              <Xmark
                v-if="selectedType === item.type"
                class="w-3.5 h-3.5 text-wala-ink-muted shrink-0"
                stroke-width="1.8"
                aria-hidden="true"
              />
            </div>

            <p
              class="font-display text-lg font-bold text-wala-ink tabular-nums truncate"
            >
              {{ item.primaryText }}
            </p>
          </div>

          <p class="text-xs text-wala-ink-muted tabular-nums truncate">
            {{ item.secondaryText }}
          </p>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from "vue";
import { Package, Xmark } from "@iconoir/vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import { useInventoryStore } from "@/stores/inventoryStore";

const props = defineProps({
  selectedType: {
    type: String,
    default: null,
  },
});

const emit = defineEmits(["update:selectedType"]);

const inventoryStore = useInventoryStore();

// Usamos el listado de productos de forma reactiva de la store
const products = computed(() => inventoryStore.allItemsInInventory.value || []);
const isLoading = computed(() => inventoryStore.isLoading.value);

const toggleTypeFilter = (type) => {
  emit("update:selectedType", props.selectedType === type ? null : type);
};

// Función de ayuda para calcular la valorización de stock de un producto de forma robusta
const getProductValue = (product) => {
  // Si tiene variantes y sus variantes están cargadas
  if (
    product.hasVariants &&
    Array.isArray(product.variantCombos) &&
    product.variantCombos.length > 0
  ) {
    let totalValue = 0;
    product.variantCombos.forEach((variant) => {
      const vStock = Number(variant.stock || 0);
      const vCost = Number(
        variant.cost !== undefined && variant.cost !== null
          ? variant.cost
          : product.cost || 0,
      );
      if (vStock > 0 && vCost > 0) {
        totalValue += vStock * vCost;
      }
    });
    return totalValue;
  } else {
    // Si no tiene variantes
    const stock = Number(product.stock || 0);
    const cost = Number(product.cost || 0);
    if (stock > 0 && cost > 0) {
      return stock * cost;
    }
  }
  return 0;
};

// Computamos las métricas agregando los productos reactivamente
const metrics = computed(() => {
  let rawMaterialValue = 0;
  let rawMaterialCount = 0;
  let rawMaterialStock = 0;

  let productValue = 0;
  let productCount = 0;
  let productStock = 0;

  let merchValue = 0;
  let merchCount = 0;
  let merchStock = 0;

  let serviceCount = 0;

  products.value.forEach((p) => {
    const type = p.type || "MERCH";

    if (type === "RAW_MATERIAL") {
      rawMaterialCount++;
      const val = getProductValue(p);
      rawMaterialValue += val;
      const stock =
        p.hasVariants && p.stockSummary
          ? Number(p.stockSummary.totalStock || 0)
          : Number(p.stock || 0);
      rawMaterialStock += stock;
    } else if (type === "PRODUCT") {
      productCount++;
      const val = getProductValue(p);
      productValue += val;
      const stock =
        p.hasVariants && p.stockSummary
          ? Number(p.stockSummary.totalStock || 0)
          : Number(p.stock || 0);
      productStock += stock;
    } else if (type === "MERCH") {
      merchCount++;
      const val = getProductValue(p);
      merchValue += val;
      const stock =
        p.hasVariants && p.stockSummary
          ? Number(p.stockSummary.totalStock || 0)
          : Number(p.stock || 0);
      merchStock += stock;
    } else if (type === "SERVICE") {
      serviceCount++;
    }
  });

  return {
    rawMaterial: {
      value: rawMaterialValue,
      count: rawMaterialCount,
      stock: rawMaterialStock,
    },
    product: {
      value: productValue,
      count: productCount,
      stock: productStock,
    },
    merch: {
      value: merchValue,
      count: merchCount,
      stock: merchStock,
    },
    service: {
      count: serviceCount,
    },
  };
});

const totalPhysicalValue = computed(
  () =>
    metrics.value.rawMaterial.value +
    metrics.value.product.value +
    metrics.value.merch.value,
);

const totalPhysicalItems = computed(
  () =>
    metrics.value.rawMaterial.count +
    metrics.value.product.count +
    metrics.value.merch.count,
);

const breakdownItems = computed(() => [
  {
    type: "MERCH",
    label: "Mercaderías",
    primaryText: `S/ ${formatValue(metrics.value.merch.value)}`,
    secondaryText: `${metrics.value.merch.count} ${
      metrics.value.merch.count === 1 ? "ítem" : "ítems"
    }`,
  },
  {
    type: "RAW_MATERIAL",
    label: "Insumos",
    primaryText: `S/ ${formatValue(metrics.value.rawMaterial.value)}`,
    secondaryText: `${metrics.value.rawMaterial.count} ${
      metrics.value.rawMaterial.count === 1 ? "ítem" : "ítems"
    }`,
  },
  {
    type: "PRODUCT",
    label: "Productos",
    primaryText: `S/ ${formatValue(metrics.value.product.value)}`,
    secondaryText: `${metrics.value.product.count} ${
      metrics.value.product.count === 1 ? "ítem" : "ítems"
    }`,
  },
  {
    type: "SERVICE",
    label: "Servicios",
    primaryText: `${metrics.value.service.count} ${
      metrics.value.service.count === 1 ? "activo" : "activos"
    }`,
    secondaryText: "Sin stock físico",
  },
]);

// Formatear precios
function formatValue(value) {
  if (!value && value !== 0) return "0.00";
  return Number(value).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
</script>
