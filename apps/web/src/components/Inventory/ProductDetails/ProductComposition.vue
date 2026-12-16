<template>
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5"
  >
    <!-- Header con icono y texto -->
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div
          :class="[
            'shrink-0 w-10 h-10 rounded-lg flex items-center justify-center',
            hasCompositionData
              ? 'bg-wala-system text-white'
              : 'bg-wala-paper border border-wala-divider text-wala-system',
          ]"
        >
          <Package class="w-5 h-5" />
        </div>

        <!-- Texto del título -->
        <div class="min-w-0">
          <p class="font-display text-sm font-bold text-wala-ink leading-tight">
            <span class="hidden sm:inline">
              {{ hasCompositionData ? "Editar" : "Completar" }}
              la composición de este {{ productTypeText }}
            </span>
            <span class="inline sm:hidden">
              {{ hasCompositionData ? "Editar" : "Completar" }} composición
            </span>
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5 truncate">
            <span class="hidden sm:inline"
              >Define insumos y los descontamos en cada movimiento.</span
            >
            <span class="inline sm:hidden">Ingredientes e insumos</span>
          </p>
        </div>
      </div>

      <!-- Botón de edición o Badge Premium -->
      <button
        v-if="!isPremium"
        type="button"
        @click="handleEditComposition"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-wala-primary text-white text-xs font-semibold rounded-full hover:bg-wala-primary-hover transition-colors shrink-0 wala-focus"
      >
        <BrightCrown class="w-3.5 h-3.5" />
        Pro
      </button>
      <router-link
        v-else
        :to="editProductCompositionLink"
        class="p-2 bg-wala-paper hover:bg-wala-system-soft rounded-lg border border-wala-divider text-wala-ink-secondary hover:text-wala-system transition-colors shrink-0 wala-focus"
        :title="
          hasCompositionData ? 'Editar composición' : 'Completar composición'
        "
      >
        <EditPencil class="w-4 h-4" />
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick } from "vue";
import { EditPencil, BrightCrown, Package } from "@iconoir/vue";
import { useRoute, useRouter } from "vue-router";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";

const route = useRoute();
const router = useRouter();
const { isPremium } = useSubscription();
const { premium } = useToast();

const props = defineProps({
  productId: {
    type: String,
    required: true,
  },
  productType: {
    type: String,
    default: "PRODUCT",
    validator: (value) =>
      ["MERCH", "PRODUCT", "RAW_MATERIAL", "SERVICE"].includes(value),
  },
  composition: {
    type: Object,
    default: () => [],
  },
});

// ==========================================
// COMPUTED: Texto dinámico según tipo
// ==========================================
const productTypeText = computed(() => {
  const texts = {
    MERCH: "producto",
    PRODUCT: "producto",
    RAW_MATERIAL: "insumo",
    SERVICE: "servicio",
  };
  return texts[props.productType] || "producto";
});

// ==========================================
// COMPUTED: Router links para edición
// ==========================================
const editProductCompositionLink = computed(() => {
  return {
    name: "InventoryEditProductComposition",
    params: {
      businessId: route.params.businessId,
      productId: props.productId,
    },
  };
});

const hasCompositionData = computed(() => {
  // Verificar si composition es un objeto con datos válidos
  if (!props.composition) return false;

  // Si es un array, verificar longitud
  if (Array.isArray(props.composition)) {
    return props.composition.length > 0;
  }

  // Si es un objeto, verificar si tiene propiedades con datos
  if (typeof props.composition === "object") {
    // Verificar si tiene ingredients o items con elementos
    const hasIngredients = props.composition.ingredients?.length > 0;
    const hasInstructions = props.composition.instructions?.trim().length > 0;
    const hasItems = props.composition.items?.length > 0;

    return hasIngredients || hasInstructions || hasItems;
  }

  return false;
});

// ==========================================
// MÉTODOS: Manejo de edición con validación premium
// ==========================================
const handleEditComposition = () => {
  if (!isPremium.value) {
    // Mostrar toast informativo
    nextTick(() => {
      premium("Define la composición de tus productos", {
        actionLink: {
          text: "Actualiza a Wala Pro",
          route: `/business/${route.params.businessId}/pro`,
        },
      });

      console.log("🔔 Toast de Composición Premium mostrado");
    });
    return;
  }

  // Si es premium, navegar a edición
  router.push(editProductCompositionLink.value);
};
</script>
