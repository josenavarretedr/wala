<template>
  <div
    class="max-w-2xl lg:max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-32 sm:pb-24 space-y-5"
  >
    <!-- Loading State -->
    <div
      v-if="loading"
      class="flex flex-col items-center justify-center min-h-[360px] bg-wala-surface rounded-xl border border-wala-divider p-8 my-6"
    >
      <div
        class="w-8 h-8 border-2 border-wala-system border-t-transparent rounded-full mx-auto mb-3 wala-spin"
      ></div>
      <p class="text-sm text-wala-ink-secondary">Cargando producto...</p>
    </div>

    <!-- Error State -->
    <div
      v-else-if="error"
      class="flex flex-col items-center justify-center min-h-[360px] bg-wala-surface rounded-xl border border-wala-divider p-8 my-6 text-center"
    >
      <div class="text-wala-out mb-4">
        <WarningTriangle class="w-12 h-12 mx-auto" />
      </div>
      <h3 class="font-display text-base font-bold text-wala-ink mb-2">
        {{ error }}
      </h3>
      <button
        type="button"
        @click="goBack"
        class="mt-4 px-4 py-2.5 text-sm font-medium text-wala-ink hover:bg-wala-paper rounded-xl border border-wala-divider transition-colors wala-focus"
      >
        Volver al inventario
      </button>
    </div>

    <!-- Product Details -->
    <div v-else-if="product" class="space-y-5 wala-slide">
      <!-- HEADER -->
      <div class="flex items-center gap-3 pb-3 border-b border-wala-divider">
        <BackBtn
          :route-name="'InventoryDashboard'"
          :route-params="{ businessId: route.params.businessId }"
          :use-back="!route.params.businessId"
          tooltip-text="Volver al inventario"
        />
      </div>

      <!-- Layout de dos columnas en pantallas grandes (lg) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <!-- Columna Izquierda: Información General, Composición y Alertas -->
        <div class="space-y-5">
          <ProductHeader
            :key="`header-${product.uuid}-${product.stock}-${
              product.stockLog?.length || 0
            }`"
            :description="product.description"
            :stock="product.stock"
            :product-id="product.uuid"
            :product-type="product.type"
            :track-stock="product.trackStock"
            :is-perishable="product.isPerishable"
            :expiration-date="product.expirationDate"
            :unit="product.unit"
            :stock-log="product.stockLog"
            :classification="product.classification"
            :price="product.price ?? 0"
            :cost="product.cost ?? null"
            :min-stock="product.minStock ?? null"
            :has-variants="Boolean(product.hasVariants)"
            :total-variants="
              Number(
                product?.stockSummary?.totalVariants ||
                  product?.variantCombos?.length ||
                  0,
              )
            "
            :combine-variant-attributes="
              Boolean(product?.variantSchema?.combineAttributes)
            "
            :product-data="product"
          />

          <ProductComposition
            v-if="product.type === 'PRODUCT' || product.type === 'SERVICE'"
            :product-id="product.uuid"
            :product-type="product.type"
            :composition="product.composition"
          />

          <ProductEconomicInfo
            :price="product.price"
            :cost="product.cost"
            :unit="product.unit"
            :product-type="product.type"
            :product-id="product.uuid"
            :product-data="product"
          />
        </div>

        <!-- Columna Derecha: Resumen de Movimientos e Historial -->
        <div class="space-y-5">
          <!-- Stock Alert Card (Destacado) -->
          <ProductStockAlert
            v-if="product.trackStock"
            :stock="product.stock"
            :unit="product.unit"
            :product-id="product.uuid"
            :min-stock="product.minStock ?? null"
            :description="product.description"
            :product-type="product.type"
          />

          <!-- Statistics Summary -->
          <ResumenMoves
            :stock-log="product.stockLog"
            :product-unit="product.unit || 'uni'"
            :track-stock="product?.trackStock ?? false"
          />

          <!-- Stock History Section -->
          <ProductMoves
            :stock-log="product.stockLog"
            :product-unit="product.unit || 'uni'"
            :track-stock="product?.trackStock ?? false"
            :has-variants="Boolean(product?.hasVariants)"
            :product-cost="product.cost || 0"
          />
        </div>
      </div>
    </div>

    <div
      class="fixed bottom-0 left-0 right-0 z-40 px-4 py-3 bg-wala-paper/95 backdrop-blur-sm border-t border-wala-divider"
    >
      <NavigationBtnProductDetails
        :track-stock="product?.trackStock ?? false"
        :stock="product?.stock ?? 0"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch, onActivated, nextTick, onBeforeUnmount } from "vue";
import { useRoute, useRouter, onBeforeRouteUpdate } from "vue-router";
import { WarningTriangle } from "@iconoir/vue";
import { useInventory } from "@/composables/useInventory";
import ProductHeader from "@/components/Inventory/ProductDetails/ProductHeader.vue";
import ProductComposition from "@/components/Inventory/ProductDetails/ProductComposition.vue";
import ProductMoves from "@/components/Inventory/ProductDetails/ProductMoves.vue";
import ProductEconomicInfo from "@/components/Inventory/ProductDetails/ProductEconomicInfo.vue";
import ProductStockAlert from "@/components/Inventory/ProductDetails/ProductStockAlert.vue";
import ProductoNoStock from "@/components/Inventory/ProductDetails/ProductoNoStock.vue";
import ResumenMoves from "@/components/Inventory/ProductDetails/ResumenMoves.vue";
import BackBtn from "@/components/ui/BackBtn.vue";

import NavigationBtnProductDetails from "@/components/Inventory/ProductDetails/NavigationBtnProductDetails.vue";
import { useAcopioStore } from "@/stores/acopioStore";
import { useProductCache } from "@/composables/useProductCache";

// Router
const route = useRoute();
const router = useRouter();

// Composables
const { getProductById } = useInventory();
const { removeFromCache } = useProductCache();
const acopioStore = useAcopioStore();

// State
const product = ref(null);
const loading = ref(true);
const error = ref(null);

// Methods
const loadProduct = async () => {
  console.log("🔍 [ProductDetails] Iniciando loadProduct...");
  loading.value = true;
  error.value = null;

  try {
    const productId = route.params.productId;
    console.log("🔍 [ProductDetails] ProductId:", productId);

    if (!productId) {
      error.value = "ID de producto no válido";
      return;
    }

    removeFromCache(productId);
    const productData = await getProductById(productId);
    console.log("🔍 [ProductDetails] ProductData recibido:", productData);
    console.log(
      "🔍 [ProductDetails] StockLog count:",
      productData?.stockLog?.length || 0,
    );

    if (productData?.stockLog?.length > 0) {
      console.log(
        "🔍 [ProductDetails] Último stockLog:",
        productData.stockLog[productData.stockLog.length - 1],
      );
    }

    if (!productData) {
      error.value = "Producto no encontrado";
      return;
    }

    product.value = productData;
  } catch (err) {
    console.error("Error cargando producto:", err);
    error.value = "Error al cargar el producto";
  } finally {
    loading.value = false;
  }
};

// Lifecycle
onMounted(() => {
  loadProduct();
  acopioStore.fetchAcopios();
});

onBeforeUnmount(() => {
  acopioStore.cleanup();
});

// Hook que se ejecuta cuando se navega a esta misma ruta (ej: volver de AddStock)
onBeforeRouteUpdate((to, from) => {
  // Si venimos de AddStock o RemoveStock, recargar
  if (
    from.name === "AddStock" ||
    from.name === "RemoveStock" ||
    from.name === "AddStockFlow" ||
    from.name === "RemoveStockFlow"
  ) {
    nextTick(() => {
      loadProduct();
    });
  }
});

// Watcher para recargar cuando cambia la ruta (por ejemplo, al volver de AddStock/RemoveStock)
watch(
  () => route.params.productId,
  (newProductId, oldProductId) => {
    if (newProductId && newProductId !== oldProductId) {
      loadProduct();
    }
  },
);

// Watcher para detectar el query param 'refresh' que indica una actualización forzada
watch(
  () => route.query.refresh,
  (newRefresh, oldRefresh) => {
    console.log("👀 [ProductDetails] Watch refresh triggered:", {
      newRefresh,
      oldRefresh,
    });
    if (newRefresh && newRefresh !== oldRefresh) {
      console.log("🔄 Refrescando producto por actualización de datos...");
      loadProduct();
    }
  },
);

// También recargar cuando se activa el componente (navegación hacia atrás)
onActivated(() => {
  // Solo recargar si ya existe un producto (evita doble carga inicial)
  if (product.value) {
    loadProduct();
    acopioStore.fetchAcopios();
  }
});
</script>
