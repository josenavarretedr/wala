<template>
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-6 text-center space-y-2.5"
  >
    <div class="doodle-multiply flex justify-center" aria-hidden="true">
      <svg width="76" height="64" viewBox="0 0 220 190" fill="none">
        <rect width="220" height="190" fill="#FFFFFF" />
        <path
          d="M 52 54 L 110 30 L 168 54 L 168 134 L 110 160 L 52 134 Z"
          fill="#FFFFFF"
          stroke="#111827"
          stroke-width="6"
          stroke-linejoin="round"
        />
        <path
          d="M 52 54 L 110 78 L 168 54 M 110 78 L 110 160"
          stroke="#2F6F73"
          stroke-width="5"
          stroke-linejoin="round"
        />
        <path
          d="M 40 156 L 180 38"
          stroke="#E35336"
          stroke-width="6"
          stroke-linecap="round"
        />
      </svg>
    </div>
    <h4 class="font-display text-sm font-bold text-wala-ink">
      Control de inventario desactivado
    </h4>
    <p class="text-xs text-wala-ink-muted max-w-xs mx-auto">
      Este producto no realiza seguimiento de stock.
    </p>
  </div>
</template>
