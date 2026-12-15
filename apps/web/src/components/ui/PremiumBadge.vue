<template>
  <div class="inline-flex">
    <!-- Badge Pago (cero degradados) -->
    <button
      v-if="isPremium"
      type="button"
      :class="[
        'inline-flex items-center gap-1.5 font-display font-bold rounded-full transition-colors cursor-pointer wala-focus',
        sizeClasses,
        isMax
          ? 'bg-wala-ink text-wala-highlight hover:opacity-90'
          : 'bg-wala-primary text-white hover:bg-wala-primary-hover',
      ]"
      @click="handleClick"
      :title="tooltipText"
    >
      <BrightCrown class="w-3.5 h-3.5 shrink-0" />
      <span>{{ planInfo.name }}</span>
      <span v-if="showDays && daysRemaining" class="text-xs opacity-90 tabular-nums">
        ({{ daysRemaining }}d)
      </span>
    </button>

    <!-- Badge Trial -->
    <button
      v-else-if="isTrialActive"
      type="button"
      :class="[
        'inline-flex items-center gap-1.5 bg-wala-primary-soft border border-wala-primary/30 text-wala-primary font-display font-bold rounded-full hover:bg-wala-primary/10 transition-colors cursor-pointer wala-focus',
        sizeClasses,
      ]"
      @click="handleClick"
      :title="tooltipText"
    >
      <BrightCrown class="w-3.5 h-3.5 shrink-0" />
      <span>Prueba Gratis</span>
      <span v-if="daysRemaining" class="text-xs opacity-90 tabular-nums">
        ({{ daysRemaining }}d)
      </span>
    </button>

    <!-- Badge Free -->
    <button
      v-else
      type="button"
      :class="[
        'inline-flex items-center gap-1.5 bg-wala-muted border border-wala-divider text-wala-ink-secondary font-display font-semibold rounded-full hover:bg-wala-divider/60 transition-colors cursor-pointer wala-focus',
        sizeClasses,
      ]"
      @click="handleClick"
      :title="tooltipText"
    >
      <Crown class="w-3.5 h-3.5 shrink-0" />
      <span>Free</span>
      <span v-if="clickable" class="text-xs opacity-75 ml-0.5">→</span>
    </button>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { BrightCrown, Crown } from "@iconoir/vue";
import { useSubscription } from "@/composables/useSubscription";

/**
 * 🏷️ Badge que muestra el estado de suscripción del negocio
 *
 * Muestra visualmente si el negocio tiene plan Free, Trial o Premium.
 * Opcionalmente clickeable para navegar a la página de planes.
 *
 * @component
 * @example
 * <!-- Badge simple -->
 * <PremiumBadge />
 *
 * <!-- Badge clickeable que navega a planes -->
 * <PremiumBadge :clickable="true" />
 *
 * <!-- Badge con días restantes -->
 * <PremiumBadge :show-days="true" />
 */

const props = defineProps({
  /**
   * Si el badge es clickeable y navega a planes
   */
  clickable: {
    type: Boolean,
    default: true,
  },

  /**
   * Si debe mostrar días restantes en planes temporales
   */
  showDays: {
    type: Boolean,
    default: false,
  },

  /**
   * Tamaño del badge ('sm' | 'md' | 'lg')
   */
  size: {
    type: String,
    default: "md",
    validator: (value) => ["sm", "md", "lg"].includes(value),
  },
});

const emit = defineEmits(["click"]);

const { isPremium, isMax, isTrialActive, daysRemaining, planInfo, goToPlans } =
  useSubscription();

const sizeClasses = computed(() => {
  const sizes = {
    sm: "px-2.5 py-0.5 text-xs",
    md: "px-3 py-1 text-xs",
    lg: "px-3.5 py-1.5 text-sm",
  };
  return sizes[props.size] || sizes.md;
});

const tooltipText = computed(() => {
  if (isPremium.value) {
    const days = daysRemaining.value;
    return days
      ? `Plan ${planInfo.value.name} activo - ${days} días restantes`
      : `Plan ${planInfo.value.name} activo`;
  }

  if (isTrialActive.value) {
    return `Período de prueba - ${daysRemaining.value} días restantes`;
  }

  return "Plan Free - Actualiza para desbloquear más funciones";
});

const handleClick = () => {
  console.log("🏷️ [PremiumBadge] Click en badge:", planInfo.value.name);

  emit("click", planInfo.value);

  if (props.clickable) {
    goToPlans();
  }
};
</script>
