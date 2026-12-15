<template>
  <div
    v-if="variant === 'rows'"
    class="divide-y divide-wala-divider"
    role="status"
    aria-label="Cargando contenido"
  >
    <div
      v-for="index in rows"
      :key="index"
      class="py-3.5 flex items-center justify-between gap-4"
    >
      <div class="space-y-2 flex-1 min-w-0">
        <div class="h-3 w-24 bg-wala-muted rounded animate-pulse"></div>
        <div class="h-4 w-44 max-w-full bg-wala-muted rounded animate-pulse"></div>
      </div>
      <div class="h-5 w-20 bg-wala-muted rounded animate-pulse shrink-0"></div>
    </div>
  </div>

  <div
    v-else-if="variant === 'card'"
    class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5 space-y-3"
    role="status"
    aria-label="Cargando tarjeta"
  >
    <div class="h-3.5 w-32 bg-wala-muted rounded animate-pulse"></div>
    <div class="h-7 w-48 max-w-full bg-wala-muted rounded animate-pulse"></div>
    <div class="h-3.5 w-full bg-wala-muted rounded animate-pulse"></div>
  </div>

  <div
    v-else
    class="h-4 w-full bg-wala-muted rounded animate-pulse"
    role="status"
    aria-label="Cargando"
  ></div>
</template>

<script setup>
/**
 * Skeleton editorial reutilizable sobre superficie bg-wala-muted.
 */
defineProps({
  variant: {
    type: String,
    default: "rows",
    validator: (value) => ["rows", "card", "line"].includes(value),
  },
  rows: {
    type: Number,
    default: 3,
  },
});
</script>
