<template>
  <!-- Columna 1 unificada (móvil + desktop sin duplicación de template) -->
  <div class="space-y-4">
    <!-- Widget de racha -->
    <StreakWidget
      :compact="true"
      class="bg-wala-surface border border-wala-divider rounded-xl"
    />

    <!-- Grid 4 columnas: 3 apps principales + botón "+ Más Apps" -->
    <div data-tour="micro-apps" class="grid grid-cols-4 gap-2.5 sm:gap-3.5">
      <button
        v-for="item in mainApps"
        :key="item.id"
        type="button"
        :class="[
          'bg-wala-surface border border-wala-divider rounded-xl p-3 sm:p-4 min-h-[96px] lg:min-h-[128px] flex flex-col items-center justify-center gap-2 transition-colors wala-focus',
          getValue(item.available)
            ? getHoverBorderClass(item.role)
            : 'opacity-50 cursor-not-allowed',
        ]"
        @click="handleAppClick(item)"
      >
        <component
          :is="item.icon"
          :class="[
            'w-6 h-6 sm:w-8 sm:h-8 shrink-0',
            getValue(item.available)
              ? getIconRoleClass(item.role)
              : 'text-wala-ink-muted',
          ]"
        />
        <span
          :class="[
            'text-xs sm:text-sm font-medium text-center leading-tight',
            getValue(item.available)
              ? 'text-wala-ink'
              : 'text-wala-ink-muted',
          ]"
        >
          {{ getValue(item.name) }}
        </span>
        <span
          v-if="!getValue(item.available)"
          class="text-xs text-wala-ink-muted"
        >
          Próximamente
        </span>
      </button>

      <!-- Botón "Más Apps" -->
      <button
        type="button"
        class="bg-wala-primary-soft border border-wala-primary/30 hover:border-wala-primary rounded-xl p-3 sm:p-4 min-h-[96px] lg:min-h-[128px] flex flex-col items-center justify-center gap-2 transition-colors wala-focus"
        @click="showBottomSheet = true"
      >
        <Plus class="w-6 h-6 sm:w-8 sm:h-8 text-wala-primary shrink-0" />
        <span class="text-xs sm:text-sm font-semibold text-wala-primary text-center leading-tight">
          Más Apps
        </span>
      </button>
    </div>
  </div>

  <!-- Bottom Sheet / Modal de Todas las Aplicaciones -->
  <Teleport to="body">
    <!-- Overlay -->
    <div
      v-if="showBottomSheet"
      class="fixed inset-0 z-40 bg-wala-ink/40 wala-fade"
      @click="showBottomSheet = false"
    ></div>

    <!-- Panel adaptable (Bottom Sheet en móvil, Modal en desktop) -->
    <div
      v-if="showBottomSheet"
      class="fixed inset-0 z-50 flex items-end lg:items-center justify-center pointer-events-none p-0 lg:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Todas las aplicaciones"
        class="wala-sheet pointer-events-auto w-full lg:max-w-2xl bg-wala-surface border-t lg:border border-wala-divider rounded-t-2xl lg:rounded-xl max-h-[85vh] lg:max-h-[80vh] overflow-y-auto"
      >
        <!-- Handle visual (solo móvil) -->
        <div class="flex justify-center pt-3 pb-1 lg:hidden">
          <div class="w-10 h-1 rounded-full bg-wala-divider"></div>
        </div>

        <!-- Header -->
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-wala-divider">
          <div>
            <h2 class="font-display text-lg font-bold text-wala-ink">
              Todas las aplicaciones
            </h2>
            <p class="text-xs text-wala-ink-muted">
              Selecciona un módulo operativo
            </p>
          </div>
          <button
            type="button"
            @click="showBottomSheet = false"
            aria-label="Cerrar aplicaciones"
            class="w-10 h-10 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors wala-focus"
          >
            <Xmark class="w-5 h-5" />
          </button>
        </div>

        <!-- Grupos de aplicaciones -->
        <div class="p-4 space-y-4 pb-[env(safe-area-inset-bottom,16px)] lg:pb-5">
          <!-- Grupo 1: Operación diaria -->
          <div v-if="dailyOperationApps.length > 0" class="space-y-2.5">
            <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              Operación diaria
            </p>
            <div class="grid grid-cols-4 gap-2.5">
              <button
                v-for="item in dailyOperationApps"
                :key="'daily-' + item.id"
                type="button"
                :class="[
                  'p-3 rounded-xl border border-wala-divider bg-wala-paper flex flex-col items-center justify-center gap-1.5 text-center transition-colors wala-focus',
                  getValue(item.available)
                    ? getHoverBorderClass(item.role)
                    : 'opacity-50 cursor-not-allowed',
                ]"
                @click="handleAppClick(item)"
              >
                <component
                  :is="item.icon"
                  :class="[
                    'w-6 h-6 shrink-0',
                    getValue(item.available)
                      ? getIconRoleClass(item.role)
                      : 'text-wala-ink-muted',
                  ]"
                />
                <span class="font-display text-xs font-semibold text-wala-ink leading-tight">
                  {{ getValue(item.name) }}
                </span>
              </button>
            </div>
          </div>

          <!-- Grupo 2: Gestión y cuentas -->
          <div
            v-if="managementApps.length > 0"
            class="pt-4 border-t border-wala-divider space-y-2.5"
          >
            <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              Gestión y cuentas
            </p>
            <div class="grid grid-cols-4 gap-2.5">
              <button
                v-for="item in managementApps"
                :key="'mgmt-' + item.id"
                type="button"
                :class="[
                  'p-3 rounded-xl border border-wala-divider bg-wala-paper flex flex-col items-center justify-center gap-1.5 text-center transition-colors wala-focus',
                  getValue(item.available)
                    ? getHoverBorderClass(item.role)
                    : 'opacity-50 cursor-not-allowed',
                ]"
                @click="handleAppClick(item)"
              >
                <component
                  :is="item.icon"
                  :class="[
                    'w-6 h-6 shrink-0',
                    getValue(item.available)
                      ? getIconRoleClass(item.role)
                      : 'text-wala-ink-muted',
                  ]"
                />
                <span class="font-display text-xs font-semibold text-wala-ink leading-tight">
                  {{ getValue(item.name) }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onUnmounted, watch } from "vue";
