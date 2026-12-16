<template>
  <div
    role="button"
    tabindex="0"
    @click="$emit('click')"
    @keydown.enter="$emit('click')"
    @keydown.space.prevent="$emit('click')"
    class="bg-wala-surface border border-wala-divider hover:border-wala-ink/35 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer wala-focus text-left"
  >
    <!-- Zona Superior: Identidad y Estado -->
    <div>
      <div class="flex items-start justify-between gap-3">
        <h3 class="font-display text-base sm:text-lg font-bold text-wala-ink truncate flex-1 leading-tight">
          {{ supplier.name }}
        </h3>
        <NavArrowRight class="w-5 h-5 text-wala-ink-muted shrink-0" aria-hidden="true" />
      </div>

      <!-- Pills de Tipo y Estado Financiero -->
      <div class="flex flex-wrap items-center gap-1.5 mt-2">
        <span
          v-if="supplier.isPartner"
          class="bg-wala-system-soft text-wala-system rounded-full px-2.5 py-0.5 text-xs font-semibold"
        >
          Socio de Acopio
        </span>
        <span
          v-else
          class="bg-wala-paper border border-wala-divider text-wala-ink-secondary rounded-full px-2.5 py-0.5 text-xs font-medium"
        >
          Proveedor
        </span>

        <span
          v-if="(supplier.pendingBalance || 0) > 0"
          class="bg-wala-out-soft text-wala-out rounded-full px-2.5 py-0.5 text-xs font-semibold"
        >
          Con deuda
        </span>
        <span
          v-else
          class="bg-wala-in-soft text-wala-in rounded-full px-2.5 py-0.5 text-xs font-semibold"
        >
          Al día
        </span>
      </div>

      <!-- Contacto discreto -->
      <div
        v-if="supplier.rucOrDni || supplier.phone"
        class="text-xs text-wala-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5"
      >
        <span v-if="supplier.rucOrDni" class="inline-flex items-center gap-1.5 font-mono tabular-nums">
          <Page class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{{ supplier.rucOrDni }}</span>
        </span>
        <span v-if="supplier.phone" class="inline-flex items-center gap-1.5 tabular-nums">
          <Phone class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{{ supplier.phone }}</span>
        </span>
      </div>
    </div>

    <!-- Zona Inferior Financiera (Protagonista en < 3s) -->
    <div class="border-t border-wala-divider pt-3.5 grid grid-cols-2 divide-x divide-wala-divider">
      <div class="pr-3">
        <span class="block text-xs text-wala-ink-muted">Total comprado</span>
        <span class="block font-display text-lg sm:text-xl font-extrabold text-wala-ink tabular-nums mt-0.5">
          S/ {{ (supplier.totalExpenses || 0).toFixed(2) }}
        </span>
      </div>

      <div class="pl-3.5">
        <span class="block text-xs text-wala-ink-muted">Saldo pendiente</span>
        <span
          :class="[
            'block font-display text-lg sm:text-xl font-extrabold tabular-nums mt-0.5',
            (supplier.pendingBalance || 0) > 0 ? 'text-wala-out' : 'text-wala-ink-muted'
          ]"
        >
          S/ {{ (supplier.pendingBalance || 0).toFixed(2) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { NavArrowRight, Page, Phone } from "@iconoir/vue";

defineProps({
  supplier: {
    type: Object,
    required: true,
  },
});

defineEmits(["click"]);
</script>
