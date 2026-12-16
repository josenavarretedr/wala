<template>
  <!-- Botones de acciones de inventario -->
  <div class="max-w-7xl mx-auto flex items-stretch justify-center gap-3">
    <!-- CTA principal único -->
    <button
      type="button"
      @click="handleAddProduct"
      class="bg-wala-primary hover:bg-wala-primary-hover text-white rounded-xl min-h-[48px] px-5 font-display font-bold text-sm sm:text-base flex-1 sm:flex-initial sm:min-w-[240px] inline-flex items-center justify-center gap-2 transition-colors wala-focus"
    >
      <Plus class="w-5 h-5 shrink-0" stroke-width="2" />
      <span>AGREGAR PRODUCTO</span>
    </button>

    <!-- Acción secundaria de producción (solo si tiene capability de producción) -->
    <button
      v-if="capabilities.enableProduction && !isCooperativaAgricola"
      type="button"
      @click="handleProduce"
      class="border border-wala-system bg-wala-surface text-wala-system hover:bg-wala-system-soft rounded-xl min-h-[48px] px-5 font-display font-bold text-sm sm:text-base flex-1 sm:flex-initial sm:min-w-[220px] inline-flex items-center justify-center gap-2 transition-colors wala-focus"
    >
      <BounceRight class="w-5 h-5 shrink-0" stroke-width="1.8" />
      <span>PRODUCIR LOTE</span>
    </button>

    <!-- Acción secundaria de acopio (solo para cooperativa agrícola) -->
    <button
      v-if="isCooperativaAgricola"
      type="button"
      @click="handleAcopio"
      class="border border-wala-system bg-wala-surface text-wala-system hover:bg-wala-system-soft rounded-xl min-h-[48px] px-5 font-display font-bold text-sm sm:text-base flex-1 sm:flex-initial sm:min-w-[220px] inline-flex items-center justify-center gap-2 transition-colors wala-focus"
    >
      <SoilAlt class="w-5 h-5 shrink-0" stroke-width="1.8" />
      <span>REGISTRAR ACOPIO</span>
    </button>
  </div>
</template>

<script setup>
import { useRoute, useRouter } from "vue-router";
import { computed } from "vue";
import { BounceRight, Plus, SoilAlt } from "@iconoir/vue";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { getBusinessCapabilities } from "@/utils/businessCapabilities";
import { useCashOpeningValidation } from "@/composables/useCashOpeningValidation";

const route = useRoute();
const router = useRouter();
const { checkCashOpening, showOpeningRequiredToast } = useCashOpeningValidation();

const businessStore = useBusinessStore();
const userStore = useUserStore();

const capabilities = computed(() => {
  return getBusinessCapabilities(businessStore.business?.businessType);
});

const isCooperativaAgricola = computed(() => {
  const industry = businessStore.business?.industry || userStore.currentBusiness?.industry;
  return industry === "cooperativa_agricola";
});

const handleAddProduct = () => {
  console.log("🔵Agregando producto");

  // Navegar a AddStock con los parámetros actuales
  router.push({
    name: "InventoryAddProduct",
    params: {
      businessId: route.params.businessId,
    },
  });
};

const handleProduce = () => {
  router.push({
    name: "InventoryProductionWizard",
    params: {
      businessId: route.params.businessId,
    },
  });
};

const handleAcopio = async () => {
  const businessId = route.params.businessId;
  const hasOpening = await checkCashOpening(businessId);
  if (!hasOpening) {
    showOpeningRequiredToast(businessId);
    return;
  }
  router.push({
    name: "InventoryAcopioWizard",
    params: {
      businessId,
    },
  });
};
</script>
