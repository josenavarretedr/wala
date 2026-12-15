<template>
  <div class="feature-gate">
    <!-- ✅ Contenido desbloqueado -->
    <div v-if="hasAccessToFeature" class="feature-unlocked">
      <slot></slot>
    </div>

    <!-- 🔒 Contenido bloqueado -->
    <div v-else class="feature-locked">
      <slot name="locked">
        <!-- UI editorial por defecto cuando está bloqueado -->
        <div
          class="bg-wala-surface border border-dashed border-wala-divider rounded-xl text-center space-y-4 wala-fade"
          :class="sizeClasses"
        >
          <!-- Doodle candado en multiply -->
          <div class="doodle-multiply flex justify-center" aria-hidden="true">
            <svg width="84" height="84" viewBox="0 0 180 180" fill="none">
              <rect width="180" height="180" fill="#FFFFFF" />
              <path
                d="M 62 76 L 62 56 Q 62 32 90 32 Q 118 32 118 56 L 118 76"
                stroke="#111827"
                stroke-width="6"
                stroke-linecap="round"
              />
              <rect
                x="44"
                y="76"
                width="92"
                height="72"
                rx="10"
                fill="#FFF2EE"
                stroke="#111827"
                stroke-width="6"
              />
              <circle cx="90" cy="108" r="8" fill="#111827" />
              <path
                d="M 90 116 L 90 130"
                stroke="#111827"
                stroke-width="6"
                stroke-linecap="round"
              />
            </svg>
          </div>

          <!-- Título y descripción -->
          <div class="space-y-1.5">
            <h3 class="font-display text-lg sm:text-xl font-bold text-wala-ink">
              {{ computedTitle }}
            </h3>
            <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
              {{ computedDescription }}
            </p>
          </div>

          <!-- Badges editoriales (cero degradados) -->
          <div class="flex flex-wrap justify-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-wala-primary text-white font-display text-xs font-bold"
            >
              <BrightCrown class="w-3.5 h-3.5" />
              <span>Plan Pro</span>
            </span>
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-wala-ink text-wala-highlight font-display text-xs font-bold"
            >
              <BrightCrown class="w-3.5 h-3.5" />
              <span>Plan Max</span>
            </span>
          </div>

          <!-- Botón de upgrade -->
          <div v-if="showUpgradeButton" class="pt-1">
            <button
              type="button"
              @click="handleUpgrade"
              class="min-h-[44px] px-5 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-semibold text-sm transition-colors wala-focus"
            >
              Ver planes disponibles
            </button>
          </div>

          <!-- Slot para botón personalizado -->
          <slot name="actions"></slot>
        </div>
      </slot>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { BrightCrown } from "@iconoir/vue";
import { useSubscription } from "@/composables/useSubscription";

/**
 * 🚪 Componente FeatureGate - Control de acceso a funcionalidades premium
 *
 * Este componente muestra u oculta contenido basado en si el negocio
 * tiene acceso a una feature específica. Si no tiene acceso, muestra
 * una UI bloqueada con opción de upgrade.
 *
 * @component
 * @example
 * <!-- Uso básico -->
 * <FeatureGate feature="advancedReports">
 *   <AdvancedReportsPanel />
 * </FeatureGate>
 *
 * @example
 * <!-- Con título y descripción personalizados -->
 * <FeatureGate
 *   feature="aiClassification"
 *   title="Clasificación Inteligente con IA"
 *   description="Deja que Grok clasifique tus productos automáticamente"
 * >
 *   <AIClassificationPanel />
 * </FeatureGate>
 *
 * @example
 * <!-- Con UI bloqueada personalizada -->
 * <FeatureGate feature="exportData">
 *   <template #default>
 *     <ExportPanel />
 *   </template>
 *
 *   <template #locked>
 *     <div class="custom-locked-ui">
 *       <p>¡Ups! Necesitas Premium para exportar</p>
 *     </div>
 *   </template>
 * </FeatureGate>
 */

const props = defineProps({
  /**
   * Nombre de la feature requerida para desbloquear el contenido
   * @required
   */
  feature: {
    type: String,
    required: true,
  },

  /**
   * Título mostrado cuando está bloqueado
   */
  title: {
    type: String,
    default: null,
  },

  /**
   * Descripción mostrada cuando está bloqueado
   */
  description: {
    type: String,
    default: null,
  },

  /**
   * Si debe mostrar el botón de upgrade
   */
  showUpgradeButton: {
    type: Boolean,
    default: true,
  },

  /**
   * Tamaño del contenedor bloqueado ('sm' | 'md' | 'lg')
   */
  size: {
    type: String,
    default: "md",
    validator: (value) => ["sm", "md", "lg"].includes(value),
  },
});

const emit = defineEmits(["blocked", "upgrade-click"]);

const { hasAccess, showUpgradeModal } = useSubscription();

// Títulos por defecto para features comunes
const defaultTitles = {
  advancedReports: "Reportes Avanzados",
  multiLocation: "Múltiples Ubicaciones",
  apiAccess: "Acceso a API",
  prioritySupport: "Soporte Prioritario",
  customBranding: "Marca Personalizada",
  aiClassification: "Clasificación con IA",
  exportData: "Exportación de Datos",
  maxEmployees: "Más Empleados",
  maxProducts: "Más Productos",
};

// Descripciones por defecto para features comunes
const defaultDescriptions = {
  advancedReports:
    "Accede a análisis detallados, gráficos avanzados y exportación de reportes en múltiples formatos.",
  multiLocation:
    "Gestiona múltiples sucursales o ubicaciones desde una sola cuenta.",
  apiAccess: "Integra con sistemas externos usando nuestra API REST completa.",
  prioritySupport:
    "Obtén respuestas rápidas y atención personalizada de nuestro equipo.",
  customBranding:
    "Personaliza reportes y documentos con tu logo y colores de marca.",
  aiClassification:
    "Usa inteligencia artificial de Grok para clasificar productos automáticamente.",
  exportData:
    "Exporta tus datos a Excel, PDF, CSV y otros formatos para análisis externo.",
  maxEmployees: "Agrega empleados ilimitados a tu negocio sin restricciones.",
  maxProducts: "Registra productos ilimitados en tu inventario sin límites.",
};

const hasAccessToFeature = computed(() => {
  const access = hasAccess(props.feature);

  // Emitir evento si está bloqueado
  if (!access) {
    console.log("🚫 [FeatureGate] Feature bloqueada:", props.feature);
    emit("blocked", props.feature);
  }

  return access;
});

const computedTitle = computed(() => {
  return props.title || defaultTitles[props.feature] || "Función Pro o Max";
});

const computedDescription = computed(() => {
  return (
    props.description ||
    defaultDescriptions[props.feature] ||
    "Esta función solo está disponible en el plan Pro o Max."
  );
});

const sizeClasses = computed(() => {
  const sizes = {
    sm: "p-4 text-sm",
    md: "p-6 sm:p-8",
    lg: "p-8 sm:p-10",
  };
  return sizes[props.size];
});

const handleUpgrade = () => {
  console.log("⬆️ [FeatureGate] Click en upgrade para feature:", props.feature);

  emit("upgrade-click", props.feature);
  showUpgradeModal(props.feature);
};
</script>

<style scoped>
.feature-gate,
.feature-unlocked,
.feature-locked {
  width: 100%;
}
</style>
