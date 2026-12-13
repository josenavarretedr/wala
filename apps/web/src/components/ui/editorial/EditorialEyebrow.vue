<template>
  <span
    class="inline-flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.12em]"
    :class="toneClass"
  >
    <slot name="icon" />
    <span><slot /></span>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  tone: {
    type: String,
    default: 'alert',
    validator: (v) => ['alert', 'system', 'neutral', 'dark'].includes(v),
  },
  variant: {
    type: String,
    default: 'pill',
    validator: (v) => ['pill', 'kicker'].includes(v),
  },
});

const PILL_TONES = {
  alert: 'px-3.5 py-1.5 rounded-full bg-wala-primary-soft border border-wala-primary/20 text-wala-primary',
  system: 'px-3.5 py-1.5 rounded-full bg-wala-system-soft text-wala-system',
  neutral: 'px-3.5 py-1.5 rounded-full bg-wala-muted text-wala-ink',
  dark: 'px-3.5 py-1.5 rounded-full bg-white/10 text-wala-primary-dark',
};

const KICKER_TONES = {
  alert: 'text-wala-primary',
  system: 'text-wala-system',
  neutral: 'text-wala-ink-muted',
  dark: 'text-wala-primary-dark',
};

const toneClass = computed(() =>
  props.variant === 'kicker'
    ? KICKER_TONES[props.tone] || KICKER_TONES.alert
    : PILL_TONES[props.tone] || PILL_TONES.alert
);
</script>
