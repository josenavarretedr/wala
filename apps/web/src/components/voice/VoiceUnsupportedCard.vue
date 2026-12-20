<template>
  <article
    class="wala-slide rounded-2xl border border-wala-divider bg-wala-highlight/45 p-4"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex items-start gap-2.5">
        <div
          class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-wala-divider bg-wala-surface text-wala-ink"
        >
          <InfoCircle class="h-4 w-4" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-full border border-wala-divider bg-wala-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-wala-ink-secondary"
            >
              {{ copy.badge }}
            </span>
            <h3 class="font-display text-sm font-bold text-wala-ink">
              {{ copy.title }}
            </h3>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-wala-ink-secondary">
            {{ copy.explanation }}
          </p>
        </div>
      </div>
    </div>

    <div
      v-if="item.summary || item.sourceFragment"
      class="mt-3 rounded-xl border border-wala-divider/70 bg-wala-surface/90 px-3 py-2 text-xs"
    >
      <p v-if="item.summary" class="font-medium text-wala-ink">
        {{ item.summary }}
      </p>
      <p
        v-if="item.sourceFragment"
        class="mt-0.5 italic text-wala-ink-muted"
      >
        "{{ item.sourceFragment }}"
      </p>
    </div>

    <div
      v-if="hintRows.length > 0"
      class="mt-2.5 flex flex-wrap gap-2 text-[11px] text-wala-ink-secondary"
    >
      <span
        v-for="row in hintRows"
        :key="row.label"
        class="inline-flex items-center gap-1 rounded-lg border border-wala-divider bg-wala-surface px-2 py-1"
      >
        <span class="text-wala-ink-muted">{{ row.label }}:</span>
        <span class="font-semibold text-wala-ink" :class="row.mono ? 'font-mono tabular-nums' : ''">
          {{ row.value }}
        </span>
      </span>
    </div>

    <div class="mt-3 flex justify-end">
      <button
        type="button"
        class="wala-focus inline-flex items-center gap-1.5 rounded-xl bg-wala-ink px-3.5 py-2 text-xs font-semibold text-wala-surface transition hover:opacity-90"
        @click="$emit('open-manual', index)"
      >
        <span>Completar manualmente</span>
        <ArrowRight class="h-3.5 w-3.5" />
      </button>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import { InfoCircle, ArrowRight } from '@iconoir/vue';
import {
  getUnsupportedReasonCopy,
  formatVoiceMoney,
  formatAccountLabel,
} from '@/services/voice/voiceUiHelpers.js';

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  index: {
    type: Number,
    required: true,
  },
});

defineEmits(['open-manual']);

const copy = computed(() => getUnsupportedReasonCopy(props.item?.reason));

const hintRows = computed(() => {
  const hint = props.item?.prefillHint;
  if (!hint || typeof hint !== 'object') return [];
  const rows = [];
  if (hint.description) {
    rows.push({ label: 'Detalle', value: String(hint.description), mono: false });
  }
  const amount = hint.estimatedAmount ?? hint.amount;
  if (Number(amount) > 0) {
    rows.push({ label: 'Monto est.', value: formatVoiceMoney(amount), mono: true });
  }
  if (hint.paymentMethod || hint.account) {
    rows.push({
      label: 'Cuenta',
      value: formatAccountLabel(hint.paymentMethod || hint.account),
      mono: false,
    });
  }
  if (hint.supplierName) {
    rows.push({ label: 'Proveedor', value: String(hint.supplierName), mono: false });
  }
  return rows;
});
</script>
