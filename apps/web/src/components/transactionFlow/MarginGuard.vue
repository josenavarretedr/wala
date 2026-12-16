<template>
  <div v-if="evaluation" class="mt-2 text-xs">
    <!-- Estado: OK (Verde wala-in) -->
    <div
      v-if="evaluation.status === 'ok'"
      class="flex items-center justify-between p-2.5 rounded-xl bg-wala-in-soft border border-wala-in/25 text-wala-in tabular-nums"
    >
      <div class="flex items-center gap-1.5 font-medium">
        <Check class="w-4 h-4 shrink-0" />
        <span>Margen saludable:</span>
        <strong class="font-bold">{{ evaluation.marginPct }}%</strong>
      </div>
      <span class="text-xs text-wala-in/90">
        Piso min: S/ {{ evaluation.floorPrice.toFixed(2) }}
      </span>
    </div>

    <!-- Estado: Debajo de Piso (Ámbar editorial wala-highlight) -->
    <div
      v-else-if="evaluation.status === 'below_floor'"
      class="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl bg-wala-highlight/70 border border-wala-divider text-wala-ink gap-1 tabular-nums"
    >
      <div class="flex items-center gap-1.5 font-semibold">
        <WarningTriangle class="w-4 h-4 text-wala-primary shrink-0" />
        <span>Margen bajo: {{ evaluation.marginPct }}%</span>
        <span class="text-xs font-normal text-wala-ink-secondary">
          (Piso: S/ {{ evaluation.floorPrice.toFixed(2) }})
        </span>
      </div>

      <div class="text-xs font-medium text-wala-ink flex items-center gap-1">
        <template v-if="action === 'require_manager' && !canBypass">
          <Lock class="w-3.5 h-3.5 text-wala-primary shrink-0" />
          <span class="font-semibold">Requiere autorización de Gerente</span>
        </template>
        <template v-else-if="action === 'block'">
          <WarningCircle class="w-3.5 h-3.5 text-wala-out shrink-0" />
          <span class="font-semibold text-wala-out">Venta bloqueada por política</span>
        </template>
        <template v-else>
          <span>Advertencia: bajo margen objetivo</span>
        </template>
      </div>
    </div>

    <!-- Estado: Debajo de Costo (Rojo crítico wala-out) -->
    <div
      v-else-if="evaluation.status === 'below_cost'"
      class="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl bg-wala-out-soft border border-wala-out/30 text-wala-out gap-1 tabular-nums"
    >
      <div class="flex items-center gap-1.5 font-bold">
        <WarningCircle class="w-4 h-4 shrink-0" />
        <span>Venta por debajo del costo</span>
        <span class="text-xs font-normal">({{ evaluation.marginPct }}%)</span>
      </div>

      <div class="text-xs font-semibold text-wala-out">
        Costo: S/ {{ evaluation.presentationCost.toFixed(2) }} ·
        <span v-if="evaluation.isBlocked" class="font-bold">
          Bloqueado
        </span>
        <span v-else class="font-bold">
          Pérdida asumida
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Check, WarningTriangle, Lock, WarningCircle } from '@iconoir/vue';

const props = defineProps({
  evaluation: {
    type: Object,
    default: null, // { status, marginPct, floorPrice, presentationCost, isBlocked }
  },
  action: {
    type: String,
    default: 'warn', // 'warn' | 'require_manager' | 'block'
  },
  canBypass: {
    type: Boolean,
    default: false, // true si es gerente o tiene permiso
  },
});
</script>