import StreakWidget from "./StreakWidget.vue";
import {
  GraphUp,
  BoxIso,
  GraphDown,
  Reports,
  Group,
  Community,
  ClipboardCheck,
  Clock,
  Hourglass,
  SeaAndSun,
  Wallet,
  Page,
  Plus,
  Xmark,
} from "@iconoir/vue";
import { useUserStore } from "@/stores/useUserStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useToast } from "@/composables/useToast";

// Props
const props = defineProps({
  businessId: {
    type: String,
    default: null,
  },
});

// Emits
const emit = defineEmits(["navigateToApp"]);

// Stores
const userStore = useUserStore();
const businessStore = useBusinessStore();
const { info: toastInfo } = useToast();

// Estado del bottom sheet
const showBottomSheet = ref(false);

// Datos de microaplicaciones mapeados a los 5 roles semánticos
const allMicroApps = ref([
  {
    id: 1,
    name: "Ventas",
    route: "/sales",
    available: true,
    icon: GraphUp,
    role: "in",
    group: "daily",
    moduleKey: "sales",
  },
  {
    id: 2,
    name: "Gastos",
    route: "/expenses",
    available: true,
    icon: GraphDown,
    role: "out",
    group: "daily",
    moduleKey: "expenses",
  },
  {
    id: 3,
    name: "Inventario",
    route: "/inventory",
    available: true,
    icon: BoxIso,
    role: "system",
    group: "daily",
    moduleKey: "inventory",
  },
  {
    id: 4,
    name: "Órdenes",
    route: "/orders",
    available: false,
    icon: Clock,
    role: "ink",
    group: "daily",
    moduleKey: "orders",
  },
  {
    id: 5,
    name: "Clientes",
    route: "/clients",
    available: true,
    icon: Group,
    role: "ink",
    group: "management",
    moduleKey: "clients",
  },
  {
    id: 6,
    name: "Por Cobrar",
    route: "/accounts-receivable",
    available: true,
    icon: Page,
    role: "in",
    group: "management",
    moduleKey: "accountsReceivable",
  },
  {
    id: 7,
    name: "Proveedores",
    route: "/suppliers",
    available: true,
    icon: Community,
    role: "system",
    group: "management",
    moduleKey: "suppliers",
  },
  {
    id: 8,
    name: "Por Pagar",
    route: "/accounts-payable",
    available: true,
    icon: Hourglass,
    role: "out",
    group: "management",
    moduleKey: "accountsPayable",
  },
  {
    id: 9,
    name: "Resultados",
    route: "/income-statement",
    available: true,
    icon: Reports,
    role: "in",
    group: "management",
    moduleKey: "incomeStatement",
  },
  {
    id: 10,
    name: "Equipo",
    route: "/employees",
    available: true,
    icon: Community,
    role: "ink",
    group: "management",
    moduleKey: "employees",
  },
  {
    id: 11,
    name: "Acopio",
    route: "/acopio",
    available: true,
    icon: SeaAndSun,
    role: "system",
    group: "daily",
    moduleKey: "inventory",
    industry: "cooperativa_agricola",
  },
  {
    id: 12,
    name: "Cuentas",
    route: "/accounts",
    available: true,
    icon: Wallet,
    role: "system",
    group: "management",
    moduleKey: "accountsBalance",
  },
  {
    id: 13,
    name: "Plan Negocio",
    route: "/plan-de-negocio",
    available: true,
    icon: ClipboardCheck,
    role: "ink",
    group: "management",
    moduleKey: "businessPlan",
    isExternal: true,
    excludedIndustries: ["cooperativa_agricola"],
  },
]);

