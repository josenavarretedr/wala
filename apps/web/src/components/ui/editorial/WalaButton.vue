<template>
  <component
    :is="componentTag"
    :to="to || undefined"
    :href="href || undefined"
    :type="componentTag === 'button' ? type : undefined"
    :target="href && external ? '_blank' : undefined"
    :rel="href && external ? 'noopener noreferrer' : undefined"
    class="inline-flex items-center justify-center gap-2 font-sans font-semibold rounded-xl transition-colors cursor-pointer wala-focus whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
    :class="[variantClass, sizeClass, fullWidth ? 'w-full' : '']"
  >
    <slot />
  </component>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  to: {
    type: [String, Object],
    default: null,
  },
  href: {
    type: String,
    default: null,
  },
  external: {
    type: Boolean,
    default: false,
  },
  type: {
    type: String,
    default: 'button',
  },
  variant: {
    type: String,
    default: 'primary',
    validator: (v) =>
      ['primary', 'system', 'outline', 'outline-system', 'outline-dark', 'ghost'].includes(v),
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v),
  },
  fullWidth: {
    type: Boolean,
    default: false,
  },
});

const componentTag = computed(() => {
  if (props.to) return 'router-link';
  if (props.href) return 'a';
  return 'button';
});

const VARIANT_CLASSES = {
  primary: 'bg-wala-primary hover:bg-wala-primary-hover text-white',
  system: 'bg-wala-system hover:bg-wala-system-hover text-white',
  outline: 'border border-wala-ink bg-wala-surface text-wala-ink hover:bg-wala-muted',
  'outline-system':
    'border-2 border-wala-system bg-transparent text-wala-system hover:bg-wala-system-soft',
  'outline-dark': 'border border-white/30 bg-transparent text-white hover:bg-white/10',
  ghost: 'bg-transparent text-wala-ink-secondary hover:text-wala-primary',
};

const SIZE_CLASSES = {
  sm: 'min-h-[44px] px-4 text-sm',
  md: 'min-h-[44px] px-5 text-sm sm:text-base',
  lg: 'min-h-[48px] px-6 sm:px-7 text-base',
};

const variantClass = computed(() => VARIANT_CLASSES[props.variant] || VARIANT_CLASSES.primary);
const sizeClass = computed(() => SIZE_CLASSES[props.size] || SIZE_CLASSES.md);
</script>
