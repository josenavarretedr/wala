<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <strong v-if="seg.bold" class="font-semibold text-neutral-950">{{ seg.text }}</strong>
      <em v-else-if="seg.italic" class="font-serif italic text-neutral-900">{{ seg.text }}</em>
      <template v-else>{{ seg.text }}</template>
    </template>
  </span>
</template>

<script setup>
defineProps({
  segments: {
    type: Array,
    default: () => [],
  },
})
</script>
