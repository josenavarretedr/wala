<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-24">
    <!-- Encabezado editorial de Inventario -->
    <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div class="flex flex-col items-start gap-0.5 min-w-0">
        <router-link
          :to="{
            name: 'BusinessDashboard',
            params: { businessId: route.params.businessId },
          }"
          class="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink wala-focus rounded-lg pr-2 transition-colors"
        >
          <NavArrowLeft class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Inicio</span>
        </router-link>
        <h1
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]"
        >
          Inventario
        </h1>
        <p
          class="text-xs text-wala-ink-muted tabular-nums flex flex-wrap items-center gap-x-1.5"
        >
          <template v-if="filterSummary.hasActiveFilters || selectedProductType">
            <span>
              Mostrando {{ filterSummary.filteredCount }} de
              {{ totalItemsCount }} registros ·
            </span>
            <button
              type="button"
              @click="handleClearAllFilters"
              class="underline text-wala-ink-secondary hover:text-wala-ink font-semibold wala-focus rounded min-h-[44px] -my-2 px-1 inline-flex items-center"
            >
              Limpiar filtro
            </button>
          </template>
          <template v-else>
            {{ totalItemsCount }}
            {{ totalItemsCount === 1 ? "registro" : "registros" }} en catálogo
          </template>
        </p>
      </div>

      <button
        type="button"
        @click="handleOpenWasteSummary"
        class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:border-wala-out/40 hover:bg-wala-out-soft/40 hover:text-wala-out text-sm font-semibold text-wala-ink-secondary inline-flex items-center gap-2 transition-colors wala-focus self-start sm:self-auto"
      >
        <WarningTriangle class="w-4 h-4 shrink-0" stroke-width="1.8" />
        <span>Resumen de Mermas (Mes)</span>
      </button>
    </header>

    <MetricsInventory v-model:selectedType="selectedProductType" />

    <Suspense>
      <template #default>
        <ListAllProducts
          ref="listAllProductsRef"
          v-model:selectedType="selectedProductType"
          @update:filter-summary="filterSummary = $event"
        />
      </template>
      <template #fallback>
        <div class="space-y-4">
          <AppSkeleton variant="card" />
          <div
            class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5"
          >
            <AppSkeleton variant="rows" :rows="4" />
          </div>
        </div>
      </template>
    </Suspense>

    <div
      class="fixed bottom-0 left-0 right-0 z-40 bg-wala-surface/95 backdrop-blur-sm border-t border-wala-divider px-4 py-3"
    >
      <NavigationBtnInventory />
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { NavArrowLeft, WarningTriangle } from "@iconoir/vue";
import { useInventoryStore } from "@/stores/inventoryStore";
import MetricsInventory from "@/components/Inventory/MetricsInventory.vue";
import ListAllProducts from "@/components/Inventory/ListAllProducts.vue";
import NavigationBtnInventory from "@/components/Inventory/NavigationBtnInventory.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

const route = useRoute();
const inventoryStore = useInventoryStore();

const selectedProductType = ref(null);
const listAllProductsRef = ref(null);
const filterSummary = ref({
  filteredCount: 0,
  totalCount: 0,
  hasActiveFilters: false,
});

const totalItemsCount = computed(
  () => inventoryStore.allItemsInInventory.value?.length || 0,
);

const handleOpenWasteSummary = () => {
  listAllProductsRef.value?.openWasteSummaryModal();
};

const handleClearAllFilters = () => {
  selectedProductType.value = null;
  listAllProductsRef.value?.clearFilters();
};
</script>
