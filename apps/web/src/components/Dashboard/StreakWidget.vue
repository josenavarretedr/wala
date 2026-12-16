<template>
  <!-- Widget de racha editorial -->
  <div
    data-tour="main-buttons"
    role="button"
    tabindex="0"
    :class="[
      'w-full transition-colors cursor-pointer flex flex-col justify-center wala-focus',
      compact
        ? 'p-4 sm:p-5'
        : 'bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 hover:border-wala-ink/30',
    ]"
    @click="goToStreakView"
    @keydown.enter.prevent="goToStreakView"
    @keydown.space.prevent="goToStreakView"
  >
    <!-- Grid de 2 columnas: [Icono+Número] | [Estados] -->
    <div class="grid grid-cols-[auto_1fr] gap-4 items-center">
      <!-- Columna 1: Icono + Número -->
      <div
        class="flex items-center gap-2.5 min-w-[96px] pr-3 border-r border-wala-divider"
      >
        <SnowFlake
          v-if="!isStreakActiveToday"
          class="w-8 h-8 text-wala-ink-muted shrink-0"
        />
        <FireFlame
          v-else
          class="w-8 h-8 text-wala-primary shrink-0"
        />

        <div>
          <p
            :class="[
              'font-display text-3xl font-extrabold tabular-nums leading-none',
              isStreakActiveToday ? 'text-wala-ink' : 'text-wala-ink-muted',
            ]"
          >
            {{ streakData?.current || 0 }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">
            {{ (streakData?.current || 0) === 1 ? "día" : "días" }}
          </p>
        </div>
      </div>

      <!-- Columna 2: Estados del día -->
      <div class="space-y-1.5 text-xs sm:text-sm">
        <!-- Apertura -->
        <div class="flex items-center gap-2">
          <SpinnerIcon
            v-if="updating"
            :class="[
              'w-3 h-3 shrink-0',
              hasOpeningToday ? 'text-wala-primary' : 'text-wala-divider',
            ]"
          />
          <span
            v-else
            :class="[
              'w-2 h-2 rounded-full shrink-0',
              hasOpeningToday ? 'bg-wala-primary' : 'bg-wala-divider',
            ]"
          ></span>
          <span
            :class="
              hasOpeningToday
                ? 'text-wala-ink font-medium'
                : 'text-wala-ink-muted'
            "
          >
            {{ hasOpeningToday ? "Día aperturado." : "Día aún no aperturado." }}
          </span>
        </div>

        <!-- Transacciones -->
        <div class="flex items-center gap-2">
          <SpinnerIcon
            v-if="updating"
            :class="[
              'w-3 h-3 shrink-0',
              hasTxnToday ? 'text-wala-primary' : 'text-wala-divider',
            ]"
          />
          <span
            v-else
            :class="[
              'w-2 h-2 rounded-full shrink-0',
              hasTxnToday ? 'bg-wala-primary' : 'bg-wala-divider',
            ]"
          ></span>
          <span
            :class="
              hasTxnToday
                ? 'text-wala-ink font-medium'
                : 'text-wala-ink-muted'
            "
          >
            {{
              hasTxnToday ? "Transacción hecha." : "Registra algún movimiento."
            }}
          </span>
        </div>

        <!-- Cierre -->
        <div class="flex items-center gap-2">
          <SpinnerIcon
            v-if="updating"
            :class="[
              'w-3 h-3 shrink-0',
              hasClosureToday ? 'text-wala-primary' : 'text-wala-divider',
            ]"
          />
          <span
            v-else
            :class="[
              'w-2 h-2 rounded-full shrink-0',
              hasClosureToday ? 'bg-wala-primary' : 'bg-wala-divider',
            ]"
          ></span>
          <span
            :class="
              hasClosureToday
                ? 'text-wala-ink font-medium'
                : 'text-wala-ink-muted'
            "
          >
            {{ hasClosureToday ? "Cierre completado." : "Día aún no cerrado." }}
          </span>
        </div>
      </div>
    </div>

    <!-- Línea de Copilot Assistance -->
    <div
      v-if="!compact && streakData && streakData.copilotAssistedSessions > 0"
      class="mt-3 pt-3 border-t border-wala-divider"
    >
      <div class="flex items-center justify-between text-xs">
        <span class="text-wala-ink-secondary">Sesiones asistidas</span>
        <span class="font-semibold text-wala-system tabular-nums">
          {{ streakData.copilotAssistedSessions }}
          {{ streakData.copilotAssistedSessions === 1 ? "vez" : "veces" }}
        </span>
      </div>
    </div>

    <!-- Línea dinámica adicional -->
    <div v-if="!compact && streakData" class="mt-2.5 text-center">
      <p class="text-xs text-wala-ink-muted">{{ motivationalText }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/firebaseInit";
import { FireFlame, SnowFlake } from "@iconoir/vue";
import { useDailySummary } from "@/composables/useDailySummary";
import SpinnerIcon from "@/components/ui/SpinnerIcon.vue";

// Props
const props = defineProps({
  compact: {
    type: Boolean,
    default: false,
  },
});

const route = useRoute();
const router = useRouter();

// Composable para dailySummary
const dailySummaryComposable = useDailySummary();

// Reactive data
const streakData = ref(null);
const dailySummary = ref(null);
const loading = ref(true);
const error = ref(null);
const showModal = ref(false);
const updating = ref(false);
let unsubscribeDailySummary = null;
let updateTimeout = null;

// Computed properties
const businessId = computed(() => route.params.businessId);

// Obtener flags de apertura, cierre y transacciones del dailySummary
const hasOpeningToday = computed(() => {
  if (!dailySummary.value) return false;
  return dailySummaryComposable.hasOpening(dailySummary.value);
});

const hasClosureToday = computed(() => {
  if (!dailySummary.value) return false;
  return dailySummaryComposable.hasClosure(dailySummary.value);
});

const hasTxnToday = computed(() => {
  if (!dailySummary.value) return false;
  return dailySummaryComposable.hasTxn(dailySummary.value);
});

// Verificar si la racha está activa HOY (con transacciones hoy)
const isStreakActiveToday = computed(() => {
  if (!streakData.value || streakData.value.current === 0) {
    console.log("Streak not active today: no streak data or current is 0");
    return false;
  }

  // Si no hay lastActiveDay, la racha no está activa hoy
  if (!streakData.value.lastActiveDay) {
    console.log("Streak not active today: no lastActiveDay");
    return false;
  }

  // Obtener el día actual en formato yyyy-MM-dd usando fecha LOCAL
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(now.getDate()).padStart(2, "0")}`;

  // lastActiveDay SIEMPRE es un string en formato yyyy-MM-dd
  // (setteado por streakManager.js en el backend)
  const lastActiveDay = streakData.value.lastActiveDay;

  // La racha solo está "encendida" si hay actividad HOY
  console.log(
    "🔥 [STREAK] Comparing lastActiveDay:",
    lastActiveDay,
    "with today:",
    today,
  );
  console.log("🔥 [STREAK] Current streak:", streakData.value.current);

  return lastActiveDay === today;
});

// Mostrar indicador de actualización brevemente
const showUpdatingIndicator = () => {
  updating.value = true;

  // Limpiar timeout anterior si existe
  if (updateTimeout) {
    clearTimeout(updateTimeout);
  }

  // Ocultar el indicador después de 600ms
  updateTimeout = setTimeout(() => {
    updating.value = false;
  }, 600);
};

// Formatear fecha
const formatDate = (timestamp) => {
  if (!timestamp) return "N/A";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

// Navigate to StreakView
const goToStreakView = () => {
  if (businessId.value) {
    router.push({
      name: "StreakView",
      params: { businessId: businessId.value },
    });
  }
};

// Load streak data from Firestore
const loadStreakData = () => {
  if (!businessId.value) {
    console.warn("No businessId found");
    loading.value = false;
    return;
  }

  const businessRef = doc(db, "businesses", businessId.value);

  // Escuchar cambios en tiempo real del streak
  const unsubscribeStreak = onSnapshot(
    businessRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const businessData = docSnap.data();
        streakData.value = businessData.streak || {
          mode: "auto",
          current: 0,
          max: 0,
          lastActiveDay: null,
          medianGap: 0,
          allowedGap: 5,
          copilotAssistedSessions: 0,
        };

        console.log("📊 Streak data loaded:", streakData.value);

        // Mostrar indicador de actualización (excepto en carga inicial)
        if (!loading.value) {
          showUpdatingIndicator();
        }
      } else {
        console.warn("Business document not found");
        streakData.value = null;
      }
      loading.value = false;
      error.value = null;
    },
    (err) => {
      console.error("Error loading streak data:", err);
      error.value = err.message;
      loading.value = false;
    },
  );

  // Escuchar cambios en tiempo real del dailySummary de hoy
  unsubscribeDailySummary = dailySummaryComposable.watchTodayDailySummary(
    (summary) => {
      dailySummary.value = summary;
      console.log("📊 DailySummary actualizado:", summary);

      // Mostrar indicador de actualización (excepto en carga inicial)
      if (!loading.value) {
        showUpdatingIndicator();
      }
    },
  );

  // Cleanup on unmount
  return () => {
    if (unsubscribeStreak) unsubscribeStreak();
    if (unsubscribeDailySummary) unsubscribeDailySummary();
  };
};

// Lifecycle
onMounted(() => {
  const cleanup = loadStreakData();

  // Guardar cleanup para usar en onUnmounted
  onUnmounted(() => {
    if (cleanup) cleanup();
    if (updateTimeout) clearTimeout(updateTimeout);
  });
});

// Watch businessId changes
watch(businessId, () => {
  if (businessId.value) {
    // Limpiar listeners anteriores
    if (unsubscribeDailySummary) {
      unsubscribeDailySummary();
      unsubscribeDailySummary = null;
    }
    loadStreakData();
  }
});

// Agregar computed para el texto motivacional (que estaba faltando)
const motivationalText = computed(() => {
  if (!streakData.value) return "";

  const current = streakData.value.current || 0;

  if (current === 0) return "¡Comienza tu racha hoy!";
  if (current < 7) return "¡Sigue así!";
  if (current < 30) return "¡Excelente progreso!";
  if (current < 90) return "¡Imparable!";
  return "¡Leyenda absoluta!";
});
</script>
