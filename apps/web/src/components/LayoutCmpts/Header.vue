<template>
  <header
    class="sticky top-0 z-40 h-14 sm:h-16 bg-wala-paper/95 backdrop-blur-sm border-b border-wala-divider px-4 md:px-6 flex items-center justify-between gap-2"
  >
    <!-- Botón menú mobile y desktop - Lado izquierdo -->
    <button
      type="button"
      @click="$emit('toggle-sidebar')"
      aria-label="Abrir menú"
      class="w-11 h-11 -ml-2 rounded-lg text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors shrink-0 wala-focus"
    >
      <Menu class="w-5 h-5" stroke-width="1.9" />
    </button>

    <!-- Nombre del negocio + badge editorial - Centro -->
    <div class="flex-1 min-w-0 flex items-center justify-center gap-2.5">
      <component
        :is="logoLinkComponent"
        :to="logoLinkRoute"
        class="min-w-0 flex items-center gap-2 cursor-pointer rounded-lg px-1.5 py-1 wala-focus"
        @click="handleLogoClick"
      >
        <h1
          class="font-display font-extrabold text-base sm:text-lg tracking-tight text-wala-ink truncate hover:text-wala-primary transition-colors"
        >
          {{ displayName.toUpperCase() }}
        </h1>
      </component>

      <!-- Badge Premium/Gratis editorial con BrightCrown -->
      <button
        v-if="isPremium"
        type="button"
        @click="handleBadgeClick"
        :class="[
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-display font-bold border transition-colors shrink-0 wala-focus',
          isMax
            ? 'bg-wala-ink text-wala-highlight border-wala-ink hover:opacity-90'
            : 'bg-wala-primary-soft border-wala-primary/30 text-wala-primary hover:bg-wala-primary/10',
        ]"
      >
        <BrightCrown class="w-3.5 h-3.5 shrink-0" />
        <span>{{ isMax ? "Max" : "Pro" }}</span>
      </button>
      <button
        v-else
        type="button"
        @click="handleBadgeClick"
        class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-display font-semibold bg-wala-muted border border-wala-divider text-wala-ink-secondary hover:bg-wala-divider/60 transition-colors shrink-0 wala-focus"
      >
        <Crown class="w-3.5 h-3.5 shrink-0" />
        <span>Free</span>
      </button>
    </div>

    <!-- Ayuda y soporte (absorbe FloatingActionButtons y despeja bottom-right) -->
    <div ref="supportMenuRef" class="relative shrink-0">
      <button
        type="button"
        data-tour="quick-action"
        @click="toggleSupportMenu"
        aria-label="Ayuda y soporte"
        :aria-expanded="supportMenuOpen"
        class="w-11 h-11 -mr-2 rounded-lg text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors relative wala-focus"
      >
        <HelpCircle class="w-5 h-5" stroke-width="1.8" />
        <span
          v-if="showNewTourBadge"
          class="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-wala-primary"
        ></span>
      </button>

      <!-- Menú editorial de Ayuda / Tour -->
      <div
        v-if="supportMenuOpen"
        class="wala-slide absolute right-0 mt-1.5 w-60 bg-wala-surface border border-wala-divider rounded-xl shadow-sm p-1.5 z-50 space-y-0.5"
      >
        <button
          type="button"
          @click="openFeedbackModal"
          class="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-wala-ink hover:bg-wala-muted flex items-center gap-2.5 transition-colors wala-focus"
        >
          <Megaphone class="w-4 h-4 text-wala-primary shrink-0" />
          <span>Reportar un problema</span>
        </button>

        <button
          v-if="hasTourForCurrentRoute"
          type="button"
          @click="handleStartTour"
          :disabled="isTourActive"
          class="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-wala-ink hover:bg-wala-muted flex items-center justify-between gap-2 transition-colors disabled:opacity-60 wala-focus"
        >
          <span class="flex items-center gap-2.5">
            <Flash class="w-4 h-4 text-wala-system shrink-0" />
            <span>{{ isTourActive ? "Tour en progreso" : "Ver tour guiado" }}</span>
          </span>
          <span
            v-if="showNewTourBadge"
            class="px-2 py-0.5 rounded-full bg-wala-primary-soft text-wala-primary text-xs font-semibold"
          >
            Nuevo
          </span>
        </button>
      </div>
    </div>

    <!-- Modal de Feedback -->
    <FeedbackModal v-model="showFeedbackModal" />
  </header>
</template>

<script setup>
import { ref, watch, computed, onMounted, onUnmounted } from "vue";
import { useAuthStore } from "@/stores/authStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useRoute, useRouter } from "vue-router";
import {
  Menu,
  BrightCrown,
  Crown,
  HelpCircle,
  Megaphone,
  Flash,
} from "@iconoir/vue";
import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useBusinessOnboardingFlowStore } from "@/stores/businessOnboardingFlowStore";
import { useSubscription } from "@/composables/useSubscription";
import { useOnboarding } from "@/composables/useOnboarding";
import FeedbackModal from "@/components/Dashboard/FeedbackModal.vue";

const { isPremium, isMax } = useSubscription();
const {
  startTour,
  isActive: isTourActive,
  hasTourForCurrentRoute,
  hasCompletedTour,
  getCurrentConfig,
} = useOnboarding();