const ROLE_ICON_CLASSES = {
  in: "text-wala-in",
  out: "text-wala-out",
  system: "text-wala-system",
  primary: "text-wala-primary",
  ink: "text-wala-ink",
};

const ROLE_HOVER_BORDER_CLASSES = {
  in: "hover:border-wala-in",
  out: "hover:border-wala-out",
  system: "hover:border-wala-system",
  primary: "hover:border-wala-primary",
  ink: "hover:border-wala-ink",
};

const getIconRoleClass = (role) => ROLE_ICON_CLASSES[role] || "text-wala-ink";
const getHoverBorderClass = (role) =>
  ROLE_HOVER_BORDER_CLASSES[role] || "hover:border-wala-ink";

// Función helper para evaluar propiedades que pueden ser computed
const getValue = (value) => {
  return typeof value === "function" ? value.value : value;
};

// Filtrar aplicaciones según permisos y rol del usuario
const allowedMicroApps = computed(() => {
  const currentIndustry =
    businessStore.business?.industry || userStore.currentBusiness?.industry;
  return allMicroApps.value.filter((app) => {
    // 1. Verificar restricción de rol
    if (app.roleRestriction && userStore.getCurrentBusinessRole !== app.roleRestriction) {
      return false;
    }
    // 2. Verificar restricción de moduloKey
    if (app.moduleKey && !userStore.hasModuleAccess(app.moduleKey)) {
      return false;
    }
    // 3. Verificar restricción de rubro/industria
    if (app.industry && currentIndustry !== app.industry) {
      return false;
    }
    if (app.excludedIndustries?.includes(currentIndustry)) {
      return false;
    }
    return true;
  });
});

// Solo las 3 primeras apps permitidas para el grid principal
const mainApps = computed(() => allowedMicroApps.value.slice(0, 3));

// Grupos para el bottom sheet
const dailyOperationApps = computed(() =>
  allowedMicroApps.value.filter((app) => app.group === "daily"),
);
const managementApps = computed(() =>
  allowedMicroApps.value.filter((app) => app.group === "management"),
);

// Funciones
const handleAppClick = (app) => {
  const isAvailable = getValue(app.available);
  const appName = getValue(app.name);
  const appRoute = getValue(app.route);

  if (isAvailable) {
    const appData = {
      ...app,
      name: appName,
      route: appRoute,
      available: isAvailable,
    };
    emit("navigateToApp", appData);
    showBottomSheet.value = false;
  } else {
    toastInfo(`${appName} estará disponible próximamente`);
  }
};

// Manejar tecla ESC para cerrar bottom sheet
const handleEscKey = (event) => {
  if (event.key === "Escape") {
    showBottomSheet.value = false;
  }
};

watch(showBottomSheet, (newValue) => {
  if (newValue) {
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscKey);
  } else {
    document.body.style.overflow = "";
    document.removeEventListener("keydown", handleEscKey);
  }
});

onUnmounted(() => {
  document.removeEventListener("keydown", handleEscKey);
  document.body.style.overflow = "";
});
</script>
