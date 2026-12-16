<template>
  <!-- Botones de acciones de inventario -->
  <div
    class="grid grid-cols-3 sm:flex sm:justify-center items-center gap-2 sm:gap-3 max-w-4xl mx-auto"
  >
    <!-- Botón Inventario (wala-system) - Solo si trackStock es true -->
    <button
      v-if="trackStock"
      type="button"
      @click="handleInventoryAction"
      class="w-full sm:flex-1 max-w-sm min-h-[44px] py-2.5 px-3 sm:px-4 bg-wala-system hover:bg-wala-system-hover text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 sm:gap-2 wala-focus"
    >
      <ClipboardCheck class="w-4 h-4 shrink-0" />
      <span class="tracking-wide truncate">INVENTARIO</span>
    </button>

    <!-- Botón Ingreso (wala-in) - Solo si trackStock es true -->
    <button
      v-if="trackStock"
      type="button"
      @click="handleIngresoAction"
      :class="[
        'w-full sm:flex-1 max-w-sm min-h-[44px] py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 sm:gap-2 wala-focus',
        !opening
          ? 'bg-wala-muted border border-wala-divider text-wala-ink-muted cursor-not-allowed'
          : 'bg-wala-surface border border-wala-in text-wala-in hover:bg-wala-in hover:text-white',
      ]"
    >
      <Plus class="w-4 h-4 shrink-0" />
      <span class="tracking-wide truncate">INGRESO</span>
    </button>

    <!-- Botón Salida (wala-out) - Siempre visible -->
    <button
      type="button"
      @click="handleEgresoAction"
      :class="[
        'w-full sm:flex-1 max-w-sm min-h-[44px] py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 sm:gap-2 wala-focus',
        !trackStock ? 'col-span-3' : '',
        (trackStock && stock <= 0) || !opening
          ? 'bg-wala-muted border border-wala-divider text-wala-ink-muted cursor-not-allowed'
          : 'bg-wala-surface border border-wala-out text-wala-out hover:bg-wala-out hover:text-white',
      ]"
    >
      <Minus class="w-4 h-4 shrink-0" />
      <span class="tracking-wide truncate">SALIDA</span>
    </button>
  </div>
</template>

<script setup>
import { useRoute, useRouter } from "vue-router";
import { ref, computed } from "vue";
import { Plus, Minus, ClipboardCheck } from "@iconoir/vue";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useToast } from "@/composables/useToast";

const accountsBalanceStore = useAccountsBalanceStore();
const opening = computed(() => accountsBalanceStore.openingTransaction);

// Toast
const { warning } = useToast();

// Props
const props = defineProps({
  trackStock: {
    type: Boolean,
    default: false,
  },
  stock: {
    type: Number,
    default: 0,
  },
});

const route = useRoute();
const router = useRouter();

/**
 * Maneja la acción de inventario
 * Para hacer conteo físico de inventario
 */
const handleInventoryAction = () => {
  console.log("🔶 INVENTARIO: Iniciando conteo de inventario físico");
  // Navegar a InventoryCount con los parámetros actuales
  router.push({
    name: "InventoryCount",
    params: {
      businessId: route.params.businessId,
      productId: route.params.productId,
    },
  });
};

/**
 * Maneja la acción de ingreso
 * Para registrar entradas/compras de productos
 */
const handleIngresoAction = () => {
  // Validar que exista apertura
  if (!opening.value) {
    warning(
      "Debes aperturar antes de registrar transacciones en el inventario",
    );
    return;
  }

  console.log("🔵 INGRESO: Registrando entrada de producto");

  // Navegar a AddStock con los parámetros actuales
  router.push({
    name: "AddStock",
    params: {
      businessId: route.params.businessId,
      productId: route.params.productId,
    },
  });
};

/**
 * Maneja la acción de egreso
 * Para registrar salidas/ventas de productos
 */
const handleEgresoAction = () => {
  // Validar que exista apertura
  if (!opening.value) {
    warning(
      "Debes aperturar antes de registrar transacciones en el inventario",
    );
    return;
  }

  // Validar stock si trackStock está activo
  if (props.trackStock && props.stock <= 0) {
    warning("No hay stock suficiente para realizar un egreso");
    return;
  }

  console.log("🔴 EGRESO: Registrando salida de producto");

  // Navegar a RemoveStock con los parámetros actuales
  router.push({
    name: "RemoveStock",
    params: {
      businessId: route.params.businessId,
      productId: route.params.productId,
    },
  });
};
</script>

<style scoped>
/* Animación para los botones */
button {
  position: relative;
  overflow: hidden;
}

button::before {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  transform: translate(-50%, -50%);
  transition:
    width 0.6s,
    height 0.6s;
}

button:active::before {
  width: 300px;
  height: 300px;
}

/* Responsive */
@media (max-width: 640px) {
  button span {
    font-size: 0.875rem;
  }
}
</style>