// ✅ Definir props opcionales
const props = defineProps({
  contextName: {
    type: String,
    default: null,
  },
  facilitatorMode: {
    type: Boolean,
    default: false,
  },
  facilitatorHomeRoute: {
    type: String,
    default: "/programs",
  },
});

// ✅ Definir el emit para comunicarse con el componente padre
const emit = defineEmits(["toggle-sidebar"]);

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const transactionStore = useTransactionStore();
const flow = useTransactionFlowStore();
const onboardingFlowStore = useBusinessOnboardingFlowStore();

const displayName = ref("WALA");
const supportMenuOpen = ref(false);
const showFeedbackModal = ref(false);
const supportMenuRef = ref(null);
const showNewTourBadge = ref(false);

const checkTourCompletion = async () => {
  const config = getCurrentConfig();
  if (config && authStore.user?.uid) {
    const completed = await hasCompletedTour(config.id);
    showNewTourBadge.value = !completed;
  } else {
    showNewTourBadge.value = false;
  }
};

const toggleSupportMenu = () => {
  supportMenuOpen.value = !supportMenuOpen.value;
};

const openFeedbackModal = () => {
  supportMenuOpen.value = false;
  showFeedbackModal.value = true;
};

const handleStartTour = () => {
  supportMenuOpen.value = false;
  if (!isTourActive.value) {
    startTour(true);
    showNewTourBadge.value = false;
  }
};

const handleSupportClickOutside = (event) => {
  if (supportMenuRef.value && !supportMenuRef.value.contains(event.target)) {
    supportMenuOpen.value = false;
  }
};

onMounted(() => {
  document.addEventListener("click", handleSupportClickOutside);
  checkTourCompletion();
});

onUnmounted(() => {
  document.removeEventListener("click", handleSupportClickOutside);
});

// Computed para obtener el businessId actual
const currentBusinessId = computed(() => {
  const id =
    route.params.businessId ||
    businessStore.business?.id ||
    userStore.currentBusiness?.businessId ||
    null;

  console.log("🔍 Header currentBusinessId:", {
    routeParam: route.params.businessId,
    businessStoreId: businessStore.business?.id,
    userStoreBusiness: userStore.currentBusiness?.businessId,
    finalId: id,
  });

  return id;
});

// Computed para el componente del logo (RouterLink o div)
const logoLinkComponent = computed(() => {
  if (props.facilitatorMode) {
    return "RouterLink";
  }
  return currentBusinessId.value ? "RouterLink" : "div";
});

// Computed para la ruta del logo
const logoLinkRoute = computed(() => {
  if (props.facilitatorMode) {
    return props.facilitatorHomeRoute;
  }
  if (currentBusinessId.value) {
    return {
      name: "BusinessDashboard",
      params: { businessId: currentBusinessId.value },
    };
  }
  return undefined;
});

// ✅ Función para manejar el click en el logo - mantiene @click.stop y agrega reset
const handleLogoClick = (event) => {
  event.stopPropagation(); // Equivalente a @click.stop
  flow.resetFlow();
  transactionStore.resetTransactionToAdd();
};

// Función para manejar el click en el badge Premium/Gratis
const handleBadgeClick = (event) => {
  event.stopPropagation();

  if (isPremium.value) {
    // Si ya es premium, ir al dashboard
    if (currentBusinessId.value) {
      flow.resetFlow();
      transactionStore.resetTransactionToAdd();
      // Navegar al dashboard si no estamos ya allí
      if (route.name !== "BusinessDashboard") {
        router.push({
          name: "BusinessDashboard",
          params: { businessId: currentBusinessId.value },
        });
      }
    }
  } else {
    // Si es gratis/free, redirigir a premium
    router.push(`/business/${route.params.businessId}/premium`);
  }
};

const businessName = computed(() => {
  const currentBusiness = businessStore.business;
  return (
    currentBusiness?.businessName ||
    currentBusiness?.nombre ||
    currentBusiness?.name ||
    null
  );
});

// Watch para actualizar el título dinámicamente
watch(
  () => authStore.user,
  (newUser) => {
    if (!newUser) {
      displayName.value = "WALA";
    } else {
      // Si viene contextName desde props (FacilitatorLayout), usarlo
      displayName.value = props.contextName || businessName.value || "WALA";
    }
  },
  { immediate: true },
);

// También observar si cambia el negocio seleccionado
watch(
  () => businessStore.business,
  () => {
    if (authStore.user) {
      displayName.value = props.contextName || businessName.value || "WALA";
    }
  },
);

// Observar cambios en contextName (para FacilitatorLayout)
watch(
  () => props.contextName,
  (newName) => {
    if (newName) {
      displayName.value = newName;
    }
  },
  { immediate: true },
);

// Watch reactivo para el nombre del onboarding
watch(
  () => onboardingFlowStore.businessOnboardingData.nombre,
  (newName) => {
    // Solo actualizar si estamos en la ruta de onboarding y hay un nombre
    if (newName && route.name === "BusinessOnboarding") {
      displayName.value = newName;
    }
  },
);

// Watch para actualizar cuando cambias de ruta (especialmente después de crear negocio)
watch(
  () => route.name,
  () => {
    // Si sales del onboarding, actualizar con el nombre del negocio actual
    if (route.name !== "BusinessOnboarding") {
      if (authStore.user) {
        displayName.value = props.contextName || businessName.value || "WALA";
      }
    }
    supportMenuOpen.value = false;
    checkTourCompletion();
  },
);
</script>
