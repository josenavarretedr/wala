<template>
  <span class="relative inline-block px-2 py-0.5 rounded-md text-wala-ink z-[1] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
    <span
      class="absolute inset-0 bg-wala-highlight rounded-md -z-[1]"
      :data-motion-highlight="animate ? '' : undefined"
      aria-hidden="true"
    ></span>
    <slot />
  </span>
</template>

<script setup>
defineProps({
  animate: {
    type: Boolean,
    default: true,
  },
});
</script>
