<template>
  <!-- Botón cerrar editorial -->
  <div class="relative inline-flex">
    <button
      type="button"
      @click="handleClose"
      :aria-label="tooltipText"
      :title="tooltipText"
      class="w-11 h-11 text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted rounded-lg flex items-center justify-center transition-colors wala-focus"
      :disabled="isClosing"
      :class="{ 'opacity-50 cursor-not-allowed': isClosing }"
    >
      <Xmark class="w-5 h-5" />
    </button>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { Xmark } from "@iconoir/vue";
import { useCloseBtn } from "@/composables/useCloseBtn";

// Props para hacer el componente reutilizable
const props = defineProps({
  flowStore: {
    type: Object,
    default: null,
  },
  additionalStores: {
    type: Object,
    default: () => ({}),
  },
  flowType: {
    type: String,
    default: "TRANSACTION",
  },
  autoNavigate: {
    type: Boolean,
    default: true,
  },
  navigationType: {
    type: String,
    default: "back", // 'back' o 'dashboard'
    validator: (value) => ["back", "dashboard"].includes(value),
  },
  tooltipText: {
    type: String,
    default: "Cerrar",
  },
});

// Emits para comunicación con el componente padre
const emit = defineEmits(["beforeClose", "afterClose"]);

const isClosing = ref(false);

// Usar el composable
const { handleClose: executeClose } = useCloseBtn({
  flowStore: props.flowStore,
  additionalStores: props.additionalStores,
  flowType: props.flowType,
  autoNavigate: props.autoNavigate,
  navigationType: props.navigationType,
});

/**
 * Maneja el click del botón close
 */
const handleClose = async () => {
  if (isClosing.value) return;

  // Emit evento antes del cierre
  emit("beforeClose");

  try {
    isClosing.value = true;

    // Ejecutar la lógica de cierre
    executeClose();

    // Emit evento después del cierre
    emit("afterClose");
  } catch (error) {
    console.error("Error al cerrar:", error);
  } finally {
    isClosing.value = false;
  }
};
</script>
