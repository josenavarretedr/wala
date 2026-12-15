<template>
  <!-- Indicador de progreso minimalista -->
  <div class="flex items-center gap-2">
    <!-- Contador simple -->
    <div
      :class="[
        'flex items-center justify-center w-8 h-8 rounded-full font-display text-xs font-bold tabular-nums',
        counterBgColor,
        counterTextColor,
      ]"
    >
      {{ currentStep + 1 }}
    </div>

    <!-- Barra de progreso horizontal -->
    <div class="flex items-center gap-1.5">
      <div
        v-for="(step, index) in steps"
        :key="index"
        :class="[
          'w-2 h-2 rounded-full transition-colors duration-200',
          index <= currentStep ? activeColorClass : inactiveColorClass,
        ]"
      ></div>
    </div>

    <!-- Indicador de total -->
    <span class="text-xs font-mono text-wala-ink-muted tabular-nums">
      / {{ steps.length }}
    </span>
  </div>
</template>

<script setup>
import { computed } from "vue";

// Props para hacer el componente reutilizable
const props = defineProps({
  currentStep: {
    type: Number,
    required: true,
    default: 0,
  },
  steps: {
    type: Array,
    required: true,
    default: () => [],
  },
  // Props opcionales para personalizar estilos (unificado al rol wala-system)
  activeColor: {
    type: String,
    default: "bg-wala-system",
  },
  inactiveColor: {
    type: String,
    default: "bg-wala-divider",
  },
  counterBgColor: {
    type: String,
    default: "bg-wala-system-soft",
  },
  counterTextColor: {
    type: String,
    default: "text-wala-system",
  },
});

// Computed para manejar los colores dinámicos
const activeColorClass = computed(() => props.activeColor);
const inactiveColorClass = computed(() => props.inactiveColor);
</script>
