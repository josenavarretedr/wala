<template>
  <router-link
    :to="to"
    :class="[
      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors wala-focus',
      active
        ? 'bg-wala-muted/70 text-wala-ink font-semibold'
        : 'text-wala-ink-secondary font-medium hover:bg-wala-muted/40 hover:text-wala-ink',
    ]"
  >
    <!-- Ícono Iconoir -->
    <div class="w-5 h-5 flex-shrink-0">
      <component
        :is="getIcon(icon)"
        :class="['w-full h-full', active ? 'text-wala-primary' : 'text-wala-ink-muted']"
      />
    </div>

    <!-- Label -->
    <span class="truncate flex-1">{{ label }}</span>

    <!-- Badge opcional -->
    <span
      v-if="badge"
      class="ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-primary-soft text-wala-primary flex-shrink-0"
    >
      {{ badge }}
    </span>
  </router-link>
</template>

<script setup>
import {
  HomeSimpleDoor,
  Shop,
  Building,
  BrightCrown,
  Group,
  User,
} from "@iconoir/vue";

defineProps({
  icon: String,
  label: String,
  to: String,
  active: Boolean,
  badge: [String, Number],
});

const ICONS_MAP = {
  dashboard: HomeSimpleDoor,
  add_business: Shop,
  business: Building,
  BrightCrown,
  people: Group,
  user: User,
};

const getIcon = (iconName) => ICONS_MAP[iconName] || HomeSimpleDoor;
</script>
