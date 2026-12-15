<template>
  <div
    class="flex min-h-full flex-col bg-white bg-wala-surface"
    style="background-color: var(--wala-surface, #ffffff)"
  >
    <!-- Header negocio -->
    <div class="p-4 border-b border-wala-divider space-y-3">
      <!-- Info del negocio -->
      <div class="flex items-center gap-3">
        <div
          class="relative w-11 h-11 rounded-xl bg-wala-primary-soft border border-wala-primary/25 text-wala-primary flex items-center justify-center shrink-0"
        >
          <span class="font-display font-extrabold text-base">
            {{ businessInitial }}
          </span>
          <!-- Indicador activo -->
          <div
            class="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-wala-in rounded-full border-2 border-wala-surface"
          ></div>
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-display text-sm font-bold text-wala-ink truncate leading-tight">
            {{ businessDisplayName }}
          </p>
          <p class="text-xs text-wala-ink-muted truncate mt-0.5">
            {{ businessDepartment }}
          </p>
        </div>
        <button
          type="button"
          class="w-9 h-9 flex items-center justify-center rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted transition-colors wala-focus"
          @click="$emit('close')"
          aria-label="Cerrar menú"
          title="Cerrar"
        >
          <Xmark class="w-4 h-4" />
        </button>
      </div>

      <!-- Selector de negocio (si tiene múltiples) -->
      <button
        v-if="showBusinessSelector"
        type="button"
        @click="$emit('toggle-business-selector')"
        class="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 rounded-lg border border-wala-divider bg-wala-paper hover:bg-wala-muted text-xs font-semibold text-wala-ink transition-colors wala-focus"
      >
        <svg
          class="w-4 h-4 text-wala-ink-muted"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.8"
            d="M8 9l4-4 4 4m0 6l-4 4-4-4"
          />
        </svg>
        <span>Cambiar de negocio</span>
      </button>
    </div>

    <!-- Navegación -->
    <nav class="flex-1 p-4 space-y-1 overflow-y-auto">
      <SidebarSection :items="mainItems" />

      <!-- Divider para admin items -->
      <div v-if="adminItems?.length" class="pt-3 pb-2">
        <div class="border-t border-wala-divider"></div>
      </div>
      <SidebarSection v-if="adminItems?.length" :items="adminItems" />

      <!-- Divider para account items -->
      <div class="pt-3 pb-2">
        <div class="border-t border-wala-divider"></div>
      </div>
      <SidebarSection :items="accountItems" />
    </nav>

    <!-- Footer -->
    <div class="border-t border-wala-divider p-4">
      <button
        type="button"
        @click="$emit('logout')"
        class="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 rounded-lg text-sm font-medium text-wala-ink-secondary hover:text-wala-out hover:bg-wala-out-soft transition-colors wala-focus"
      >
        <LogOut class="w-4 h-4" />
        <span>Cerrar sesión</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { Xmark, LogOut } from "@iconoir/vue";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import SidebarSection from "@/components/layout/SidebarSection.vue";

const props = defineProps({
  currentBusiness: Object,
  mainItems: Array,
  adminItems: Array,
  accountItems: Array,
  showBusinessSelector: Boolean,
});
defineEmits(["close", "logout", "toggle-business-selector"]);

const businessStore = useBusinessStore();
const userStore = useUserStore();

// Computed properties reactivos que se actualizan automáticamente
const businessInitial = computed(() => {
  const business = businessStore.business;
  const userBusiness = userStore.currentBusiness;

  // Prioridad: 1. prop current-business, 2. businessStore, 3. userStore
  const name =
    props.currentBusiness?.businessName ||
    business?.businessName ||
    business?.businessName ||
    userBusiness?.businessName ||
    "WALA";
  return name.charAt(0).toUpperCase() || "W";
});

const businessDisplayName = computed(() => {
  const business = businessStore.business;
  const userBusiness = userStore.currentBusiness;

  return business?.businessName || "WALA";
});

const businessDepartment = computed(() => {
  const business = businessStore.business;
  const userBusiness = userStore.currentBusiness;

  return (
    props.currentBusiness?.departamento ||
    business?.departamento ||
    userBusiness?.departamento ||
    "Negocio activo"
  );
});
</script>
