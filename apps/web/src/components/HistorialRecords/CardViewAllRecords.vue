<template>
  <router-link
    class="min-h-[44px] flex items-center justify-between gap-2 py-2.5 px-2.5 rounded-lg text-sm font-semibold text-wala-system hover:bg-wala-system-soft/60 transition-colors wala-focus"
    :to="{
      name: 'AllRecords',
      params: {
        businessId: currentBusinessId,
      },
    }"
  >
    <span>Acceder al historial completo</span>
    <ArrowRight class="w-4 h-4 shrink-0" stroke-width="1.8" />
  </router-link>
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { ArrowRight } from "@iconoir/vue";
import { ensureBusinessId } from "@/composables/useBusinessUtils";

const route = useRoute();

const currentBusinessId = computed(() => {
  return route.params.businessId || ensureBusinessId();
});
</script>
