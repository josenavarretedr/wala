<template>
  <!-- Contenedor de múltiples toasts apilados -->
  <div
    class="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-md w-full mx-auto px-4"
  >
    <transition-group
      name="toast"
      tag="div"
      class="flex flex-col-reverse gap-3"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :class="[
          'rounded-xl shadow-sm border p-4 flex items-center gap-3 toast-item',
          typeClasses[toast.type] || typeClasses.info,
        ]"
      >
        <!-- Icon -->
        <div class="flex-shrink-0">
          <component
            :is="icons[toast.type] || icons.info"
            :class="['w-5 h-5', iconColorClasses[toast.type] || iconColorClasses.info]"
          />
        </div>

        <!-- Message -->
        <div class="flex-1 text-sm font-medium text-wala-ink">
          <template v-if="toast.actionLink">
            {{ toast.message.split(toast.actionLink.text)[0] }} <br />
            <router-link
              :to="toast.actionLink.route"
              class="underline font-semibold text-wala-ink hover:opacity-80"
              @click="removeToast(toast.id)"
            >
              {{ toast.actionLink.text }}
            </router-link>
            {{ toast.message.split(toast.actionLink.text)[1] || "" }}
          </template>
          <template v-else>
            {{ toast.message }}
          </template>
        </div>

        <!-- Close Button -->
        <button
          v-if="toast.closable"
          type="button"
          @click="removeToast(toast.id)"
          aria-label="Cerrar notificación"
          class="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-wala-ink-muted hover:text-wala-ink hover:bg-wala-ink/5 transition-colors wala-focus"
        >
          <Xmark class="w-4 h-4" />
        </button>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import {
  InfoCircle,
  CheckCircle,
  WarningCircle,
  XmarkCircle,
  BrightCrown,
  Xmark,
} from "@iconoir/vue";
import { useToast } from "@/composables/useToast";

const { toasts, removeToast } = useToast();

const icons = {
  info: InfoCircle,
  success: CheckCircle,
  warning: WarningCircle,
  error: XmarkCircle,
  premium: BrightCrown,
};

const typeClasses = {
  info: "bg-wala-system-soft border-wala-system/30",
  success: "bg-wala-in-soft border-wala-in/30",
  warning: "bg-wala-highlight border-wala-divider",
  error: "bg-wala-out-soft border-wala-out/30",
  premium: "bg-wala-primary-soft border-wala-primary/30",
};

const iconColorClasses = {
  info: "text-wala-system",
  success: "text-wala-in",
  warning: "text-wala-ink",
  error: "text-wala-out",
  premium: "text-wala-primary",
};
</script>

<style scoped>
.toast-enter-active {
  transition: opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.toast-leave-active {
  transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.toast-move {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
</style>
