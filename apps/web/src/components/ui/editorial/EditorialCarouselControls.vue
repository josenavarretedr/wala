<template>
  <div class="flex items-center justify-between pt-4 border-t border-wala-divider">
    <div class="flex items-center gap-2">
      <button
        v-for="idx in total"
        :key="idx"
        type="button"
        class="h-2.5 rounded-full transition-all duration-200 cursor-pointer wala-focus"
        :class="
          currentIndex === idx - 1
            ? [activeDotClass, 'w-7']
            : 'w-2.5 bg-wala-divider hover:bg-wala-ink-muted'
        "
        :aria-label="`Ir al elemento ${idx}`"
        :aria-current="currentIndex === idx - 1 ? 'true' : undefined"
        @click="$emit('select', idx - 1)"
      ></button>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        class="w-11 h-11 rounded-lg border border-wala-divider bg-wala-surface text-wala-ink hover:border-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors cursor-pointer wala-focus"
        :aria-label="prevLabel"
        @click="$emit('prev')"
      >
        <NavArrowLeft class="w-4 h-4 stroke-[2]" />
      </button>
      <button
        type="button"
        class="w-11 h-11 rounded-lg border border-wala-divider bg-wala-surface text-wala-ink hover:border-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors cursor-pointer wala-focus"
        :aria-label="nextLabel"
        @click="$emit('next')"
      >
        <NavArrowRight class="w-4 h-4 stroke-[2]" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { NavArrowLeft, NavArrowRight } from '@iconoir/vue';

const props = defineProps({
  total: {
    type: Number,
    required: true,
  },
  currentIndex: {
    type: Number,
    required: true,
  },
  tone: {
    type: String,
    default: 'primary',
    validator: (v) => ['primary', 'system'].includes(v),
  },
  prevLabel: {
    type: String,
    default: 'Elemento anterior',
  },
  nextLabel: {
    type: String,
    default: 'Siguiente elemento',
  },
});

defineEmits(['prev', 'next', 'select']);

const activeDotClass = computed(() =>
  props.tone === 'system' ? 'bg-wala-system' : 'bg-wala-primary'
);
</script>
