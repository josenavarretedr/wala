<template>
  <Transition name="wala-loader-fade">
    <div
      v-if="isVisible"
      class="fixed inset-0 z-[99999] bg-wala-paper flex items-center justify-center p-4"
      role="status"
      aria-live="polite"
    >
      <div class="w-full max-w-sm text-center space-y-6 wala-fade">
        <!-- Doodle editorial en multiply sobre #FAF8F5 -->
        <div class="doodle-multiply flex justify-center" aria-hidden="true">
          <svg width="96" height="82" viewBox="0 0 220 190" fill="none">
            <rect width="220" height="190" fill="#FFFFFF" />
            <path
              d="M 38 30 Q 110 24 180 32 L 174 162 Q 110 168 36 160 Z"
              fill="#FFFFFF"
              stroke="#111827"
              stroke-width="6"
              stroke-linejoin="round"
            />
            <path
              d="M 60 72 L 154 72 M 60 104 L 138 104"
              stroke="#2F6F73"
              stroke-width="6"
              stroke-linecap="round"
            />
            <circle
              cx="158"
              cy="134"
              r="18"
              fill="#FFF2EE"
              stroke="#E35336"
              stroke-width="5"
            />
          </svg>
        </div>

        <div class="space-y-1">
          <h2 class="font-display text-xl sm:text-2xl font-bold text-wala-ink tracking-tight">
            Cargando tu negocio
          </h2>
          <p class="text-sm text-wala-ink-muted">Preparando todo para ti</p>
        </div>

        <!-- Pasos de carga sobre superficie limpia -->
        <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5 text-left space-y-3">
          <div
            v-for="(step, index) in loadingSteps"
            :key="index"
            class="flex items-center gap-3 text-sm transition-colors duration-200"
          >
            <div class="w-6 h-6 rounded-full flex items-center justify-center shrink-0">
              <span
                v-if="step.completed"
                class="w-5 h-5 rounded-full bg-wala-in text-white flex items-center justify-center"
              >
                <Check class="w-3.5 h-3.5" stroke-width="2.5" />
              </span>
              <span
                v-else-if="step.loading"
                class="w-5 h-5 rounded-full border-2 border-wala-system border-t-transparent wala-spin"
              ></span>
              <span
                v-else
                class="w-5 h-5 rounded-full bg-wala-muted flex items-center justify-center"
              >
                <span class="w-2 h-2 rounded-full bg-wala-divider"></span>
              </span>
            </div>

            <span
              :class="[
                'flex-1',
                step.completed
                  ? 'text-wala-in font-medium'
                  : step.loading
                    ? 'text-wala-system font-semibold'
                    : 'text-wala-ink-muted font-normal',
              ]"
            >
              {{ step.label }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, watch, onMounted } from "vue";
import { useAppLoader } from "@/composables/useAppLoader";
import { Check } from "@iconoir/vue";

const { isVisible, isLoading } = useAppLoader();

// Solo 3 pasos simples
const loadingSteps = ref([
  {
    label: "Conectando con tu información",
    loading: false,
    completed: false,
  },
  {
    label: "Sincronizando transacciones",
    loading: false,
    completed: false,
  },
  {
    label: "Finalizando carga",
    loading: false,
    completed: false,
  },
]);

let stepInterval = null;
let currentStep = 0;

// Función para iniciar la secuencia
function initializeLoader() {
  console.log("👁️ Loader visible, iniciando secuencia...");
  // Reset
  currentStep = 0;
  loadingSteps.value.forEach((step) => {
    step.loading = false;
    step.completed = false;
  });
  startLoadingSequence();
}

// Al montar el componente, verificar si ya está visible
onMounted(() => {
  console.log("🎬 FullScreenLoader montado, isVisible:", isVisible.value);
  if (isVisible.value) {
    initializeLoader();
  }
});

// Cuando el loader se hace visible, iniciar la animación
watch(isVisible, (newValue) => {
  console.log("👀 watch(isVisible) disparado con valor:", newValue);
  if (newValue) {
    initializeLoader();
  } else {
    console.log("🚫 Loader oculto, limpiando intervalo...");
    // Limpiar intervalo si se oculta
    if (stepInterval) {
      clearInterval(stepInterval);
      stepInterval = null;
    }
  }
});

// Observar cuando isLoading cambia a false
watch(isLoading, (newValue) => {
  console.log("🔄 isLoading cambió a:", newValue);
  if (!newValue && isVisible.value) {
    console.log("✅ Completando todos los pasos...");
    // Cuando loading termina, completar todos los pasos inmediatamente
    completeAllSteps();
  }
});

function startLoadingSequence() {
  // Iniciar el primer paso
  if (loadingSteps.value[0]) {
    loadingSteps.value[0].loading = true;
    console.log("🔵 Paso 1 iniciado (spinner visible)");
  }

  // Ir avanzando los pasos cada 1.2 segundos
  // PERO sin completarlos, solo mostrando el spinner
  stepInterval = setInterval(() => {
    // Solo avanzar al siguiente paso sin completar el anterior
    // Mantener todos los pasos anteriores como "loading"
    if (currentStep < loadingSteps.value.length - 1) {
      currentStep++;
      if (loadingSteps.value[currentStep]) {
        loadingSteps.value[currentStep].loading = true;
        console.log(`🔵 Paso ${currentStep + 1} iniciado (spinner visible)`);
      }
    }
    // Cuando llegamos al último paso, detener el intervalo
    // pero mantener todos los pasos en loading
    if (currentStep >= loadingSteps.value.length - 1) {
      console.log("⏸️ Todos los pasos iniciados, esperando hide()...");
      clearInterval(stepInterval);
      stepInterval = null;
    }
  }, 1200);
}

function completeAllSteps() {
  // Detener el intervalo
  if (stepInterval) {
    clearInterval(stepInterval);
    stepInterval = null;
  }

  console.log("🎯 Completando pasos con stagger...");
  // Completar todos los pasos que estaban loading
  loadingSteps.value.forEach((step, index) => {
    if (step.loading || !step.completed) {
      setTimeout(() => {
        step.loading = false;
        step.completed = true;
        console.log(`✅ Paso ${index + 1} completado (check verde)`);
      }, index * 100); // Reducido a 100ms - máxima velocidad
    }
  });
}
</script>

<style scoped>
.wala-loader-fade-enter-active,
.wala-loader-fade-leave-active {
  transition: opacity 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.wala-loader-fade-enter-from,
.wala-loader-fade-leave-to {
  opacity: 0;
}
</style>
