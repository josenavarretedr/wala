<template>
  <!-- Botón volver editorial -->
  <div class="relative inline-flex">
    <button
      type="button"
      @click="handleBack"
      :aria-label="tooltipText"
      :title="showTooltip ? tooltipText : undefined"
      class="w-11 h-11 text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted rounded-lg flex items-center justify-center transition-colors wala-focus"
      :disabled="isNavigating"
      :class="{ 'opacity-50 cursor-not-allowed': isNavigating }"
    >
      <NavArrowLeft class="w-5 h-5" />
    </button>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { useRouter, useRoute } from "vue-router";
import { NavArrowLeft } from "@iconoir/vue";

// Props para hacer el componente reutilizable
const props = defineProps({
  // Ruta específica a la que navegar
  to: {
    type: [String, Object],
    default: null,
  },
  // Nombre de la ruta de destino
  routeName: {
    type: String,
    default: null,
  },
  // Parámetros para la ruta
  routeParams: {
    type: Object,
    default: null,
  },
  // Query params para la ruta
  routeQuery: {
    type: Object,
    default: null,
  },
  // Si true, usa router.back() en lugar de navegar a una ruta específica
  useBack: {
    type: Boolean,
    default: false,
  },
  // Texto del tooltip
  tooltipText: {
    type: String,
    default: "Volver",
  },
  // Mostrar tooltip
  showTooltip: {
    type: Boolean,
    default: true,
  },
  // Callback antes de navegar
  beforeNavigate: {
    type: Function,
    default: null,
  },
});

// Emits para comunicación con el componente padre
const emit = defineEmits(["beforeBack", "afterBack", "navigationError"]);

const router = useRouter();
const route = useRoute();
const isNavigating = ref(false);

/**
 * Maneja el click del botón back
 */
const handleBack = async () => {
  if (isNavigating.value) return;

  try {
    isNavigating.value = true;

    // Emit evento antes de navegar
    emit("beforeBack");

    // Ejecutar callback si existe
    if (props.beforeNavigate && typeof props.beforeNavigate === "function") {
      const shouldContinue = await props.beforeNavigate();
      if (shouldContinue === false) {
        isNavigating.value = false;
        return;
      }
    }

    // Determinar la navegación
    if (props.useBack) {
      // Usar router.back()
      router.back();
    } else if (props.to) {
      // Navegar a una ruta específica (string u objeto)
      await router.push(props.to);
    } else if (props.routeName) {
      // Navegar por nombre de ruta
      const routeConfig = {
        name: props.routeName,
      };

      if (props.routeParams) {
        routeConfig.params = props.routeParams;
      }

      if (props.routeQuery) {
        routeConfig.query = props.routeQuery;
      }

      await router.push(routeConfig);
    } else {
      // Por defecto, usar router.back()
      router.back();
    }

    // Emit evento después de navegar
    emit("afterBack");
  } catch (error) {
    console.error("Error al navegar:", error);
    emit("navigationError", error);
  } finally {
    isNavigating.value = false;
  }
};
</script>

<style scoped>
/* Sin estilos adicionales necesarios - todo en Tailwind */
</style>
