<template>
  <div class="inline-flex items-center justify-center" :data-connector-trigger="animate ? '' : undefined">
    <svg
      class="overflow-visible"
      :class="[sizeClass, rotationClass]"
      :viewBox="spec.viewBox"
      fill="none"
      aria-hidden="true"
    >
      <defs v-if="hasDashed">
        <mask
          v-for="(p, idx) in spec.paths"
          :key="`mask-${idx}`"
          :id="`${uid}-m-${idx}`"
        >
          <path
            v-if="p.dasharray"
            :data-connector-path="animate ? idx : undefined"
            :d="p.d"
            stroke="#FFFFFF"
            stroke-width="12"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
            fill="none"
          />
        </mask>
      </defs>

      <template v-for="(p, idx) in spec.paths" :key="`path-${idx}`">
        <path
          v-if="p.dasharray"
          :d="p.d"
          :stroke="strokeColor"
          stroke-width="2.5"
          :stroke-dasharray="p.dasharray"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
          fill="none"
          :mask="`url(#${uid}-m-${idx})`"
        />
        <path
          v-else
          :data-connector-path="animate ? idx : undefined"
          :d="p.d"
          :stroke="strokeColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
          fill="none"
        />
      </template>
    </svg>
  </div>
</template>

<script setup>
import { computed, useId } from 'vue';

const props = defineProps({
  variant: {
    type: String,
    default: 'arrow',
    validator: (v) => ['arrow', 'dashed-arrow', 'not-equals', 'line'].includes(v),
  },
  orientation: {
    type: String,
    default: 'responsive',
    validator: (v) => ['horizontal', 'vertical', 'responsive'].includes(v),
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v),
  },
  strokeColor: {
    type: String,
    default: '#111827',
  },
  animate: {
    type: Boolean,
    default: true,
  },
});

const uid = useId();

const SPECS = {
  arrow: {
    viewBox: '0 0 72 44',
    paths: [
      { d: 'M 6 23 Q 34 18 62 22' },
      { d: 'M 48 11 Q 57 18 64 22 Q 55 27 47 34' },
    ],
  },
  'dashed-arrow': {
    viewBox: '0 0 76 44',
    paths: [
      { d: 'M 6 23 Q 28 19 52 22', dasharray: '7 7' },
      { d: 'M 52 12 Q 60 18 68 22 Q 59 27 51 33' },
    ],
  },
  'not-equals': {
    viewBox: '0 0 64 52',
    paths: [
      { d: 'M 10 20 Q 32 18 54 20' },
      { d: 'M 11 33 Q 33 35 53 32' },
      { d: 'M 44 7 Q 33 25 20 45' },
    ],
  },
  line: {
    viewBox: '0 0 220 12',
    paths: [{ d: 'M 4 7 Q 110 2 216 8' }],
  },
};

const SIZE_CLASSES = {
  sm: 'w-7 h-5',
  md: 'w-12 h-8',
  lg: 'w-48 h-3',
};

const ORIENTATION_CLASSES = {
  horizontal: 'rotate-0',
  vertical: 'rotate-90',
  responsive: 'rotate-90 lg:rotate-0',
};

const spec = computed(() => SPECS[props.variant] || SPECS.arrow);
const hasDashed = computed(() => spec.value.paths.some((p) => Boolean(p.dasharray)));
const sizeClass = computed(() => SIZE_CLASSES[props.size] || SIZE_CLASSES.md);
const rotationClass = computed(() =>
  props.variant === 'line' || props.variant === 'not-equals'
    ? 'rotate-0'
    : ORIENTATION_CLASSES[props.orientation] || ORIENTATION_CLASSES.responsive
);
</script>
