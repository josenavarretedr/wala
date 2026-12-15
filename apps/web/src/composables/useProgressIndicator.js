import { computed } from 'vue';

/**
 * Composable genérico para el indicador de progreso
 * Funciona con cualquier store que tenga currentStep y steps
 * @param {Object} flowStore - Store que contenga currentStep y steps
 * @returns {Object} - Propiedades reactivas para el ProgressIndicator
 */
export function useProgressIndicator(flowStore) {
  const currentStep = computed(() => flowStore.currentStep || 0);
  const steps = computed(() => flowStore.steps || []);
  const totalSteps = computed(() => steps.value.length);
  const progress = computed(() => {
    if (totalSteps.value === 0) return 0;
    return Math.round(((currentStep.value + 1) / totalSteps.value) * 100);
  });

  const isFirstStep = computed(() => currentStep.value === 0);
  const isLastStep = computed(() => currentStep.value === totalSteps.value - 1);

  return {
    currentStep,
    steps,
    totalSteps,
    progress,
    isFirstStep,
    isLastStep
  };
}

/**
 * Hook para diferentes tipos de flows
 */
export const FLOW_TYPES = {
  TRANSACTION: 'transaction',
  CASH: 'cash',
  INVENTORY: 'inventory',
  BUSINESS: 'business',
  ACCOUNT_BALANCE: 'account_balance',
  REMOVE_STOCK: 'remove_stock',
  ADD_STOCK: 'add_stock'
};

const UNIFIED_FLOW_COLORS = {
  activeColor: 'bg-wala-system',
  inactiveColor: 'bg-wala-divider',
  counterBgColor: 'bg-wala-system-soft',
  counterTextColor: 'text-wala-system'
};

/**
 * Configuraciones de colores unificadas al rol estructural wala-system
 */
export const FLOW_COLORS = {
  [FLOW_TYPES.TRANSACTION]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.CASH]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.INVENTORY]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.BUSINESS]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.ACCOUNT_BALANCE]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.REMOVE_STOCK]: UNIFIED_FLOW_COLORS,
  [FLOW_TYPES.ADD_STOCK]: UNIFIED_FLOW_COLORS
};

/**
 * Función helper para obtener las props del ProgressIndicator para un tipo de flow específico
 * @param {Object} flowStore - Store del flow
 * @param {string} flowType - Tipo de flow (usar FLOW_TYPES)
 * @returns {Object} - Props completas para el componente ProgressIndicator
 */
export function getProgressIndicatorProps(flowStore, flowType = FLOW_TYPES.TRANSACTION) {
  const { currentStep, steps } = useProgressIndicator(flowStore);
  const colors = FLOW_COLORS[flowType] || FLOW_COLORS[FLOW_TYPES.TRANSACTION];

  return {
    currentStep: currentStep.value,
    steps: steps.value,
    ...colors
  };
}