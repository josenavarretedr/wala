<template>
  <span class="inline-flex items-center gap-2.5 shrink-0">
    <svg
      :class="sizeClass"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="45" stroke="#E35336" stroke-width="6.5" />
      <rect
        x="24"
        y="24"
        width="13"
        height="32"
        rx="4"
        transform="rotate(-7 30 40)"
        fill="#E35336"
      />
      <rect x="43.5" y="24" width="13" height="32" rx="4" fill="#E35336" />
      <rect
        x="63"
        y="24"
        width="13"
        height="32"
        rx="4"
        transform="rotate(7 70 40)"
        fill="#E35336"
      />
      <path
        d="M 32 66 Q 50 82 68 66"
        stroke="#E35336"
        stroke-width="7"
        stroke-linecap="round"
        fill="none"
      />
    </svg>
    <span
      class="font-display font-extrabold tracking-tight text-wala-ink whitespace-nowrap"
      :class="textClass"
    >
      {{ label }}
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  label: {
    type: String,
    default: 'WALA',
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md'].includes(v),
  },
});

const sizeClass = computed(() =>
  props.size === 'sm' ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8'
);

const textClass = computed(() =>
  props.size === 'sm' ? 'text-base sm:text-lg' : 'text-xl'
);
</script>
