<template>
  <div
    v-if="visible"
    class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
  >
    <div class="flex items-start gap-3.5 flex-1 min-w-0">
      <!-- Icon container -->
      <div
        class="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        :class="iconContainerClasses"
      >
        <TaskList v-if="currentState === 'incomplete'" class="w-5 h-5" />
        <Gift v-else-if="currentState === 'eligible'" class="w-5 h-5" />
        <BrightCrown v-else-if="currentState === 'active'" class="w-5 h-5" />
        <InfoCircle v-else-if="currentState === 'expired'" class="w-5 h-5" />
        <BrightCrown v-else class="w-5 h-5" />
      </div>

      <div class="space-y-1.5 flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span
            class="px-2.5 py-0.5 rounded-full font-display text-xs font-bold uppercase tracking-wider"
            :class="badgeClasses"
          >
            {{ badgeText }}
          </span>
          <span
            v-if="isTrialActive"
            class="text-xs font-semibold text-wala-primary bg-wala-primary-soft px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"
          >
            <Flash class="w-3.5 h-3.5" />
            <span>Modo Pro Activo</span>
          </span>
        </div>

        <h3 class="font-display text-base font-bold text-wala-ink leading-snug">
          {{ titleText }}
        </h3>

        <p class="text-xs sm:text-sm text-wala-ink-secondary max-w-xl">
          {{ descriptionText }}
        </p>

        <!-- Progress bar for incomplete profile -->
        <div
          v-if="showProfileProgress"
          class="pt-1.5 flex items-center gap-3 flex-wrap sm:flex-nowrap"
        >
          <div
            class="w-36 h-2 bg-wala-muted rounded-full overflow-hidden shrink-0"
          >
            <div
              class="h-full bg-wala-system transition-all duration-300 rounded-full"
              :style="{ width: `${completionPercentage}%` }"
            ></div>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-semibold text-wala-ink-secondary tabular-nums">
              {{ completionPercentage }}% completado
            </span>
            <span
              v-if="missingFields.length > 0"
              class="text-xs text-wala-ink font-medium bg-wala-highlight px-2 py-0.5 rounded-lg"
            >
              Falta: {{ missingFields[0] }}
            </span>
          </div>
        </div>

        <!-- Progress bar for active trial -->
        <div
          v-if="isTrialActive && daysRemaining !== null"
          class="pt-1.5 flex items-center gap-3"
        >
          <div
            class="w-36 h-2 bg-wala-primary-soft rounded-full overflow-hidden shrink-0"
          >
            <div
              class="h-full bg-wala-primary rounded-full"
              :style="{ width: `${(daysRemaining / 5) * 100}%` }"
            ></div>
          </div>
          <span class="text-xs font-semibold text-wala-primary tabular-nums">
            Quedan {{ daysRemaining }} día{{ daysRemaining !== 1 ? "s" : "" }} de prueba
          </span>
        </div>
      </div>
    </div>

    <!-- Action Button -->
    <div
      v-if="actionText"
      class="flex items-center w-full md:w-auto justify-end shrink-0"
    >
      <button
        type="button"
        @click="handleAction"
        :disabled="isActivating"
        class="w-full md:w-auto min-h-[44px] px-4 rounded-xl font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 wala-focus"
        :class="actionButtonClasses"
      >
        <span
          v-if="isActivating"
          class="wala-spin rounded-full h-3.5 w-3.5 border-2 border-current border-t-transparent"
        ></span>
        <template v-else>
          <span>{{ actionText }}</span>
          <NavArrowRight class="w-4 h-4 shrink-0" />
        </template>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/authStore";
import { useUserStore } from "@/stores/useUserStore";
import { useProfileCompletion } from "@/composables/useProfileCompletion";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";
import { TaskList, Gift, BrightCrown, InfoCircle, Flash, NavArrowRight } from "@iconoir/vue";

const router = useRouter();
const authStore = useAuthStore();
const userStore = useUserStore();
const toast = useToast();

const { isProfileComplete, completionPercentage, missingFields } =
  useProfileCompletion();
const {
  isTrialActive,
  isTrialExpired,
  subscription,
  daysRemaining,
  activateTrial,
  goToPlans,
} = useSubscription();

const isActivating = ref(false);
const isLoadingProfile = ref(true);

onMounted(async () => {
  try {
    if (authStore.user?.uid) {
      if (!userStore.userProfile) {
        await userStore.loadUserProfile(authStore.user.uid);
      }
    }
  } catch (error) {
    console.error("Error loading user profile in TrialActivationBanner:", error);
  } finally {
    isLoadingProfile.value = false;
  }
});

