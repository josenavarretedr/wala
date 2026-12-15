<template>
  <span class="relative inline-block" :class="textClass">
    <slot />
    <svg
      class="absolute left-[-2%] w-[104%] h-[14px] -bottom-[8px] pointer-events-none overflow-visible"
      viewBox="0 0 260 22"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        :data-motion-draw="immediate ? 'immediate-1' : 'scroll-1'"
        d="M 3 11 Q 130 1 257 9"
        :stroke="strokeColor"
        stroke-width="3.2"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        fill="none"
      />
      <path
        :data-motion-draw="immediate ? 'immediate-2' : 'scroll-2'"
        d="M 26 17 Q 134 9 234 14"
        :stroke="strokeColor"
        stroke-width="2.4"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  tone: {
    type: String,
    default: 'primary',
    validator: (v) => ['primary', 'primary-dark', 'system'].includes(v),
  },
  immediate: {
    type: Boolean,
    default: false,
  },
});

const STROKE_MAP = {
  primary: '#E35336',
  'primary-dark': '#FF6446',
  system: '#2F6F73',
};

const TEXT_MAP = {
  primary: 'text-wala-primary',
  'primary-dark': 'text-wala-primary-dark',
  system: 'text-wala-system',
};

const strokeColor = computed(() => STROKE_MAP[props.tone] || STROKE_MAP.primary);
const textClass = computed(() => TEXT_MAP[props.tone] || TEXT_MAP.primary);
</script>