// Determine the state of the trial/profile
// States: 'incomplete' | 'eligible' | 'active' | 'expired' | 'hidden'
const currentState = computed(() => {
  const sub = subscription.value;

  // If active trial
  if (isTrialActive.value) {
    return "active";
  }

  // If trial has been used and they are currently free
  if (sub?.trialUsed && (!sub?.plan || sub?.plan === "free")) {
    return "expired";
  }

  // If already premium/pro/max active (paid plan)
  if (sub?.plan && sub?.plan !== "free" && sub?.status === "active") {
    return "hidden";
  }

  // If profile is complete but trial not started
  if (isProfileComplete.value) {
    return "eligible";
  }

  // If profile is incomplete and trial not used
  return "incomplete";
});

const visible = computed(() => {
  if (isLoadingProfile.value || !userStore.userProfile) {
    return false;
  }
  return currentState.value !== "hidden";
});

const badgeText = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "Perfil Pendiente";
    case "eligible":
      return "¡Listo para Activar!";
    case "active":
      return "Prueba Gratuita Pro";
    case "expired":
      return "Prueba Terminada";
    default:
      return "";
  }
});

const titleText = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "Consigue 5 días de Plan Pro Gratis";
    case "eligible":
      return "¡Tu perfil está listo!";
    case "active":
      return "Disfrutando de 5 días Pro";
    case "expired":
      return "Tu prueba gratuita ha terminado";
    default:
      return "";
  }
});

const descriptionText = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "Completa los datos de tu perfil (especialmente el teléfono de contacto) para desbloquear todos los reportes avanzados y funcionalidades Pro y Max.";
    case "eligible":
      return "Ya has ingresado tus datos de contacto obligatorios. Activa ahora mismo tu período de prueba Pro por 5 días sin costo.";
    case "active":
      return "Tienes acceso total a todas las herramientas avanzadas para potenciar tu negocio. ¡Aprovéchalas al máximo!";
    case "expired":
      return "Esperamos que hayas disfrutado del plan Pro. Actualiza hoy mismo para no perder el acceso a tus reportes avanzados y límites ampliados.";
    default:
      return "";
  }
});

const showProfileProgress = computed(() => currentState.value === "incomplete");

const actionText = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "Completar Perfil";
    case "eligible":
      return "Activar Prueba";
    case "active":
      return "Ver Detalles del Plan";
    case "expired":
      return "Ver Planes";
    default:
      return "";
  }
});

// Tailwind UI configurations (5 roles semánticos)
const iconContainerClasses = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "bg-wala-system-soft text-wala-system";
    case "eligible":
      return "bg-wala-in-soft text-wala-in";
    case "active":
      return "bg-wala-primary-soft text-wala-primary";
    case "expired":
      return "bg-wala-highlight text-wala-ink";
    default:
      return "bg-wala-muted text-wala-ink-secondary";
  }
});

const badgeClasses = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "bg-wala-system-soft text-wala-system";
    case "eligible":
      return "bg-wala-in-soft text-wala-in";
    case "active":
      return "bg-wala-primary-soft text-wala-primary";
    case "expired":
      return "bg-wala-highlight text-wala-ink";
    default:
      return "bg-wala-muted text-wala-ink-secondary";
  }
});

const actionButtonClasses = computed(() => {
  switch (currentState.value) {
    case "incomplete":
      return "bg-wala-system hover:bg-wala-system-hover text-white";
    case "eligible":
      return "bg-wala-in hover:opacity-90 text-white";
    case "active":
      return "border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink";
    case "expired":
      return "bg-wala-primary hover:bg-wala-primary-hover text-white";
    default:
      return "bg-wala-ink hover:opacity-90 text-white";
  }
});

const handleAction = async () => {
  switch (currentState.value) {
    case "incomplete":
      router.push("/profile");
      break;
    case "eligible":
      isActivating.value = true;
      try {
        const success = await activateTrial(authStore.user?.uid);
        if (success) {
          toast.success("¡Prueba gratuita de 5 días de plan Pro activada! 🚀", {
            duration: 4000,
          });
        }
      } catch (err) {
        console.error(err);
        toast.error(err.message || "Error al activar la prueba gratuita.");
      } finally {
        isActivating.value = false;
      }
      break;
    case "active":
    case "expired":
      goToPlans();
      break;
  }
};
</script>
